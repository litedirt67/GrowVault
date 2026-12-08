export interface BruteForceConfig {
  maxAttempts: number;
  baseLockoutMs: number;
  maxLockoutMs: number;
  windowMs: number;
  ipMaxAttempts: number;
}

export interface AttemptEntry {
  failures: number;
  lockoutCount: number;
  firstFailureAt: number;
  lastFailureAt: number;
  lockedUntil: number;
}

export interface BruteForceCheckResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remainingAttempts: number;
  lockedUntil: number | null;
  reason?: string;
}

export interface BruteForceSnapshot {
  activeLocks: Array<{
    key: string;
    scope: 'account' | 'ip';
    failures: number;
    lockoutCount: number;
    retryAfterSeconds: number;
  }>;
  totalBlockedEvents: number;
  totalFailedLogins: number;
  config: BruteForceConfig;
}

const DEFAULT_CONFIG: BruteForceConfig = {
  maxAttempts: 5,
  baseLockoutMs: 60_000, // 1 minute first lockout
  maxLockoutMs: 1_800_000, // 30 minutes cap
  windowMs: 600_000, // 10 minute failure memory window
  ipMaxAttempts: 12, // Global IP cap across distinct usernames
};

/**
 * Progressive brute-force protection tracking both (IP + username) and global IP bursts.
 */
export class BruteForceGuard {
  private readonly config: BruteForceConfig;
  private readonly accountEntries = new Map<string, AttemptEntry>();
  private readonly ipEntries = new Map<string, AttemptEntry>();
  private totalBlockedEvents = 0;
  private totalFailedLogins = 0;

