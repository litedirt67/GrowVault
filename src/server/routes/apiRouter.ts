import { Router, type Request, type Response, type NextFunction } from 'express';
import {
  resolveSessionSecret,
  signSessionToken,
  validatePasswordStrength,
  verifySessionToken,
} from '../security/crypto.ts';
import { BruteForceGuard } from '../security/bruteForce.ts';
import { SlidingWindowLimiter } from '../security/rateLimiter.ts';
import {
  AccountVaultStore,
  isValidIpAddress,
  isValidUsername,
  normalizeIp,
  type ServerRole,
  type StoredAccount,
} from '../store/accountStore.ts';
import { privateServerHub } from '../realtime/privateServer.ts';
import { buildDownloadableAsset } from './downloads.ts';

interface AuthenticatedRequest extends Request {
  account?: StoredAccount;
}

const VALID_ROLES = new Set<ServerRole>(['owner', 'admin', 'moderator', 'vip', 'player']);

export function createApiRouter() {
  const router = Router();
  const sessionSecret = resolveSessionSecret();
  const store = new AccountVaultStore();
  const bruteForce = new BruteForceGuard({
    maxAttempts: 5,
    baseLockoutMs: 60_000,
    maxLockoutMs: 1_800_000,
    windowMs: 600_000,
    ipMaxAttempts: 12,
  });

  // Tiered API rate limiters securing all /api/* routes
  const globalApiLimiter = new SlidingWindowLimiter({
    name: 'global-api',
    windowMs: 60_000,
    maxRequests: 180,
    message: 'Batas permintaan API tercapai (180/menit). Coba lagi sebentar lagi.',
  });

  const authStrictLimiter = new SlidingWindowLimiter({
    name: 'auth-strict',
    windowMs: 300_000,
    maxRequests: 25,
    message: 'Terlalu banyak permintaan autentikasi dari IP ini (25/5 menit).',
  });

  const writeLimiter = new SlidingWindowLimiter({
    name: 'write-protected',
    windowMs: 60_000,
    maxRequests: 60,
    message: 'Terlalu banyak aksi penulisan data (60/menit).',
  });

  function getClientIp(req: Request): string {
    return normalizeIp(req.ip || req.socket.remoteAddress || 'unknown');
  }

  // Enforce persistent IP bans across all API endpoints
  router.use((req, res, next) => {
    const ip = getClientIp(req);
    const ban = store.isIpBanned(ip);
    if (ban) {
      res.status(403).json({
        error: `Akses ditolak: alamat IP diblokir (${ban.reason}).`,
        code: 'IP_BANNED',
      });
      return;
    }
    next();
  });

  // Apply global rate limit to every API endpoint
  router.use(globalApiLimiter.middleware());

  function extractBearerToken(req: Request): string | null {
    const header = req.headers.authorization;
    if (typeof header !== 'string') return null;
    if (!header.startsWith('Bearer ')) return null;
    const token = header.slice(7).trim();
    return token.length > 0 ? token : null;
  }

  function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
      return;
    }
    const payload = verifySessionToken(token, sessionSecret);
    if (!payload) {
      res.status(401).json({ error: 'Sesi tidak valid atau sudah kedaluwarsa.' });
      return;
    }
    const account = store.findById(payload.sub);
    if (!account || account.isBanned) {
      res.status(401).json({ error: 'Akun tidak aktif atau diblokir.' });
      return;
    }
    if (account.tokenVersion !== payload.tv) {
      res.status(401).json({
        error: 'Sesi dicabut karena login baru dari perangkat lain (proteksi sesi tunggal).',
        code: 'SESSION_REVOKED',
      });
      return;
    }
    req.account = account;
    next();
  }

  function requireMinRole(roles: ServerRole[]) {
    return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
      if (!req.account || !roles.includes(req.account.role)) {
        res.status(403).json({ error: 'Role kamu tidak memiliki izin untuk aksi ini.' });
        return;
      }
      next();
    };
  }

  // Health probe
  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'growvault-api',
      version: '2.0',
      encryption: 'scrypt-v1 (N=16384, r=8, p=1, HMAC-SHA256)',
      timestamp: new Date().toISOString(),
    });
  });

  // Public auth status (reveals whether owner account has been claimed yet; zero PII)
  router.get('/auth/status', (_req, res) => {
    res.json({
      ownerClaimed: store.isOwnerClaimed(),
      envManagedOwner: store.isEnvManagedOwner(),
      suggestedOwnerUsername: store.isOwnerClaimed() ? undefined : store.getSuggestedOwnerUsername(),
      accountCount: store.listAccounts().length,
      encryption: 'scrypt (salt 128-bit + key 512-bit)',
      rateLimits: {
        global: '180 req / 60s',
        auth: '25 req / 5m',
        write: '60 req / 60s',
      },
      bruteForce: {
        maxAttempts: 5,
        baseLockoutSeconds: 60,
        maxLockoutSeconds: 1800,
      },
    });
  });

  // One-time atomic first-run owner claim (locks permanently once claimed or if OWNER_PASSWORD is set)
  router.post('/auth/claim-owner', authStrictLimiter.middleware(), (req, res) => {
    if (store.isOwnerClaimed()) {
      res.status(409).json({
        error: 'Akun Owner sudah diklaim. Silakan login dengan password Owner.',
        code: 'OWNER_ALREADY_CLAIMED',
      });
      return;
    }

    const { username, password, displayName } = req.body ?? {};
    if (typeof username !== 'string' || !isValidUsername(username.trim())) {
      res.status(400).json({ error: 'Username harus 3–20 karakter (huruf, angka, underscore).' });
      return;
    }
    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      res.status(400).json({ error: strength.reason });
      return;
    }

    try {
      const owner = store.claimOwner(
        username,
        password,
        typeof displayName === 'string' ? displayName : undefined
      );
      const { token, payload } = signSessionToken(
        {
          sub: owner.id,
          username: owner.username,
          role: owner.role,
          tv: owner.tokenVersion,
        },
        sessionSecret
      );
      res.status(201).json({
        token,
        expiresAt: payload.exp,
        account: store.toPublicSummary(owner),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'CLAIM_FAILED';
      if (msg === 'OWNER_ALREADY_CLAIMED') {
        res.status(409).json({ error: 'Akun Owner sudah diklaim.' });
        return;
      }
      res.status(400).json({ error: 'Gagal mengklaim akun Owner.' });
    }
  });

  // Register standard player account (strictly role = 'player')
  router.post('/auth/register', authStrictLimiter.middleware(), (req, res) => {
    const { username, password, displayName } = req.body ?? {};
    if (typeof username !== 'string' || !isValidUsername(username.trim())) {
      res.status(400).json({ error: 'Username harus 3–20 karakter (huruf, angka, underscore).' });
      return;
    }
    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      res.status(400).json({ error: strength.reason });
      return;
    }

    try {
      const account = store.registerPlayer(
        username,
        password,
        typeof displayName === 'string' ? displayName : undefined
      );
      const { token, payload } = signSessionToken(
        {
          sub: account.id,
          username: account.username,
          role: account.role,
          tv: account.tokenVersion,
        },
        sessionSecret
      );
      res.status(201).json({
        token,
        expiresAt: payload.exp,
        account: store.toPublicSummary(account),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'USERNAME_TAKEN') {
        res.status(409).json({ error: 'Username sudah dipakai pemain lain.' });
        return;
      }
      res.status(400).json({ error: 'Registrasi gagal. Periksa kembali data yang diisi.' });
    }
  });

  // Encrypted login with progressive brute-force lockout protection
  router.post('/auth/login', authStrictLimiter.middleware(), (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Username dan password wajib diisi.' });
      return;
    }
    const cleanUser = username.trim();
    if (cleanUser.length < 3 || cleanUser.length > 32 || password.length < 1 || password.length > 128) {
      res.status(400).json({ error: 'Format username atau password tidak valid.' });
      return;
    }

    const ip = getClientIp(req);
    const preCheck = bruteForce.check(ip, cleanUser);
    if (!preCheck.allowed) {
      res.setHeader('Retry-After', String(preCheck.retryAfterSeconds));
      res.status(429).json({
        error: preCheck.reason,
        code: 'BRUTE_FORCE_LOCKED',
        retryAfterSeconds: preCheck.retryAfterSeconds,
        remainingAttempts: 0,
      });
      return;
    }

    try {
      const account = store.authenticate(cleanUser, password);
      if (!account) {
        const failState = bruteForce.recordFailure(ip, cleanUser);
        store.appendAudit(
          cleanUser.toLowerCase(),
          'player',
          failState.allowed ? 'LOGIN_FAILED' : 'BRUTE_FORCE_LOCKED',
          failState.allowed
            ? `Login gagal (sisa ${failState.remainingAttempts} percobaan).`
            : `Akun dikunci ${failState.retryAfterSeconds} detik akibat percobaan gagal beruntun.`
        );
        if (!failState.allowed) {
          res.setHeader('Retry-After', String(failState.retryAfterSeconds));
          res.status(429).json({
            error: failState.reason,
            code: 'BRUTE_FORCE_LOCKED',
            retryAfterSeconds: failState.retryAfterSeconds,
            remainingAttempts: 0,
          });
          return;
        }
        res.status(401).json({
          error: `Username atau password salah. Sisa ${failState.remainingAttempts} percobaan sebelum dikunci.`,
          code: 'INVALID_CREDENTIALS',
          remainingAttempts: failState.remainingAttempts,
        });
        return;
      }

      bruteForce.recordSuccess(ip, cleanUser);
      const { token, payload } = signSessionToken(
        {
          sub: account.id,
          username: account.username,
          role: account.role,
          tv: account.tokenVersion,
        },
        sessionSecret
      );
      store.appendAudit(account.username, account.role, 'LOGIN_SUCCESS', 'Login berhasil (sesi terenkripsi aktif).');
      res.json({
        token,
        expiresAt: payload.exp,
        account: store.toPublicSummary(account),
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'ACCOUNT_BANNED') {
        res.status(403).json({ error: 'Akun ini sedang diblokir oleh administrator.' });
        return;
      }
      res.status(500).json({ error: 'Terjadi kesalahan saat verifikasi login.' });
    }
  });

  // Current authenticated session
  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ account: store.toPublicSummary(req.account!) });
  });

  // Logout & revoke active token version
  router.post('/auth/logout', requireAuth, writeLimiter.middleware(), (req: AuthenticatedRequest, res) => {
    store.revokeSessions(req.account!.id);
    res.json({ ok: true });
  });

  // Emergency session rotation (self for any signed-in user; 'all' strictly for Owner)
  router.post('/auth/revoke-all', requireAuth, writeLimiter.middleware(), (req: AuthenticatedRequest, res) => {
    const scope = req.body?.scope === 'all' ? 'all' : 'self';
    const actor = req.account!;
    if (scope === 'all') {
      if (actor.role !== 'owner') {
        res.status(403).json({ error: 'Hanya Owner yang dapat mencabut sesi seluruh akun.' });
        return;
      }
      const affected = store.revokeAllSessions(actor);
      const refreshed = store.findById(actor.id)!;
      const { token, payload } = signSessionToken(
        {
          sub: refreshed.id,
          username: refreshed.username,
          role: refreshed.role,
          tv: refreshed.tokenVersion,
        },
        sessionSecret
      );
      res.json({
        ok: true,
        scope: 'all',
        affectedAccounts: affected,
        token,
        expiresAt: payload.exp,
        account: store.toPublicSummary(refreshed),
      });
      return;
    }

    const updated = store.revokeSessions(actor.id);
    if (!updated) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    const { token, payload } = signSessionToken(
      {
        sub: updated.id,
        username: updated.username,
        role: updated.role,
        tv: updated.tokenVersion,
      },
      sessionSecret
    );
    res.json({
      ok: true,
      scope: 'self',
      affectedAccounts: 1,
      token,
      expiresAt: payload.exp,
      account: store.toPublicSummary(updated),
    });
  });

  // Toggle exclusive single-session account lock
  router.post('/auth/exclusive-lock', requireAuth, writeLimiter.middleware(), (req: AuthenticatedRequest, res) => {
    const enabled = Boolean(req.body?.enabled);
    const updated = store.toggleExclusiveLock(req.account!.id, enabled);
    res.json({ account: updated ? store.toPublicSummary(updated) : null });
  });

  // Change password (re-hashes with fresh salt + revokes old tokens)
  router.post('/auth/change-password', requireAuth, writeLimiter.middleware(), (req: AuthenticatedRequest, res) => {
    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      res.status(400).json({ error: 'Password lama dan password baru wajib diisi.' });
      return;
    }
    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      res.status(400).json({ error: strength.reason });
      return;
    }

    try {
      const updated = store.changePassword(req.account!.id, currentPassword, newPassword);
      const { token, payload } = signSessionToken(
        {
          sub: updated.id,
          username: updated.username,
          role: updated.role,
          tv: updated.tokenVersion,
        },
        sessionSecret
      );
      res.json({
        ok: true,
        token,
        expiresAt: payload.exp,
        account: store.toPublicSummary(updated),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'INVALID_CURRENT_PASSWORD') {
        res.status(401).json({ error: 'Password lama tidak sesuai.' });
        return;
      }
      if (msg === 'ENV_MANAGED_PASSWORD') {
        res.status(400).json({ error: 'Password owner dikelola oleh environment variable OWNER_PASSWORD.' });
        return;
      }
      res.status(400).json({ error: 'Gagal mengubah password.' });
    }
  });

  // Live security & rate-limit snapshot (Owner / Admin / Moderator only)
  router.get(
    '/security/status',
    requireAuth,
    requireMinRole(['owner', 'admin', 'moderator']),
    (_req, res) => {
      res.json({
        bruteForce: bruteForce.getSnapshot(),
        rateLimiters: [
          globalApiLimiter.getStats(),
          authStrictLimiter.getStats(),
          writeLimiter.getStats(),
        ],
        accounts: store.listAccounts(),
        bannedIps: store.listBannedIps(),
        auditLogs: store.getRecentAuditLogs(40),
      });
    }
  );

  // Clear brute-force lockouts (Owner / Admin only)
  router.post(
    '/security/unlock',
    requireAuth,
    requireMinRole(['owner', 'admin']),
    writeLimiter.middleware(),
    (req: AuthenticatedRequest, res) => {
      const cleared = bruteForce.unlockAllForIp();
      store.appendAudit(
        req.account!.username,
        req.account!.role,
        'LOCKOUTS_CLEARED',
        `${cleared} catatan lockout brute force dibersihkan.`
      );
      res.json({ ok: true, cleared });
    }
  );

  // Ban an IP address (Owner / Admin only; refuses self-banning caller's current IP)
  router.post(
    '/security/ip-ban',
    requireAuth,
    requireMinRole(['owner', 'admin']),
    writeLimiter.middleware(),
    (req: AuthenticatedRequest, res) => {
      const { ip, reason } = req.body ?? {};
      if (typeof ip !== 'string' || !isValidIpAddress(ip)) {
        res.status(400).json({ error: 'Format alamat IP tidak valid (contoh: 203.0.113.10).' });
        return;
      }
      const targetIp = normalizeIp(ip);
      const callerIp = getClientIp(req);
      if (targetIp === callerIp) {
        res.status(400).json({ error: 'Tidak dapat memblokir alamat IP perangkatmu sendiri.' });
        return;
      }
      const safeReason = typeof reason === 'string' ? reason : '';
      const record = store.banIp(targetIp, safeReason, req.account!);
      res.status(201).json({ ok: true, record, bannedIps: store.listBannedIps() });
    }
  );

  // Unban an IP address (Owner / Admin only)
  router.delete(
    '/security/ip-ban',
    requireAuth,
    requireMinRole(['owner', 'admin']),
    writeLimiter.middleware(),
    (req: AuthenticatedRequest, res) => {
      const rawIp = typeof req.body?.ip === 'string' ? req.body.ip : typeof req.query.ip === 'string' ? req.query.ip : '';
      if (!isValidIpAddress(rawIp)) {
        res.status(400).json({ error: 'Alamat IP tidak valid.' });
        return;
      }
      const removed = store.unbanIp(rawIp, req.account!);
      if (!removed) {
        res.status(404).json({ error: 'Alamat IP tidak ditemukan di daftar blokir.' });
        return;
      }
      res.json({ ok: true, bannedIps: store.listBannedIps() });
    }
  );

  // Assign role (Owner / Admin only)
  router.post(
    '/roles/assign',
    requireAuth,
    requireMinRole(['owner', 'admin']),
    writeLimiter.middleware(),
    (req: AuthenticatedRequest, res) => {
      const { username, role } = req.body ?? {};
      if (typeof username !== 'string' || typeof role !== 'string' || !VALID_ROLES.has(role as ServerRole)) {
        res.status(400).json({ error: 'Username atau role tidak valid.' });
        return;
      }
      try {
        const updated = store.setRole(username, role as ServerRole, req.account!);
        res.json({ account: store.toPublicSummary(updated) });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'TARGET_NOT_FOUND') {
          res.status(404).json({ error: 'Akun target tidak ditemukan.' });
          return;
        }
        res.status(403).json({ error: 'Tidak diizinkan mengubah role akun tersebut.' });
      }
    }
  );

  // Ban / unban account (Owner / Admin / Moderator)
  router.post(
    '/roles/ban',
    requireAuth,
    requireMinRole(['owner', 'admin', 'moderator']),
    writeLimiter.middleware(),
    (req: AuthenticatedRequest, res) => {
      const { username, banned } = req.body ?? {};
      if (typeof username !== 'string') {
        res.status(400).json({ error: 'Username wajib diisi.' });
        return;
      }
      try {
        const updated = store.setBanned(username, Boolean(banned), req.account!);
        res.json({ account: store.toPublicSummary(updated) });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'TARGET_NOT_FOUND') {
          res.status(404).json({ error: 'Akun target tidak ditemukan.' });
          return;
        }
        res.status(403).json({ error: 'Tidak dapat memblokir akun Owner.' });
      }
    }
  );

  // Append server-side command audit record
  router.post('/commands/audit', requireAuth, writeLimiter.middleware(), (req: AuthenticatedRequest, res) => {
    const { action, detail } = req.body ?? {};
    if (typeof action !== 'string' || typeof detail !== 'string') {
      res.status(400).json({ error: 'Action dan detail wajib berupa teks.' });
      return;
    }
    const entry = store.appendAudit(req.account!.username, req.account!.role, action, detail);
    res.status(201).json({ entry });
  });

  // Private Server Registry & Live Room API
  router.get('/private-servers', (_req, res) => {
    res.json({
      servers: privateServerHub.listSummaries(),
      timestamp: Date.now(),
    });
  });

  router.post('/private-servers', writeLimiter.middleware(), (req, res) => {
    try {
      const body = req.body ?? {};
      const result = privateServerHub.createRoom({
        code: typeof body.code === 'string' ? body.code : undefined,
        name: typeof body.name === 'string' ? body.name : undefined,
        hostName: typeof body.hostName === 'string' ? body.hostName : undefined,
        passcode: typeof body.passcode === 'string' ? body.passcode : undefined,
        settings: body.settings && typeof body.settings === 'object' ? body.settings : undefined,
      });
      res.status(201).json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'ROOM_EXISTS') {
        res.status(409).json({ error: 'Kode private server sudah digunakan. Pilih kode lain.' });
        return;
      }
      if (msg === 'ROOM_LIMIT') {
        res.status(429).json({ error: 'Batas jumlah private server aktif sudah penuh.' });
        return;
      }
      res.status(400).json({ error: 'Gagal membuat private server.' });
    }
  });

  router.patch('/private-servers/:code', writeLimiter.middleware(), (req, res) => {
    try {
      const hostSecret =
        typeof req.headers['x-host-secret'] === 'string'
          ? req.headers['x-host-secret']
          : typeof req.body?.hostSecret === 'string'
          ? req.body.hostSecret
          : undefined;
      const updated = privateServerHub.updateRoom(String(req.params.code), hostSecret, {
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        settings: req.body?.settings && typeof req.body.settings === 'object' ? req.body.settings : undefined,
      });
      res.json({ server: updated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'NOT_FOUND') {
        res.status(404).json({ error: 'Private server tidak ditemukan.' });
        return;
      }
      if (msg === 'FORBIDDEN') {
        res.status(403).json({ error: 'Hanya host pembuat server yang dapat mengubah pengaturan.' });
        return;
      }
      res.status(400).json({ error: 'Gagal memperbarui private server.' });
    }
  });

  router.delete('/private-servers/:code', writeLimiter.middleware(), (req, res) => {
    try {
      const hostSecret =
        typeof req.headers['x-host-secret'] === 'string'
          ? req.headers['x-host-secret']
          : typeof req.query.hostSecret === 'string'
          ? req.query.hostSecret
          : undefined;
      privateServerHub.deleteRoom(String(req.params.code), hostSecret);
      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'NOT_FOUND') {
        res.status(404).json({ error: 'Private server tidak ditemukan.' });
        return;
      }
      if (msg === 'FORBIDDEN') {
        res.status(403).json({ error: 'Hanya host pembuat server yang dapat menutup server.' });
        return;
      }
      res.status(400).json({ error: 'Gagal menutup private server.' });
    }
  });

  // Downloadable Web App Launchers & Standalone Private Server Package
  router.get('/download/:target', (req, res) => {
    const protocol = req.headers['x-forwarded-proto'] === 'https' ? 'https' : req.protocol || 'http';
    const host = String(req.headers.host || 'localhost:3000');
    const originUrl = `${protocol}://${host}`;
    const q = req.query;
    const asset = buildDownloadableAsset({
      target: String(req.params.target || ''),
      originUrl,
      serverCode: typeof q.code === 'string' ? q.code : undefined,
      serverName: typeof q.name === 'string' ? q.name : undefined,
      motd: typeof q.motd === 'string' ? q.motd : undefined,
      gemMultiplier: q.gems !== undefined ? Number(q.gems) : undefined,
      speedMultiplier: q.speed !== undefined ? Number(q.speed) : undefined,
      maxPlayers: q.maxPlayers !== undefined ? Number(q.maxPlayers) : undefined,
      freeBuild: q.freeBuild === undefined ? true : q.freeBuild !== 'false',
      botCount: q.bots !== undefined ? Number(q.bots) : undefined,
    });
    if (!asset) {
      res.status(404).json({ error: 'File unduhan tidak ditemukan.' });
      return;
    }
    res.setHeader('Content-Type', asset.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${asset.filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(asset.body);
  });

  // Catch-all for unknown /api routes
  router.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  return router;
}
