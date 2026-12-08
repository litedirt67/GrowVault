import crypto from 'node:crypto';

const SCRYPT_KEYLEN = 64;
const SCRYPT_COST = 16384; // N = 2^14
const SCRYPT_BLOCK_SIZE = 8; // r = 8
const SCRYPT_PARALLEL = 1; // p = 1
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export interface PasswordHashRecord {
  algorithm: 'scrypt-v1';
  salt: string;
  hash: string;
  params: { N: number; r: number; p: number; keylen: number };
}

export interface SessionPayload {
  sub: string;
  username: string;
  role: 'owner' | 'admin' | 'moderator' | 'vip' | 'player';
  tv: number; // tokenVersion for single-session revocation
  iat: number;
  exp: number;
}

/**
 * Hash a plaintext password using Node's native crypto.scrypt with a fresh 16-byte CSPRNG salt.
 */
export function hashPassword(password: string): PasswordHashRecord {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_COST,
    r: SCRYPT_BLOCK_SIZE,
    p: SCRYPT_PARALLEL,
  });
  return {
    algorithm: 'scrypt-v1',
    salt,
    hash: derived.toString('hex'),
    params: {
      N: SCRYPT_COST,
      r: SCRYPT_BLOCK_SIZE,
      p: SCRYPT_PARALLEL,
      keylen: SCRYPT_KEYLEN,
    },
  };
}

/**
 * Verify a candidate password against a stored scrypt hash using constant-time comparison.
 */
export function verifyPassword(password: string, record: PasswordHashRecord): boolean {
  if (
    !record ||
    record.algorithm !== 'scrypt-v1' ||
    typeof record.salt !== 'string' ||
    typeof record.hash !== 'string'
  ) {
    return false;
  }
  try {
    const keylen = record.params?.keylen ?? SCRYPT_KEYLEN;
    const derived = crypto.scryptSync(password, record.salt, keylen, {
      N: record.params?.N ?? SCRYPT_COST,
      r: record.params?.r ?? SCRYPT_BLOCK_SIZE,
      p: record.params?.p ?? SCRYPT_PARALLEL,
    });
    const expected = Buffer.from(record.hash, 'hex');
    if (derived.length !== expected.length) {
      return false;
    }
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/**
 * Evaluate password strength cleanly without exposing any secret values.
 */
export function validatePasswordStrength(password: string): { valid: boolean; reason?: string } {
  if (typeof password !== 'string') {
    return { valid: false, reason: 'Password harus berupa teks.' };
  }
  if (password.length < 8) {
    return { valid: false, reason: 'Password minimal 8 karakter.' };
  }
  if (password.length > 128) {
    return { valid: false, reason: 'Password maksimal 128 karakter.' };
  }
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasDigit = /\d/.test(password);
  if (!hasLetter || !hasDigit) {
    return { valid: false, reason: 'Password harus mengandung huruf dan angka.' };
  }
  return { valid: true };
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

/**
 * Sign a compact HMAC-SHA256 bearer session token.
 */
export function signSessionToken(
  claims: Omit<SessionPayload, 'iat' | 'exp'>,
  secret: Buffer,
  ttlMs: number = SESSION_TTL_MS
): { token: string; payload: SessionPayload } {
  const now = Date.now();
  const payload: SessionPayload = {
    ...claims,
    iat: now,
    exp: now + ttlMs,
  };
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'GVT' }));
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = crypto.createHmac('sha256', secret).update(signingInput).digest();
  const sigB64 = base64UrlEncode(sig);
  return { token: `${signingInput}.${sigB64}`, payload };
}

/**
 * Verify signature and expiry of a bearer token with constant-time HMAC check.
 */
export function verifySessionToken(token: string, secret: Buffer, nowMs: number = Date.now()): SessionPayload | null {
  if (typeof token !== 'string' || token.length > 1024) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  try {
    const signingInput = `${headerB64}.${payloadB64}`;
    const expectedSig = crypto.createHmac('sha256', secret).update(signingInput).digest();
    const actualSig = base64UrlDecode(sigB64);
    if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
      return null;
    }
    const parsed = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as Partial<SessionPayload>;
    if (
      typeof parsed.sub !== 'string' ||
      typeof parsed.username !== 'string' ||
      typeof parsed.role !== 'string' ||
      typeof parsed.tv !== 'number' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.iat !== 'number'
    ) {
      return null;
    }
    if (nowMs >= parsed.exp) return null;
    return parsed as SessionPayload;
  } catch {
    return null;
  }
}

export function resolveSessionSecret(): Buffer {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  return crypto.randomBytes(32);
}
