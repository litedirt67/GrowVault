import { sanitizeWorldName } from './worldGen';

export interface DoorConfig {
  tileKey: string;
  tx: number;
  ty: number;
  label: string;
  doorId: string;
  /** Destination format: "WORLDNAME", "WORLDNAME:ID", or ":ID" (same-world teleport) */
  destination: string;
  isPublic: boolean;
}

export type ParsedDoorDestination =
  | { kind: 'none' }
  | { kind: 'same_world'; targetId: string }
  | { kind: 'world'; worldName: string; targetId?: string };

export function sanitizeDoorLabel(raw: string): string {
  return raw
    .replace(/[\r\n\t<>]+/g, '')
    .trim()
    .slice(0, 32);
}

export function sanitizeDoorId(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '')
    .slice(0, 16);
}

export function sanitizeDoorDestination(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) return '';
  if (trimmed.startsWith(':')) {
    const id = sanitizeDoorId(trimmed.slice(1));
    return id ? `:${id}` : '';
  }
  const [wPart, idPart] = trimmed.split(':');
  const worldName = sanitizeWorldName(wPart || '');
  const targetId = idPart ? sanitizeDoorId(idPart) : '';
  if (!worldName) return targetId ? `:${targetId}` : '';
  return targetId ? `${worldName}:${targetId}` : worldName;
}

export function parseDoorDestination(raw: string): ParsedDoorDestination {
  const clean = sanitizeDoorDestination(raw);
  if (!clean) return { kind: 'none' };
  if (clean.startsWith(':')) {
    return { kind: 'same_world', targetId: clean.slice(1) };
  }
  const [worldName, targetId] = clean.split(':');
  return targetId
    ? { kind: 'world', worldName, targetId }
    : { kind: 'world', worldName };
}

export function findDoorById(
  doors: Iterable<DoorConfig>,
  targetId: string,
  excludeKey?: string
): DoorConfig | undefined {
  const wanted = sanitizeDoorId(targetId);
  if (!wanted) return undefined;
  for (const d of doors) {
    if (excludeKey && d.tileKey === excludeKey) continue;
    if (d.doorId && d.doorId.toUpperCase() === wanted) return d;
  }
  return undefined;
}
