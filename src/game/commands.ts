import { findBlockByQuery } from '../assets/blocks/index';
import {
  canAssignRoles,
  canBanPlayers,
  canClearWorld,
  canGiveItems,
  canSetGems,
  canTeleportCoords,
  canViewSecurityPanel,
  isValidRole,
  ROLE_META,
} from './roles';
import { sanitizeWorldName } from './worldGen';
import type { Role, WorldTheme } from './types';

export interface CommandContext {
  actorName: string;
  actorId: string;
  role: Role;
  worldName: string;
  worldOwnerId: string;
  worldWidth: number;
  worldHeight: number;
  gems: number;
}

export type CommandEffect =
  | { type: 'none' }
  | { type: 'give'; blockId: number; blockName: string; amount: number }
  | { type: 'gems'; amount: number; mode: 'add' | 'set' }
  | { type: 'tp'; tileX: number; tileY: number }
  | { type: 'spawn' }
  | { type: 'world'; worldName: string }
  | { type: 'lock'; locked: boolean }
  | { type: 'theme'; theme: WorldTheme }
  | { type: 'setrole'; username: string; role: Role }
  | { type: 'ban'; username: string; banned: boolean }
  | { type: 'clear_world' }
  | { type: 'save_cloud' }
  | { type: 'toggle_minimap' }
  | { type: 'export_world' }
  | { type: 'convert_lock'; kind: 'wl_to_dl' | 'dl_to_bgl' }
  | { type: 'skin'; hex: string; label: string }
  | { type: 'kickall' }
  | { type: 'open_modal'; modal: 'inventory' | 'shop' | 'assets' | 'worlds' | 'security' };

export interface CommandResult {
  ok: boolean;
  lines: string[];
  effect: CommandEffect;
  auditAction?: string;
  auditDetail?: string;
}

export interface CommandHelpEntry {
  usage: string;
  minRole: Role;
  description: string;
}

export const COMMAND_LIST: readonly CommandHelpEntry[] = [
  { usage: '/help', minRole: 'player', description: 'Tampilkan daftar command sesuai role.' },
  { usage: '/world <NAMA>', minRole: 'player', description: 'Pindah world (START, FARM, TRADE, SKY, BUYWL, CAVE, dll).' },
  { usage: '/spawn', minRole: 'player', description: 'Kembali ke Main Door world saat ini.' },
  { usage: '/lock | /unlock', minRole: 'player', description: 'Kunci atau buka proteksi world milikmu.' },
  { usage: '/whois', minRole: 'player', description: 'Lihat info akun, role, gem, dan world aktif.' },
  { usage: '/save | /export', minRole: 'player', description: 'Simpan ke Firebase atau unduh backup RLE (.gvworld.json).' },
  { usage: '/inv | /shop | /assets', minRole: 'player', description: 'Buka Inventory Vault, Toko Gem, atau Folder Aset Blok.' },
  { usage: '/map', minRole: 'player', description: 'Tampilkan atau sembunyikan minimap world [N].' },
  { usage: '/dl | /bgl', minRole: 'player', description: 'Tukar 100 WL → 1 DL atau 100 DL → 1 BGL otomatis.' },
  { usage: '/skin <warna>', minRole: 'player', description: 'Ganti warna baju (cobalt, emerald, amber, crimson, violet, slate).' },
  { usage: '/tp <x> <y>', minRole: 'vip', description: 'Teleport ke koordinat tile tertentu.' },
  { usage: '/theme <tema>', minRole: 'vip', description: 'Ganti langit world: daylight, sunset, night, harvest, crystal.' },
  { usage: '/ban <user> | /unban <user>', minRole: 'moderator', description: 'Blokir atau buka blokir akun pemain.' },
  { usage: '/security', minRole: 'moderator', description: 'Buka panel keamanan, brute-force, IP ban & rate limit.' },
  { usage: '/give <blok> [jumlah]', minRole: 'admin', description: 'Tambahkan blok ke backpack (contoh: /give chandelier 10).' },
  { usage: '/gems <jumlah>', minRole: 'admin', description: 'Tambahkan gem ke saldo akunmu.' },
  { usage: '/setrole <user> <role>', minRole: 'admin', description: 'Ubah role akun (owner, admin, moderator, vip, player).' },
  { usage: '/clearworld', minRole: 'admin', description: 'Reset isi atas tanah world menjadi datar bersih.' },
  { usage: '/kickall', minRole: 'owner', description: 'Darurat: cabut semua sesi token aktif di server.' },
];

