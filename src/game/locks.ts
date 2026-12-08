import { AIR_ID, getBlock } from '../assets/blocks/index';
import { hasMinRole } from './roles';
import type { Role, WorldData } from './types';

export interface PlacedLock {
  tileKey: string;
  tx: number;
  ty: number;
  blockId: number;
  ownerId: string;
  ownerName: string;
  isPublic: boolean;
  ignoreEmptyAir: boolean;
  /** Trusted GrowIDs / display names (stored lowercase for comparison, displayed nicely) */
  accessList: string[];
  /** Claimed tile keys ("tx,ty") for Area Locks (empty for World Locks which cover whole world) */
  tiles: string[];
}

export function lockTileKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

export function getLockTileBudget(blockId: number): number {
  const def = getBlock(blockId);
  if (!def?.isLock) return 0;
  if (typeof def.lockMaxTiles === 'number') return def.lockMaxTiles;
  return (def.lockRadius ?? 0) >= 999 ? 9999 : Math.max(1, (def.lockRadius ?? 2) * 8);
}

export function isWorldScopeLock(blockId: number): boolean {
  return getLockTileBudget(blockId) >= 9999;
}

export function isAreaScopeLock(blockId: number): boolean {
  const b = getLockTileBudget(blockId);
  return b > 0 && b < 9999;
}

export function getLockBorderColor(blockId: number): { stroke: string; fill: string } {
  switch (blockId) {
    case 20: // Small Lock (amber-teal like classic Growtopia)
      return { stroke: 'rgba(251, 191, 36, 0.9)', fill: 'rgba(251, 191, 36, 0.14)' };
    case 21: // Big Lock (sky cyan)
      return { stroke: 'rgba(56, 189, 248, 0.9)', fill: 'rgba(56, 189, 248, 0.14)' };
    case 22: // Huge Lock (emerald)
      return { stroke: 'rgba(52, 211, 153, 0.9)', fill: 'rgba(52, 211, 153, 0.14)' };
    case 61: // Builder's Lock (orange)
      return { stroke: 'rgba(251, 146, 60, 0.9)', fill: 'rgba(251, 146, 60, 0.14)' };
    default:
      return { stroke: 'rgba(125, 211, 252, 0.9)', fill: 'rgba(125, 211, 252, 0.12)' };
  }
}

export function sanitizeAccessName(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_ -]/g, '').trim().slice(0, 24);
}

/**
 * Classic Growtopia BFS flood-fill for Small Lock (10), Big Lock (48),
 * Builder's Lock (64), and Huge Lock (200).
 * Respects world bounds, avoids Main Door & Bedrock, and never overlaps other area locks.
 */
export function computeAreaLockTiles(
  world: WorldData,
  lockTx: number,
  lockTy: number,
  maxTiles: number,
  ignoreEmptyAir: boolean,
  existingLocks: Iterable<PlacedLock>
): string[] {
  if (maxTiles <= 0 || maxTiles >= 9999) return [];

  const selfKey = lockTileKey(lockTx, lockTy);
  const occupiedByOther = new Set<string>();
  for (const lk of existingLocks) {
    if (lk.tileKey === selfKey) continue;
    occupiedByOther.add(lk.tileKey);
    for (const tk of lk.tiles) occupiedByOther.add(tk);
  }

  const claimed: string[] = [selfKey];
  const visited = new Set<string>([selfKey]);
  const queue: Array<[number, number]> = [[lockTx, lockTy]];
  // Prefer radial expansion like Growtopia (up, down, left, right)
  const dirs: Array<[number, number]> = [
    [0, -1],
    [-1, 0],
    [1, 0],
    [0, 1],
  ];

  let head = 0;
  const maxScan = Math.min(world.width * world.height, maxTiles * 6 + 64);
  let scanned = 0;

  while (head < queue.length && claimed.length < maxTiles && scanned < maxScan) {
    const [cx, cy] = queue[head++];
    scanned++;
    for (const [dx, dy] of dirs) {
      if (claimed.length >= maxTiles) break;
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= world.width || ny < 0 || ny >= world.height) continue;
      const key = lockTileKey(nx, ny);
      if (visited.has(key)) continue;
      visited.add(key);

      if (occupiedByOther.has(key)) continue;
      const idx = ny * world.width + nx;
      const fgId = world.fg[idx];
      const bgId = world.bg[idx];
      // Never lock Bedrock (#4) or Main Door (#17)
      if (fgId === 4 || fgId === 17) continue;

      const isAir = fgId === AIR_ID && bgId === AIR_ID;
      if (ignoreEmptyAir && isAir) {
        // Still traverse adjacent blocks only within short distance
        if (Math.abs(nx - lockTx) + Math.abs(ny - lockTy) <= 8) {
          queue.push([nx, ny]);
        }
        continue;
      }

      claimed.push(key);
      queue.push([nx, ny]);
    }
  }

  return claimed;
}

