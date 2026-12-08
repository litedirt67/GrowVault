import type { Role } from './types';

export interface RoleMeta {
  id: Role;
  label: string;
  shortLabel: string;
  rank: number;
  color: string;
  nameColor: string;
  description: string;
}

export const ROLE_META: Record<Role, RoleMeta> = {
  owner: {
    id: 'owner',
    label: 'Owner',
    shortLabel: 'OWN',
    rank: 100,
    color: '#F59E0B',
    nameColor: '#FDE68A',
    description: 'Pemilik utama server. Akses penuh ke semua command, role, world lock, dan keamanan.',
  },
  admin: {
    id: 'admin',
    label: 'Admin',
    shortLabel: 'ADM',
    rank: 80,
    color: '#EF4444',
    nameColor: '#FCA5A5',
    description: 'Administrator. Dapat memberi item, mengubah gem, moderasi, dan membuka proteksi brute force.',
  },
  moderator: {
    id: 'moderator',
    label: 'Moderator',
    shortLabel: 'MOD',
    rank: 60,
    color: '#38BDF8',
    nameColor: '#BAE6FD',
    description: 'Penjaga komunitas. Dapat memantau log keamanan, ban/unban pemain, dan teleport.',
  },
  vip: {
    id: 'vip',
    label: 'VIP',
    shortLabel: 'VIP',
    rank: 30,
    color: '#10B981',
    nameColor: '#A7F3D0',
    description: 'Builder VIP. Dapat mengganti tema world milik sendiri dan teleport cepat.',
  },
  player: {
    id: 'player',
    label: 'Player',
    shortLabel: 'PLY',
    rank: 10,
    color: '#CBD5E1',
    nameColor: '#F8FAFC',
    description: 'Pemain standar. Bisa membangun, bertani gem, splice blok, dan mengunci world sendiri.',
  },
};

export const ROLE_ORDER: readonly Role[] = ['owner', 'admin', 'moderator', 'vip', 'player'];

export function isValidRole(value: string): value is Role {
  return value in ROLE_META;
}

export function getRoleRank(role: Role): number {
  return ROLE_META[role]?.rank ?? 0;
}

export function hasMinRole(role: Role, minRole: Role): boolean {
  return getRoleRank(role) >= getRoleRank(minRole);
}

export function canGiveItems(role: Role): boolean {
  return hasMinRole(role, 'admin');
}

export function canSetGems(role: Role): boolean {
  return hasMinRole(role, 'admin');
}

export function canAssignRoles(role: Role): boolean {
  return hasMinRole(role, 'admin');
}

export function canBanPlayers(role: Role): boolean {
  return hasMinRole(role, 'moderator');
}

export function canModerate(role: Role): boolean {
  return hasMinRole(role, 'moderator');
}

export function canBypassWorldLock(role: Role): boolean {
  return hasMinRole(role, 'admin');
}

export function canViewSecurityPanel(role: Role): boolean {
  return hasMinRole(role, 'moderator');
}

export function canTeleportCoords(role: Role): boolean {
  return hasMinRole(role, 'vip');
}

export function canClearWorld(role: Role): boolean {
  return hasMinRole(role, 'admin');
}

export function canBreakBedrockOrExit(role: Role): boolean {
  return hasMinRole(role, 'moderator');
}

export function canEditWorld(
  role: Role,
  actorId: string,
  world: { isLocked: boolean; ownerId: string }
): boolean {
  if (!world.isLocked) return true;
  if (world.ownerId === actorId) return true;
  return canBypassWorldLock(role);
}
