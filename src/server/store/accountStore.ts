import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  hashPassword,
  verifyPassword,
  type PasswordHashRecord,
} from '../security/crypto.ts';

export type ServerRole = 'owner' | 'admin' | 'moderator' | 'vip' | 'player';

export interface StoredAccount {
  id: string;
  username: string;
  displayName: string;
  role: ServerRole;
  password: PasswordHashRecord;
  tokenVersion: number;
  exclusiveSingleSession: boolean;
  isBanned: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface ServerAuditEntry {
  id: string;
  actor: string;
  role: ServerRole;
  action: string;
  detail: string;
  createdAt: string;
}

export interface BannedIpRecord {
  ip: string;
  reason: string;
  bannedBy: string;
  createdAt: string;
}

interface VaultFileShape {
  version: 1 | 2;
  ownerClaimed: boolean;
  accounts: StoredAccount[];
  auditLogs: ServerAuditEntry[];
  bannedIps: BannedIpRecord[];
}

export interface PublicAccountSummary {
  id: string;
  username: string;
  displayName: string;
  role: ServerRole;
  exclusiveSingleSession: boolean;
  isBanned: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;
const IP_REGEX = /^[0-9a-fA-F:.]{3,45}$/;
const MAX_BANNED_IPS = 500;

export function isValidUsername(username: string): boolean {
  return typeof username === 'string' && USERNAME_REGEX.test(username);
}

export function normalizeIp(raw: string): string {
  const clean = raw.trim().toLowerCase();
  return clean.startsWith('::ffff:') ? clean.slice(7) : clean;
}

export function isValidIpAddress(raw: string): boolean {
  if (typeof raw !== 'string') return false;
  const clean = normalizeIp(raw);
  return IP_REGEX.test(clean) && (clean.includes('.') || clean.includes(':'));
}

/**
 * Resolve and confine the vault file path strictly inside the allowed base data directory.
 */
function resolveSafeVaultPath(baseDirInput: string): { baseDir: string; filePath: string } {
  const baseDir = path.resolve(process.cwd(), baseDirInput || './data');
  const filePath = path.resolve(baseDir, 'vault.json');
  if (!filePath.startsWith(baseDir + path.sep)) {
    throw new Error('Unsafe vault storage path rejected.');
  }
  return { baseDir, filePath };
}

export class AccountVaultStore {
  private readonly baseDir: string;
  private readonly filePath: string;
  private data: VaultFileShape;
  private readonly envOwnerUsername: string;
  private readonly envOwnerHash: PasswordHashRecord | null;

  constructor(dataDir: string = process.env.DATA_DIR || './data') {
    const resolved = resolveSafeVaultPath(dataDir);
    this.baseDir = resolved.baseDir;
    this.filePath = resolved.filePath;
    this.data = this.loadFromDisk();

    // If OWNER_PASSWORD is set in server environment variables, hash once in memory.
    // A configured environment password always overrides any claimed fallback hash.
    const rawEnvUser = (process.env.OWNER_USERNAME || 'raihanvgt').trim().toLowerCase();
    this.envOwnerUsername = isValidUsername(rawEnvUser) ? rawEnvUser : 'raihanvgt';
    const rawEnvPass = process.env.OWNER_PASSWORD?.trim() ?? '';
    this.envOwnerHash = rawEnvPass.length >= 8 ? hashPassword(rawEnvPass) : null;

    if (this.envOwnerHash) {
      const existing = this.data.accounts.find(
        (acc) => acc.username.toLowerCase() === this.envOwnerUsername
      );
      if (!existing) {
        this.data.accounts.push({
          id: 'env_owner',
          username: this.envOwnerUsername,
          displayName: this.envOwnerUsername,
          role: 'owner',
          password: this.envOwnerHash,
          tokenVersion: 1,
          exclusiveSingleSession: true,
          isBanned: false,
          createdAt: new Date().toISOString(),
          lastLoginAt: null,
        });
      } else {
        existing.role = 'owner';
        existing.isBanned = false;
      }
      this.data.ownerClaimed = true;
    }
  }