  constructor(partialConfig?: Partial<BruteForceConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...partialConfig };
  }

  private normalizeIp(ip: string): string {
    return (ip || 'unknown').slice(0, 64).trim();
  }

  private accountKey(ip: string, username: string): string {
    return `${this.normalizeIp(ip)}::${username.toLowerCase().slice(0, 32)}`;
  }

  private pruneIfExpired(map: Map<string, AttemptEntry>, key: string, now: number): AttemptEntry | undefined {
    const entry = map.get(key);
    if (!entry) return undefined;
    if (entry.lockedUntil > now) return entry;
    if (now - entry.lastFailureAt > this.config.windowMs) {
      map.delete(key);
      return undefined;
    }
    return entry;
  }

  public check(ip: string, username: string, now: number = Date.now()): BruteForceCheckResult {
    const normIp = this.normalizeIp(ip);
    const accKey = this.accountKey(normIp, username);

    const ipEntry = this.pruneIfExpired(this.ipEntries, normIp, now);
    if (ipEntry && ipEntry.lockedUntil > now) {
      this.totalBlockedEvents += 1;
      const retryAfterSeconds = Math.max(1, Math.ceil((ipEntry.lockedUntil - now) / 1000));
      return {
        allowed: false,
        retryAfterSeconds,
        remainingAttempts: 0,
        lockedUntil: ipEntry.lockedUntil,
        reason: `IP dikunci sementara karena terlalu banyak percobaan gagal. Coba lagi dalam ${retryAfterSeconds} detik.`,
      };
    }

    const accEntry = this.pruneIfExpired(this.accountEntries, accKey, now);
    if (accEntry && accEntry.lockedUntil > now) {
      this.totalBlockedEvents += 1;
      const retryAfterSeconds = Math.max(1, Math.ceil((accEntry.lockedUntil - now) / 1000));
      return {
        allowed: false,
        retryAfterSeconds,
        remainingAttempts: 0,
        lockedUntil: accEntry.lockedUntil,
        reason: `Akun dikunci sementara oleh proteksi brute force. Coba lagi dalam ${retryAfterSeconds} detik.`,
      };
    }

    const currentFailures = accEntry ? accEntry.failures : 0;
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remainingAttempts: Math.max(0, this.config.maxAttempts - currentFailures),
      lockedUntil: null,
    };
  }

  public recordFailure(ip: string, username: string, now: number = Date.now()): BruteForceCheckResult {
    const normIp = this.normalizeIp(ip);
    const accKey = this.accountKey(normIp, username);
    this.totalFailedLogins += 1;

    // Update account-scoped entry
    const prevAcc = this.pruneIfExpired(this.accountEntries, accKey, now);
    const nextAcc: AttemptEntry = prevAcc
      ? { ...prevAcc, failures: prevAcc.failures + 1, lastFailureAt: now }
      : { failures: 1, lockoutCount: 0, firstFailureAt: now, lastFailureAt: now, lockedUntil: 0 };

    if (nextAcc.failures >= this.config.maxAttempts) {
      nextAcc.lockoutCount += 1;
      const duration = Math.min(
        this.config.maxLockoutMs,
        this.config.baseLockoutMs * Math.pow(3, Math.max(0, nextAcc.lockoutCount - 1))
      );
      nextAcc.lockedUntil = now + duration;
      nextAcc.failures = 0; // Reset counter inside new escalation tier after lock expires
    }
    this.accountEntries.set(accKey, nextAcc);

    // Update global IP entry
    const prevIp = this.pruneIfExpired(this.ipEntries, normIp, now);
    const nextIp: AttemptEntry = prevIp
      ? { ...prevIp, failures: prevIp.failures + 1, lastFailureAt: now }
      : { failures: 1, lockoutCount: 0, firstFailureAt: now, lastFailureAt: now, lockedUntil: 0 };

    if (nextIp.failures >= this.config.ipMaxAttempts) {
      nextIp.lockoutCount += 1;
      const duration = Math.min(
        this.config.maxLockoutMs,
        this.config.baseLockoutMs * Math.pow(3, Math.max(0, nextIp.lockoutCount - 1))
      );
      nextIp.lockedUntil = now + duration;
      nextIp.failures = 0;
    }
    this.ipEntries.set(normIp, nextIp);

    // Keep memory strictly bounded against distributed spray attacks
    if (this.accountEntries.size > 5000) {
      const oldestKey = this.accountEntries.keys().next().value;
      if (oldestKey) this.accountEntries.delete(oldestKey);
    }
    if (this.ipEntries.size > 2000) {
      const oldestKey = this.ipEntries.keys().next().value;
      if (oldestKey) this.ipEntries.delete(oldestKey);
    }

    const activeLockUntil = Math.max(nextAcc.lockedUntil, nextIp.lockedUntil);
    if (activeLockUntil > now) {
      this.totalBlockedEvents += 1;
      const retryAfterSeconds = Math.max(1, Math.ceil((activeLockUntil - now) / 1000));
      return {
        allowed: false,
        retryAfterSeconds,
        remainingAttempts: 0,
        lockedUntil: activeLockUntil,
        reason: `Terlalu banyak percobaan login gagal. Akses dikunci selama ${retryAfterSeconds} detik.`,
      };
    }

    return {
      allowed: true,
      retryAfterSeconds: 0,
      remainingAttempts: Math.max(0, this.config.maxAttempts - nextAcc.failures),
      lockedUntil: null,
    };
  }

  public recordSuccess(ip: string, username: string): void {
    const normIp = this.normalizeIp(ip);
    const accKey = this.accountKey(normIp, username);
    this.accountEntries.delete(accKey);
  }

  public unlockAllForIp(targetIp?: string): number {
    if (!targetIp) {
      const cleared = this.accountEntries.size + this.ipEntries.size;
      this.accountEntries.clear();
      this.ipEntries.clear();
      return cleared;
    }
    const norm = this.normalizeIp(targetIp);
    let cleared = 0;
    if (this.ipEntries.delete(norm)) cleared += 1;
    for (const key of this.accountEntries.keys()) {
      if (key.startsWith(`${norm}::`)) {
        this.accountEntries.delete(key);
        cleared += 1;
      }
    }
    return cleared;
  }

  public getSnapshot(now: number = Date.now()): BruteForceSnapshot {
    const activeLocks: BruteForceSnapshot['activeLocks'] = [];

    for (const [key, entry] of this.accountEntries.entries()) {
      if (entry.lockedUntil > now) {
        const [, userPart] = key.split('::');
        activeLocks.push({
          key: `user:${userPart ?? 'unknown'}`,
          scope: 'account',
          failures: entry.failures,
          lockoutCount: entry.lockoutCount,
          retryAfterSeconds: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
        });
      }
    }
    for (const [ip, entry] of this.ipEntries.entries()) {
      if (entry.lockedUntil > now) {
        // Mask trailing segment for privacy in telemetry output
        const masked = ip.length > 6 ? `${ip.slice(0, 6)}...` : ip;
        activeLocks.push({
          key: `ip:${masked}`,
          scope: 'ip',
          failures: entry.failures,
          lockoutCount: entry.lockoutCount,
          retryAfterSeconds: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
        });
      }
    }

    return {
      activeLocks,
      totalBlockedEvents: this.totalBlockedEvents,
      totalFailedLogins: this.totalFailedLogins,
      config: { ...this.config },
    };
  }
}