const VALID_THEMES = new Set<WorldTheme>(['daylight', 'sunset', 'night', 'harvest', 'crystal']);

export function parseAndExecuteCommand(rawInput: string, ctx: CommandContext): CommandResult {
  const trimmed = rawInput.trim();
  if (!trimmed.startsWith('/')) {
    return { ok: false, lines: ['Command harus diawali tanda "/".'], effect: { type: 'none' } };
  }

  const tokens = trimmed.slice(1).split(/\s+/).filter(Boolean);
  const cmd = (tokens[0] || '').toLowerCase();
  const args = tokens.slice(1);

  switch (cmd) {
    case 'help':
    case '?': {
      const myRank = ROLE_META[ctx.role].rank;
      const available = COMMAND_LIST.filter((c) => ROLE_META[c.minRole].rank <= myRank);
      return {
        ok: true,
        lines: [
          `Command tersedia untuk role ${ROLE_META[ctx.role].label}:`,
          ...available.map((c) => `${c.usage} — ${c.description}`),
        ],
        effect: { type: 'none' },
      };
    }

    case 'whois':
    case 'me': {
      return {
        ok: true,
        lines: [
          `Akun: ${ctx.actorName} · Role: ${ROLE_META[ctx.role].label} · Gems: ${ctx.gems.toLocaleString('id-ID')} · World: ${ctx.worldName}`,
        ],
        effect: { type: 'none' },
      };
    }

    case 'spawn':
    case 'respawn':
      return {
        ok: true,
        lines: ['Teleport ke Main Door.'],
        effect: { type: 'spawn' },
      };

    case 'world':
    case 'warp':
    case 'join': {
      const target = sanitizeWorldName(args[0] || '');
      if (!target) {
        return {
          ok: true,
          lines: ['Membuka daftar world... (atau ketik /world NAMA)'],
          effect: { type: 'open_modal', modal: 'worlds' },
        };
      }
      return {
        ok: true,
        lines: [`Berpindah ke world ${target}...`],
        effect: { type: 'world', worldName: target },
        auditAction: 'CMD_WORLD',
        auditDetail: `Pindah ke world ${target}`,
      };
    }

    case 'inv':
    case 'inventory':
    case 'bag':
      return { ok: true, lines: ['Membuka Inventory & Vault Storage.'], effect: { type: 'open_modal', modal: 'inventory' } };

    case 'assets':
    case 'blocks':
      return { ok: true, lines: ['Membuka Folder Aset Blok.'], effect: { type: 'open_modal', modal: 'assets' } };

    case 'security':
    case 'vault':
      if (!canViewSecurityPanel(ctx.role)) {
        return { ok: true, lines: ['Membuka panel Login & Keamanan Akun.'], effect: { type: 'open_modal', modal: 'security' } };
      }
      return { ok: true, lines: ['Membuka panel Keamanan, Brute Force & Rate Limit.'], effect: { type: 'open_modal', modal: 'security' } };

    case 'shop':
    case 'store':
      return { ok: true, lines: ['Membuka Toko Gem & Konversi Lock.'], effect: { type: 'open_modal', modal: 'shop' } };

    case 'map':
    case 'minimap':
      return { ok: true, lines: ['Mengubah tampilan minimap world.'], effect: { type: 'toggle_minimap' } };

    case 'export':
    case 'backup':
      return {
        ok: true,
        lines: [`Mengekspor backup RLE world ${ctx.worldName}...`],
        effect: { type: 'export_world' },
      };

    case 'dl':
      return {
        ok: true,
        lines: ['Menukar 100 World Lock → 1 Diamond Lock...'],
        effect: { type: 'convert_lock', kind: 'wl_to_dl' },
      };

    case 'bgl':
      return {
        ok: true,
        lines: ['Menukar 100 Diamond Lock → 1 Blue Gem Lock...'],
        effect: { type: 'convert_lock', kind: 'dl_to_bgl' },
      };

    case 'skin':
    case 'color': {
      const palette: Record<string, { hex: string; label: string }> = {
        cobalt: { hex: '#2563EB', label: 'Cobalt' },
        biru: { hex: '#2563EB', label: 'Cobalt' },
        emerald: { hex: '#059669', label: 'Emerald' },
        hijau: { hex: '#059669', label: 'Emerald' },
        amber: { hex: '#D97706', label: 'Amber' },
        emas: { hex: '#D97706', label: 'Amber' },
        crimson: { hex: '#DC2626', label: 'Crimson' },
        merah: { hex: '#DC2626', label: 'Crimson' },
        violet: { hex: '#7C3AED', label: 'Violet' },
        ungu: { hex: '#7C3AED', label: 'Violet' },
        slate: { hex: '#334155', label: 'Obsidian' },
        hitam: { hex: '#334155', label: 'Obsidian' },
      };
      const key = (args[0] || '').toLowerCase();
      const picked = palette[key];
      if (!picked) {
        return {
          ok: false,
          lines: ['Pilih warna: cobalt, emerald, amber, crimson, violet, slate.'],
          effect: { type: 'none' },
        };
      }
      return {
        ok: true,
        lines: [`Warna baju avatar diubah ke ${picked.label}.`],
        effect: { type: 'skin', hex: picked.hex, label: picked.label },
      };
    }

    case 'kickall':
    case 'revokeall': {
      if (ctx.role !== 'owner') {
        return {
          ok: false,
          lines: ['Akses ditolak: /kickall hanya dapat dijalankan oleh Owner.'],
          effect: { type: 'none' },
        };
      }
      return {
        ok: true,
        lines: ['Mencabut semua sesi token aktif di server...'],
        effect: { type: 'kickall' },
        auditAction: 'CMD_KICKALL',
        auditDetail: 'Owner mencabut seluruh sesi token aktif.',
      };
    }

    case 'save':
      return { ok: true, lines: ['Menyinkronkan world & inventory ke database...'], effect: { type: 'save_cloud' } };

    case 'lock':
    case 'unlock': {
      const isOwnerOfWorld = ctx.worldOwnerId === ctx.actorId || canGiveItems(ctx.role);
      if (!isOwnerOfWorld) {
        return {
          ok: false,
          lines: ['Hanya pemilik world atau Admin/Owner yang bisa mengubah status World Lock.'],
          effect: { type: 'none' },
        };
      }
      const locked = cmd === 'lock';
      return {
        ok: true,
        lines: [locked ? `World ${ctx.worldName} sekarang DIKUNCI.` : `World ${ctx.worldName} sekarang DIBUKA untuk umum.`],
        effect: { type: 'lock', locked },
        auditAction: locked ? 'CMD_LOCK' : 'CMD_UNLOCK',
        auditDetail: `${locked ? 'Mengunci' : 'Membuka'} world ${ctx.worldName}`,
      };
    }

    case 'theme': {
      const isAllowed = canTeleportCoords(ctx.role) || ctx.worldOwnerId === ctx.actorId;
      if (!isAllowed) {
        return { ok: false, lines: ['Butuh role VIP atau menjadi pemilik world untuk mengganti tema.'], effect: { type: 'none' } };
      }
      const nextTheme = (args[0] || '').toLowerCase() as WorldTheme;
      if (!VALID_THEMES.has(nextTheme)) {
        return {
          ok: false,
          lines: ['Tema tidak valid. Pilih: daylight, sunset, night, harvest, crystal.'],
          effect: { type: 'none' },
        };
      }
      return {
        ok: true,
        lines: [`Tema world ${ctx.worldName} diubah ke ${nextTheme}.`],
        effect: { type: 'theme', theme: nextTheme },
        auditAction: 'CMD_THEME',
        auditDetail: `Mengubah tema ${ctx.worldName} menjadi ${nextTheme}`,
      };
    }

    case 'tp':
    case 'teleport': {
      if (!canTeleportCoords(ctx.role)) {
        return { ok: false, lines: ['Command /tp membutuhkan minimal role VIP.'], effect: { type: 'none' } };
      }
      const tx = Number(args[0]);
      const ty = Number(args[1]);
      if (!Number.isInteger(tx) || !Number.isInteger(ty)) {
        return { ok: false, lines: ['Format: /tp <x> <y> (contoh: /tp 32 14)'], effect: { type: 'none' } };
      }
      const safeX = Math.max(1, Math.min(ctx.worldWidth - 2, tx));
      const safeY = Math.max(1, Math.min(ctx.worldHeight - 3, ty));
      return {
        ok: true,
        lines: [`Teleport ke (${safeX}, ${safeY}).`],
        effect: { type: 'tp', tileX: safeX, tileY: safeY },
      };
    }

    case 'give':
    case 'item': {
      if (!canGiveItems(ctx.role)) {
        return {
          ok: false,
          lines: ['Akses ditolak: /give hanya untuk role Admin atau Owner. Klaim akun Owner di menu Security [K].'],
          effect: { type: 'none' },
        };
      }
      if (args.length === 0) {
        return { ok: false, lines: ['Format: /give <kode_atau_id_blok> [jumlah]'], effect: { type: 'none' } };
      }
      const lastArgNum = args.length >= 2 ? Number(args[args.length - 1]) : Number.NaN;
      const hasQty = Number.isInteger(lastArgNum) && lastArgNum > 0;
      const query = hasQty ? args.slice(0, -1).join(' ') : args.join(' ');
      const amount = hasQty ? Math.min(200, Math.max(1, lastArgNum)) : 10;

      const block = findBlockByQuery(query);
      if (!block) {
        return { ok: false, lines: [`Blok "${query}" tidak ditemukan. Cek kode di Folder Aset [B].`], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`Memberikan ${amount}x ${block.name} (#${block.id}) ke backpack.`],
        effect: { type: 'give', blockId: block.id, blockName: block.name, amount },
        auditAction: 'CMD_GIVE',
        auditDetail: `Memberi ${amount}x ${block.code} (#${block.id})`,
      };
    }

    case 'gems':
    case 'gem': {
      if (!canSetGems(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /gems hanya untuk Admin atau Owner.'], effect: { type: 'none' } };
      }
      const amt = Number(args[0]);
      if (!Number.isInteger(amt) || amt <= 0 || amt > 1_000_000) {
        return { ok: false, lines: ['Format: /gems <1..1000000>'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`Menambahkan +${amt.toLocaleString('id-ID')} Gems.`],
        effect: { type: 'gems', amount: amt, mode: 'add' },
        auditAction: 'CMD_GEMS',
        auditDetail: `Menambahkan +${amt} gems`,
      };
    }

    case 'setrole':
    case 'role': {
      if (!canAssignRoles(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /setrole hanya untuk Admin atau Owner.'], effect: { type: 'none' } };
      }
      const targetUser = (args[0] || '').trim().toLowerCase();
      const targetRole = (args[1] || '').trim().toLowerCase();
      if (!targetUser || !isValidRole(targetRole)) {
        return {
          ok: false,
          lines: ['Format: /setrole <username> <owner|admin|moderator|vip|player>'],
          effect: { type: 'none' },
        };
      }
      if (targetRole === 'owner' && ctx.role !== 'owner') {
        return { ok: false, lines: ['Hanya Owner yang dapat menetapkan role Owner.'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`Mengirim perubahan role ${targetUser} -> ${targetRole.toUpperCase()}...`],
        effect: { type: 'setrole', username: targetUser, role: targetRole },
        auditAction: 'CMD_SETROLE',
        auditDetail: `Mengubah role ${targetUser} -> ${targetRole}`,
      };
    }

    case 'ban':
    case 'unban': {
      if (!canBanPlayers(ctx.role)) {
        return { ok: false, lines: [`Akses ditolak: /${cmd} hanya untuk Moderator, Admin, atau Owner.`], effect: { type: 'none' } };
      }
      const targetUser = (args[0] || '').trim().toLowerCase();
      if (!targetUser) {
        return { ok: false, lines: [`Format: /${cmd} <username>`], effect: { type: 'none' } };
      }
      const banned = cmd === 'ban';
      return {
        ok: true,
        lines: [`Memproses ${banned ? 'ban' : 'unban'} untuk ${targetUser}...`],
        effect: { type: 'ban', username: targetUser, banned },
        auditAction: banned ? 'CMD_BAN' : 'CMD_UNBAN',
        auditDetail: `${banned ? 'Ban' : 'Unban'} akun ${targetUser}`,
      };
    }

    case 'clearworld':
    case 'clear': {
      if (!canClearWorld(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /clearworld hanya untuk Admin atau Owner.'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`Membersihkan permukaan world ${ctx.worldName}...`],
        effect: { type: 'clear_world' },
        auditAction: 'CMD_CLEARWORLD',
        auditDetail: `Reset permukaan world ${ctx.worldName}`,
      };
    }

    default:
      return {
        ok: false,
        lines: [`Command "/${cmd}" tidak dikenal. Ketik /help untuk daftar command.`],
        effect: { type: 'none' },
      };
  }
}