  private loadFromDisk(): VaultFileShape {
    try {
      if (!fs.existsSync(this.filePath)) {
        return { version: 2, ownerClaimed: false, accounts: [], auditLogs: [], bannedIps: [] };
      }
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<VaultFileShape>;
      return {
        version: 2,
        ownerClaimed: Boolean(parsed.ownerClaimed) || Boolean(parsed.accounts?.some((a) => a.role === 'owner')),
        accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs.slice(-200) : [],
        bannedIps: Array.isArray(parsed.bannedIps) ? parsed.bannedIps.slice(-MAX_BANNED_IPS) : [],
      };
    } catch {
      return { version: 2, ownerClaimed: false, accounts: [], auditLogs: [], bannedIps: [] };
    }
  }

  private persist(): void {
    try {
      fs.mkdirSync(this.baseDir, { recursive: true, mode: 0o700 });
      const tmpPath = path.resolve(this.baseDir, `vault.${crypto.randomBytes(6).toString('hex')}.tmp`);
      if (!tmpPath.startsWith(this.baseDir + path.sep)) return;
      fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmpPath, this.filePath);
    } catch {
      // Read-only container fallback keeps operating securely in memory
    }
  }

  public isEnvManagedOwner(): boolean {
    return this.envOwnerHash !== null;
  }

  public isOwnerClaimed(): boolean {
    return this.data.ownerClaimed || this.envOwnerHash !== null;
  }

  public getSuggestedOwnerUsername(): string {
    return this.envOwnerUsername;
  }

  public toPublicSummary(acc: StoredAccount): PublicAccountSummary {
    return {
      id: acc.id,
      username: acc.username,
      displayName: acc.displayName,
      role: acc.role,
      exclusiveSingleSession: acc.exclusiveSingleSession,
      isBanned: acc.isBanned,
      createdAt: acc.createdAt,
      lastLoginAt: acc.lastLoginAt,
    };
  }

  public findById(id: string): StoredAccount | undefined {
    return this.data.accounts.find((a) => a.id === id);
  }

  public findByUsername(username: string): StoredAccount | undefined {
    const lower = username.trim().toLowerCase();
    return this.data.accounts.find((a) => a.username.toLowerCase() === lower);
  }

  public claimOwner(username: string, password: string, displayName?: string): StoredAccount {
    if (this.isOwnerClaimed()) {
      throw new Error('OWNER_ALREADY_CLAIMED');
    }
    const cleanUser = username.trim().toLowerCase();
    if (!isValidUsername(cleanUser)) {
      throw new Error('INVALID_USERNAME');
    }
    const cleanDisplay = (displayName || username).trim().slice(0, 24);
    const now = new Date().toISOString();
    const owner: StoredAccount = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      username: cleanUser,
      displayName: cleanDisplay || cleanUser,
      role: 'owner',
      password: hashPassword(password),
      tokenVersion: 1,
      exclusiveSingleSession: true,
      isBanned: false,
      createdAt: now,
      lastLoginAt: now,
    };
    this.data.accounts.push(owner);
    this.data.ownerClaimed = true;
    this.appendAudit(owner.username, 'owner', 'OWNER_CLAIMED', 'Akun owner utama berhasil diklaim dan dienkripsi (scrypt).');
    this.persist();
    return owner;
  }