export function actorHasLockAccess(
  lock: PlacedLock,
  actorId: string,
  actorName: string,
  role: Role
): boolean {
  if (hasMinRole(role, 'admin')) return true;
  if (lock.ownerId === actorId) return true;
  const lower = actorName.trim().toLowerCase();
  if (!lower) return false;
  if (lock.ownerName.trim().toLowerCase() === lower) return true;
  return lock.accessList.some((n) => n.trim().toLowerCase() === lower);
}

export function canActorEditTile(
  world: WorldData,
  tx: number,
  ty: number,
  actorId: string,
  actorName: string,
  role: Role,
  locks: Map<string, PlacedLock>,
  isBreakingLockItself: boolean = false
): { allowed: boolean; reason?: string; lock?: PlacedLock } {
  if (hasMinRole(role, 'admin')) return { allowed: true };

  const idx = ty * world.width + tx;
  const isSpecialTile = world.fg[idx] === 4 || world.fg[idx] === 17;
  if (isSpecialTile && hasMinRole(role, 'moderator')) {
    return { allowed: true };
  }

  const key = lockTileKey(tx, ty);

  // 1. Check direct lock on this tile first
  const directLock = locks.get(key);
  if (directLock) {
    const isOwner =
      directLock.ownerId === actorId ||
      directLock.ownerName.trim().toLowerCase() === actorName.trim().toLowerCase();
    if (!isOwner) {
      return {
        allowed: false,
        lock: directLock,
        reason: `Lock ini milik ${directLock.ownerName}.`,
      };
    }
    return { allowed: true, lock: directLock };
  }

  // 2. Check world-scope lock
  let worldLock: PlacedLock | undefined;
  for (const lk of locks.values()) {
    if (isWorldScopeLock(lk.blockId)) {
      worldLock = lk;
      break;
    }
  }
  if (worldLock) {
    if (isBreakingLockItself && worldLock.ownerId !== actorId) {
      return {
        allowed: false,
        lock: worldLock,
        reason: `World dikunci oleh ${worldLock.ownerName}.`,
      };
    }
    if (worldLock.isPublic || actorHasLockAccess(worldLock, actorId, actorName, role)) {
      return { allowed: true, lock: worldLock };
    }
    return {
      allowed: false,
      lock: worldLock,
      reason: `World ${world.name} dikunci oleh ${worldLock.ownerName}.`,
    };
  } else if (world.isLocked && world.ownerId !== actorId) {
    return {
      allowed: false,
      reason: `World ${world.name} terkunci oleh ${world.ownerName}.`,
    };
  }

  // 3. Check area locks claiming this tile
  for (const lk of locks.values()) {
    if (!isAreaScopeLock(lk.blockId)) continue;
    if (lk.tiles.includes(key)) {
      if (lk.isPublic || actorHasLockAccess(lk, actorId, actorName, role)) {
        return { allowed: true, lock: lk };
      }
      const def = getBlock(lk.blockId);
      return {
        allowed: false,
        lock: lk,
        reason: `Area dikunci (${def?.name ?? 'Lock'}) oleh ${lk.ownerName}.`,
      };
    }
  }

  return { allowed: true };
}
