import { AIR_ID, BLOCK_BY_ID } from '../assets/blocks/index';
import {
  MAX_RLE_RUNS,
  packWorldForFirestore,
  sanitizeWorldName,
  unpackWorldFromFirestore,
} from './worldGen';
import type { RleWorldPayload, WorldData, WorldTheme } from './types';

export const BACKUP_FORMAT_VERSION = 2;
export const MAX_BACKUP_FILE_BYTES = 256 * 1024; // 256 KB strict guard

const VALID_THEMES = new Set<WorldTheme>(['daylight', 'sunset', 'night', 'harvest', 'crystal']);

export interface WorldBackupEnvelope {
  format: 'growvault-world';
  version: number;
  exportedAt: string;
  payload: RleWorldPayload;
  signs?: Record<string, string>;
}

export function serializeWorldBackup(
  world: WorldData,
  signs?: Record<string, string>
): string {
  const payload = packWorldForFirestore(world);
  const safeSigns: Record<string, string> = {};
  if (signs) {
    for (const [k, v] of Object.entries(signs)) {
      if (/^\d{1,3},\d{1,3}$/.test(k) && typeof v === 'string' && v.trim().length > 0) {
        safeSigns[k] = sanitizeSignText(v);
      }
    }
  }
  const envelope: WorldBackupEnvelope = {
    format: 'growvault-world',
    version: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    payload,
    ...(Object.keys(safeSigns).length > 0 ? { signs: safeSigns } : {}),
  };
  return JSON.stringify(envelope, null, 2);
}

export function sanitizeSignText(raw: string): string {
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 60);
}

function validateParallelRle(
  ids: unknown,
  lens: unknown,
  expectedTotal: number
): string | null {
  if (!Array.isArray(ids) || !Array.isArray(lens)) {
    return 'Data RLE tidak valid (bukan array).';
  }
  if (ids.length === 0 || ids.length !== lens.length || ids.length > MAX_RLE_RUNS) {
    return `Jumlah run RLE harus antara 1 dan ${MAX_RLE_RUNS}.`;
  }
  let sum = 0;
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    const len = lens[i];
    if (typeof id !== 'number' || !Number.isInteger(id) || id < 0 || id > 9999) {
      return `ID blok tidak valid pada index ${i}.`;
    }
    if (id !== AIR_ID && !BLOCK_BY_ID.has(id)) {
      return `ID blok #${id} tidak dikenali oleh katalog GrowVault.`;
    }
    if (typeof len !== 'number' || !Number.isInteger(len) || len < 1 || len > expectedTotal) {
      return `Panjang run RLE tidak valid pada index ${i}.`;
    }
    sum += len;
    if (sum > expectedTotal) {
      return 'Total tile RLE melebihi ukuran world.';
    }
  }
  if (sum !== expectedTotal) {
    return `Total tile RLE (${sum}) tidak cocok dengan dimensi world (${expectedTotal}).`;
  }
  return null;
}

export type ParseBackupResult =
  | { ok: true; world: WorldData; signs: Record<string, string> }
  | { ok: false; error: string };

export function parseWorldBackup(rawJson: string): ParseBackupResult {
  if (typeof rawJson !== 'string' || rawJson.length === 0) {
    return { ok: false, error: 'File backup kosong.' };
  }
  if (rawJson.length > MAX_BACKUP_FILE_BYTES) {
    return { ok: false, error: 'Ukuran file backup melebihi batas 256 KB.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Format JSON tidak valid.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Struktur backup tidak valid.' };
  }
  const env = parsed as Record<string, unknown>;
  if (env.format !== 'growvault-world') {
    return { ok: false, error: 'Bukan file backup GrowVault (.gvworld.json).' };
  }
  const p = env.payload as Record<string, unknown> | undefined;
  if (!p || typeof p !== 'object') {
    return { ok: false, error: 'Payload world tidak ditemukan.' };
  }

  const cleanName = typeof p.name === 'string' ? sanitizeWorldName(p.name) : '';
  if (!cleanName) {
    return { ok: false, error: 'Nama world tidak valid.' };
  }
  const width = p.width;
  const height = p.height;
  if (
    typeof width !== 'number' ||
    typeof height !== 'number' ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 24 ||
    width > 100 ||
    height < 16 ||
    height > 60
  ) {
    return { ok: false, error: 'Dimensi world di luar batas aman (24–100 × 16–60).' };
  }

  const theme = p.theme;
  if (typeof theme !== 'string' || !VALID_THEMES.has(theme as WorldTheme)) {
    return { ok: false, error: 'Tema langit world tidak dikenal.' };
  }

  const total = width * height;
  const fgErr = validateParallelRle(p.fgIds, p.fgLens, total);
  if (fgErr) return { ok: false, error: `Foreground: ${fgErr}` };
  const bgErr = validateParallelRle(p.bgIds, p.bgLens, total);
  if (bgErr) return { ok: false, error: `Background: ${bgErr}` };

  const ownerName =
    typeof p.ownerName === 'string' && p.ownerName.trim().length > 0
      ? p.ownerName.trim().slice(0, 24)
      : 'Imported';
  const ownerId =
    typeof p.ownerId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(p.ownerId)
      ? p.ownerId
      : 'local_import';

  const safePayload: RleWorldPayload = {
    name: cleanName,
    ownerId,
    ownerName,
    isLocked: Boolean(p.isLocked),
    isPublic: p.isPublic !== false,
    width,
    height,
    theme: theme as WorldTheme,
    fgIds: p.fgIds as number[],
    fgLens: p.fgLens as number[],
    bgIds: p.bgIds as number[],
    bgLens: p.bgLens as number[],
  };

  const signs: Record<string, string> = {};
  if (env.signs && typeof env.signs === 'object' && !Array.isArray(env.signs)) {
    let count = 0;
    for (const [k, v] of Object.entries(env.signs as Record<string, unknown>)) {
      if (count >= 40) break;
      if (/^\d{1,3},\d{1,3}$/.test(k) && typeof v === 'string') {
        const clean = sanitizeSignText(v);
        if (clean) {
          signs[k] = clean;
          count++;
        }
      }
    }
  }

  return {
    ok: true,
    world: unpackWorldFromFirestore(safePayload),
    signs,
  };
}