  public registerPlayer(username: string, password: string, displayName?: string): StoredAccount {
    const cleanUser = username.trim().toLowerCase();
    if (!isValidUsername(cleanUser)) {
      throw new Error('INVALID_USERNAME');
    }
    if (this.findByUsername(cleanUser)) {
      throw new Error('USERNAME_TAKEN');
    }
    if (this.data.accounts.length >= 250) {
      throw new Error('ACCOUNT_LIMIT_REACHED');
    }
    const cleanDisplay = (displayName || username).trim().slice(0, 24);
    const now = new Date().toISOString();
    const account: StoredAccount = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      username: cleanUser,
      displayName: cleanDisplay || cleanUser,
      role: 'player', // Never allow self-assigned elevated roles
      password: hashPassword(password),
      tokenVersion: 1,
      exclusiveSingleSession: true,
      isBanned: false,
      createdAt: now,
      lastLoginAt: now,
    };
    this.data.accounts.push(account);
    this.appendAudit(account.username, 'player', 'ACCOUNT_REGISTERED', 'Akun pemain baru terdaftar.');
    this.persist();
    return account;
  }

  public authenticate(username: string, password: string): StoredAccount | null {
    const cleanUser = username.trim().toLowerCase();
    const account = this.findByUsername(cleanUser);
    if (!account) {
      // Constant-work dummy verify to reduce username timing side-channel
      verifyPassword(password, {
        algorithm: 'scrypt-v1',
        salt: '00000000000000000000000000000000',
        hash: '0'.repeat(128),
        params: { N: 16384, r: 8, p: 1, keylen: 64 },
      });
      return null;
    }

    const hashToCheck =
      this.envOwnerHash && account.username.toLowerCase() === this.envOwnerUsername
        ? this.envOwnerHash
        : account.password;

    if (!verifyPassword(password, hashToCheck)) {
      return null;
    }

    if (account.isBanned) {
      throw new Error('ACCOUNT_BANNED');
    }

    // Exclusive single-session lock invalidates prior stolen/old sessions on fresh login
    if (account.exclusiveSingleSession) {
      account.tokenVersion += 1;
    }
    account.lastLoginAt = new Date().toISOString();
    this.persist();
    return account;
  }

  public revokeSessions(accountId: string): StoredAccount | null {
    const acc = this.findById(accountId);
    if (!acc) return null;
    acc.tokenVersion += 1;
    this.appendAudit(acc.username, acc.role, 'SESSIONS_REVOKED', 'Semua sesi lama dibatalkan.');
    this.persist();
    return acc;
  }

  public revokeAllSessions(actor: StoredAccount): number {
    if (actor.role !== 'owner') {
      throw new Error('ONLY_OWNER_CAN_REVOKE_ALL');
    }
    let count = 0;
    for (const acc of this.data.accounts) {
      acc.tokenVersion += 1;
      count += 1;
    }
    this.appendAudit(
      actor.username,
      actor.role,
      'ALL_SESSIONS_REVOKED',
      `Darurat: ${count} akun dipaksa rotasi token sesi.`
    );
    this.persist();
    return count;
  }

  public isIpBanned(rawIp: string): BannedIpRecord | undefined {
    const ip = normalizeIp(rawIp);
    return this.data.bannedIps.find((r) => r.ip === ip);
  }

  public listBannedIps(): BannedIpRecord[] {
    return [...this.data.bannedIps].reverse();
  }

  public banIp(rawIp: string, reason: string, actor: StoredAccount): BannedIpRecord {
    const ip = normalizeIp(rawIp);
    if (!isValidIpAddress(ip)) {
      throw new Error('INVALID_IP');
    }
    const existing = this.data.bannedIps.find((r) => r.ip === ip);
    const safeReason = (reason || 'Diblokir oleh administrator').trim().slice(0, 120);
    if (existing) {
      existing.reason = safeReason;
      existing.bannedBy = actor.username;
      existing.createdAt = new Date().toISOString();
      this.persist();
      return existing;
    }
    const record: BannedIpRecord = {
      ip,
      reason: safeReason,
      bannedBy: actor.username,
      createdAt: new Date().toISOString(),
    };
    this.data.bannedIps.push(record);
    if (this.data.bannedIps.length > MAX_BANNED_IPS) {
      this.data.bannedIps = this.data.bannedIps.slice(-MAX_BANNED_IPS);
    }
    this.appendAudit(actor.username, actor.role, 'IP_BANNED', `IP ${ip} diblokir (${safeReason}).`);
    this.persist();
    return record;
  }

  public unbanIp(rawIp: string, actor: StoredAccount): boolean {
    const ip = normalizeIp(rawIp);
    const before = this.data.bannedIps.length;
    this.data.bannedIps = this.data.bannedIps.filter((r) => r.ip !== ip);
    if (this.data.bannedIps.length === before) return false;
    this.appendAudit(actor.username, actor.role, 'IP_UNBANNED', `Blokir IP ${ip} dicabut.`);
    this.persist();
    return true;
  }

  public toggleExclusiveLock(accountId: string, enabled: boolean): StoredAccount | null {
    const acc = this.findById(accountId);
    if (!acc) return null;
    acc.exclusiveSingleSession = Boolean(enabled);
    this.persist();
    return acc;
  }

  public changePassword(accountId: string, currentPassword: string, newPassword: string): StoredAccount {
    const acc = this.findById(accountId);
    if (!acc) throw new Error('NOT_FOUND');
    if (this.envOwnerHash && acc.username.toLowerCase() === this.envOwnerUsername) {
      throw new Error('ENV_MANAGED_PASSWORD');
    }
    if (!verifyPassword(currentPassword, acc.password)) {
      throw new Error('INVALID_CURRENT_PASSWORD');
    }
    acc.password = hashPassword(newPassword);
    acc.tokenVersion += 1;
    this.appendAudit(acc.username, acc.role, 'PASSWORD_CHANGED', 'Password diperbarui dan sesi lama dicabut.');
    this.persist();
    return acc;
  }

  public setRole(targetUsername: string, newRole: ServerRole, actor: StoredAccount): StoredAccount {
    const target = this.findByUsername(targetUsername);
    if (!target) throw new Error('TARGET_NOT_FOUND');
    if (target.role === 'owner' && actor.role !== 'owner') {
      throw new Error('CANNOT_MODIFY_OWNER');
    }
    if (newRole === 'owner' && actor.role !== 'owner') {
      throw new Error('ONLY_OWNER_CAN_PROMOTE_OWNER');
    }
    if (target.id === actor.id && actor.role === 'owner' && newRole !== 'owner') {
      throw new Error('CANNOT_DEMOTE_SELF_OWNER');
    }
    target.role = newRole;
    target.tokenVersion += 1;
    this.appendAudit(
      actor.username,
      actor.role,
      'ROLE_UPDATED',
      `${target.username} diubah menjadi ${newRole.toUpperCase()}.`
    );
    this.persist();
    return target;
  }

  public setBanned(targetUsername: string, banned: boolean, actor: StoredAccount): StoredAccount {
    const target = this.findByUsername(targetUsername);
    if (!target) throw new Error('TARGET_NOT_FOUND');
    if (target.role === 'owner') throw new Error('CANNOT_BAN_OWNER');
    target.isBanned = Boolean(banned);
    if (banned) target.tokenVersion += 1;
    this.appendAudit(
      actor.username,
      actor.role,
      banned ? 'ACCOUNT_BANNED' : 'ACCOUNT_UNBANNED',
      `${target.username} ${banned ? 'diblokir' : 'dibuka blokirnya'}.`
    );
    this.persist();
    return target;
  }

  public listAccounts(): PublicAccountSummary[] {
    return this.data.accounts.map((a) => this.toPublicSummary(a));
  }

  public appendAudit(actor: string, role: ServerRole, action: string, detail: string): ServerAuditEntry {
    const entry: ServerAuditEntry = {
      id: `aud_${crypto.randomBytes(6).toString('hex')}`,
      actor: actor.slice(0, 24),
      role,
      action: action.slice(0, 48),
      detail: detail.slice(0, 240),
      createdAt: new Date().toISOString(),
    };
    this.data.auditLogs.push(entry);
    if (this.data.auditLogs.length > 200) {
      this.data.auditLogs = this.data.auditLogs.slice(-200);
    }
    this.persist();
    return entry;
  }

  public getRecentAuditLogs(limitCount: number = 30): ServerAuditEntry[] {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limitCount)));
    return [...this.data.auditLogs].slice(-safeLimit).reverse();
  }
}
