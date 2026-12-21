import { ALL_BLOCKS, ALL_ITEMS, ALL_SEEDS, findBlockByQuery, getBlock, SPLICE_RECIPES } from '../assets/blocks/index';
import {
  canAssignRoles,
  canBanPlayers,
  canClearWorld,
  canGiveItems,
  canModerate,
  canSetGems,
  canTeleportCoords,
  canViewSecurityPanel,
  isValidRole,
  ROLE_META,
} from './roles';
import { sanitizeWorldName } from './worldGen';
import type { EmoteId, Role, SupporterTier, WorldTheme } from './types';

export interface EmoteDefinition {
  id: EmoteId;
  cmd: string;
  aliases: readonly string[];
  label: string;
  symbol: string;
  color: string;
  particleColor: string;
  durationSec: number;
  actionText: string;
}

export const EMOTE_CATALOG: readonly EmoteDefinition[] = [
  { id: 'smile', cmd: 'smile', aliases: ['happy', 'grin'], label: 'Senyum', symbol: ':D', color: '#FEF08A', particleColor: '#FDE047', durationSec: 3.6, actionText: 'tersenyum lebar!' },
  { id: 'laugh', cmd: 'laugh', aliases: ['lol', 'haha', 'rofl'], label: 'Tertawa', symbol: 'XD', color: '#FDE047', particleColor: '#FACC15', durationSec: 3.8, actionText: 'tertawa terbahak-bahak!' },
  { id: 'dance', cmd: 'dance', aliases: ['party', 'boogie'], label: 'Joget', symbol: '♪♫', color: '#6EE7B7', particleColor: '#34D399', durationSec: 5.5, actionText: 'mulai berjoget heboh!' },
  { id: 'wave', cmd: 'wave', aliases: ['hi', 'halo', 'hello'], label: 'Sapa', symbol: 'o/', color: '#BAE6FD', particleColor: '#38BDF8', durationSec: 3.5, actionText: 'melambaikan tangan.' },
  { id: 'love', cmd: 'love', aliases: ['heart', 'luv'], label: 'Cinta', symbol: '♥', color: '#FDA4AF', particleColor: '#F43F5E', durationSec: 4.2, actionText: 'memancarkan aura cinta!' },
  { id: 'cry', cmd: 'cry', aliases: ['sad', 'sob'], label: 'Menangis', symbol: 'T_T', color: '#93C5FD', particleColor: '#3B82F6', durationSec: 4.2, actionText: 'menangis deras...' },
  { id: 'mad', cmd: 'mad', aliases: ['angry', 'grr'], label: 'Marah', symbol: '>:(', color: '#FCA5A5', particleColor: '#EF4444', durationSec: 3.8, actionText: 'terlihat sangat marah!' },
  { id: 'furious', cmd: 'furious', aliases: ['rage', 'fire'], label: 'Murka', symbol: '╬ಠ益ಠ', color: '#FB923C', particleColor: '#F97316', durationSec: 4.4, actionText: 'meledak penuh amarah!' },
  { id: 'sleep', cmd: 'sleep', aliases: ['zzz', 'nap'], label: 'Tidur', symbol: 'Zzz', color: '#C4B5FD', particleColor: '#A78BFA', durationSec: 5.5, actionText: 'tertidur pulas...' },
  { id: 'yes', cmd: 'yes', aliases: ['nod', 'ok'], label: 'Setuju', symbol: '✓', color: '#86EFAC', particleColor: '#22C55E', durationSec: 3.0, actionText: 'mengangguk setuju.' },
  { id: 'no', cmd: 'no', aliases: ['nope', 'shake'], label: 'Tolak', symbol: '✕', color: '#FCA5A5', particleColor: '#EF4444', durationSec: 3.0, actionText: 'menggeleng menolak.' },
  { id: 'wink', cmd: 'wink', aliases: ['blink'], label: 'Kedip', symbol: ';)', color: '#FDE68A', particleColor: '#FBBF24', durationSec: 3.2, actionText: 'mengedipkan mata.' },
  { id: 'troll', cmd: 'troll', aliases: ['smug', 'hehe'], label: 'Iseng', symbol: '¬‿¬', color: '#A5F3FC', particleColor: '#06B6D4', durationSec: 3.8, actionText: 'tersenyum iseng!' },
  { id: 'fp', cmd: 'fp', aliases: ['facepalm', 'bruh'], label: 'Tepok Jidat', symbol: '(-_-)', color: '#CBD5E1', particleColor: '#94A3B8', durationSec: 3.5, actionText: 'menepuk jidat.' },
  { id: 'shrug', cmd: 'shrug', aliases: ['idk', 'meh'], label: 'Pasrah', symbol: '¯\\_(ツ)_/¯', color: '#E2E8F0', particleColor: '#CBD5E1', durationSec: 3.8, actionText: 'mengangkat bahu.' },
  { id: 'cheer', cmd: 'cheer', aliases: ['gg', 'hore', 'yay'], label: 'Sorak', symbol: '\\o/ GG', color: '#FDE047', particleColor: '#F59E0B', durationSec: 4.2, actionText: 'bersorak penuh semangat!' },
  { id: 'cool', cmd: 'cool', aliases: ['swag', 'sunglasses'], label: 'Keren', symbol: 'B-)', color: '#7CE2F7', particleColor: '#0EA5E9', durationSec: 4.5, actionText: 'memakai kacamata keren.' },
  { id: 'omg', cmd: 'omg', aliases: ['wow', 'shock'], label: 'Kaget', symbol: 'O_O!', color: '#FDBA74', particleColor: '#FB923C', durationSec: 3.5, actionText: 'terkejut luar biasa!' },
  { id: 'kiss', cmd: 'kiss', aliases: ['muah'], label: 'Cium', symbol: ':* ♥', color: '#F9A8D4', particleColor: '#EC4899', durationSec: 3.6, actionText: 'mengirim kecupan.' },
  { id: 'dab', cmd: 'dab', aliases: ['flex'], label: 'Dab', symbol: '<o/', color: '#67E8F9', particleColor: '#22D3EE', durationSec: 3.8, actionText: 'melakukan pose dab!' },
  { id: 'afk', cmd: 'afk', aliases: ['brb'], label: 'AFK', symbol: 'AFK', color: '#E2E8F0', particleColor: '#94A3B8', durationSec: 12.0, actionText: 'sedang AFK sebentar.' },
];

const EMOTE_LOOKUP = new Map<string, EmoteDefinition>();
for (const em of EMOTE_CATALOG) {
  EMOTE_LOOKUP.set(em.cmd, em);
  for (const al of em.aliases) {
    EMOTE_LOOKUP.set(al, em);
  }
}

export function getEmoteById(id: EmoteId): EmoteDefinition | undefined {
  return EMOTE_CATALOG.find((e) => e.id === id);
}

export function findEmoteCommand(cmd: string): EmoteDefinition | undefined {
  return EMOTE_LOOKUP.get(cmd.toLowerCase());
}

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
  | { type: 'give_bundle'; items: Array<{ blockId: number; amount: number }> }
  | { type: 'drop_item'; blockId: number; amount: number }
  | { type: 'trash_item'; blockId: number; amount: number }
  | { type: 'gems'; amount: number; mode: 'add' | 'set' }
  | { type: 'tp'; tileX: number; tileY: number }
  | { type: 'spawn' }
  | { type: 'setspawn' }
  | { type: 'world'; worldName: string }
  | { type: 'lock'; locked: boolean }
  | { type: 'unlockall' }
  | { type: 'theme'; theme: WorldTheme }
  | { type: 'setrole'; username: string; role: Role }
  | { type: 'ban'; username: string; banned: boolean }
  | { type: 'ipban'; ip: string; banned: boolean }
  | { type: 'clear_world' }
  | { type: 'clear_drops' }
  | { type: 'clear_chat' }
  | { type: 'grow_all' }
  | { type: 'fill_bg'; blockId: number; blockName: string }
  | { type: 'save_cloud' }
  | { type: 'toggle_minimap' }
  | { type: 'export_world' }
  | { type: 'convert_lock'; kind: 'wl_to_dl' | 'dl_to_bgl' }
  | { type: 'skin'; hex: string; label: string }
  | { type: 'nick'; displayName: string }
  | { type: 'emote'; emote: EmoteId; speech?: string }
  | { type: 'broadcast'; scope: 'sb' | 'mod' | 'server'; text: string }
  | { type: 'toggle_mod_flag'; flag: 'fly' | 'ghost' | 'invis' }
  | { type: 'set_speed'; multiplier: number }
  | { type: 'mod_action'; action: 'warn' | 'mute' | 'unmute' | 'freeze' | 'unfreeze' | 'curse' | 'uncurse' | 'kick' | 'pull' | 'summon'; target: string; reason?: string; minutes?: number }
  | { type: 'nuke_world' }
  | { type: 'inspect_world' }
  | { type: 'heal' }
  | { type: 'kill_self' }
  | { type: 'equip_rod' }
  | { type: 'give_gear'; targetId: string | 'all' }
  | { type: 'set_supporter'; tier: SupporterTier }
  | { type: 'kickall' }
  | { type: 'open_modal'; modal: 'inventory' | 'shop' | 'avatar' | 'assets' | 'worlds' | 'security' };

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
  category: 'player' | 'emote' | 'vip' | 'mod' | 'admin' | 'owner';
  description: string;
}

export const COMMAND_LIST: readonly CommandHelpEntry[] = [
  // Player
  { usage: '/help [mod|emote|admin]', minRole: 'player', category: 'player', description: 'Tampilkan daftar command sesuai role atau kategori.' },
  { usage: '/fish', minRole: 'player', category: 'player', description: 'Aktifkan pancingan [R] untuk memancing di blok Air (#36).' },
  { usage: '/kill | /die', minRole: 'player', category: 'player', description: 'Respawn dramatis di Main Door (reset HP).' },
  { usage: '/emotes', minRole: 'player', category: 'emote', description: 'Lihat semua 21 command emote animasi Growtopia.' },
  { usage: '/smile | /laugh | /dance | /wave', minRole: 'player', category: 'emote', description: 'Emote senang, tertawa, joget, atau sapa.' },
  { usage: '/love | /cry | /mad | /furious', minRole: 'player', category: 'emote', description: 'Emote hati, menangis, marah, atau murka.' },
  { usage: '/cool | /cheer | /sleep | /dab | /afk', minRole: 'player', category: 'emote', description: 'Emote kacamata keren, GG, tidur, dab, atau AFK.' },
  { usage: '/yes | /no | /wink | /troll | /fp | /shrug | /omg | /kiss', minRole: 'player', category: 'emote', description: 'Ekspresi wajah & gestur cepat ala Growtopia.' },
  { usage: '/world <NAMA>', minRole: 'player', category: 'player', description: 'Pindah world (START, FARM, TRADE, SKY, BUYWL, CAVE, dll).' },
  { usage: '/spawn', minRole: 'player', category: 'player', description: 'Kembali ke Main Door world saat ini.' },
  { usage: '/find <nama/id>', minRole: 'player', category: 'player', description: `Cari blok, seed blok (ganjil +1), atau seed gear dari ${ALL_ITEMS.length.toLocaleString('id-ID')} item (${ALL_BLOCKS.length.toLocaleString('id-ID')} blok + ${ALL_SEEDS.length.toLocaleString('id-ID')} seed).` },
  { usage: '/recipe <item>', minRole: 'player', category: 'player', description: 'Lihat resep splice untuk membuat blok tertentu.' },
  { usage: '/drop <item> [jumlah]', minRole: 'player', category: 'player', description: 'Jatuhkan item melayang di depan avatar.' },
  { usage: '/trash <item> [jumlah]', minRole: 'player', category: 'player', description: 'Buang item dari backpack secara permanen.' },
  { usage: '/roll [max] | /flip', minRole: 'player', category: 'player', description: 'Lempar dadu (1–6 / 1–max) atau lempar koin.' },
  { usage: '/sb <pesan>', minRole: 'player', category: 'player', description: 'Kirim Super Broadcast pengumuman ke chat world.' },
  { usage: '/msg <user> <pesan>', minRole: 'player', category: 'player', description: 'Kirim pesan bisikan pribadi ke pemain.' },
  { usage: '/me <aksi>', minRole: 'player', category: 'player', description: 'Kirim teks aksi roleplay di atas kepala.' },
  { usage: '/lock | /unlock', minRole: 'player', category: 'player', description: 'Kunci atau buka proteksi world milikmu.' },
  { usage: '/whois | /stats | /mods | /ping', minRole: 'player', category: 'player', description: 'Info akun, statistik world, daftar role, & latensi.' },
  { usage: '/clearchat', minRole: 'player', category: 'player', description: 'Bersihkan riwayat layar chat lokal.' },
  { usage: '/save | /export', minRole: 'player', category: 'player', description: 'Simpan ke Firebase atau unduh backup RLE (.gvworld.json).' },
  { usage: '/inv | /shop | /assets | /map', minRole: 'player', category: 'player', description: 'Buka Inventory Vault, Toko Gem, Folder Aset, atau Minimap.' },
  { usage: '/dl | /bgl', minRole: 'player', category: 'player', description: 'Tukar 100 WL → 1 DL atau 100 DL → 1 BGL otomatis.' },
  { usage: '/skin <warna>', minRole: 'player', category: 'player', description: 'Ganti warna baju (cobalt, emerald, amber, crimson, violet, slate, cyan, pink).' },
  // VIP
  { usage: '/tp <x> <y>', minRole: 'vip', category: 'vip', description: 'Teleport ke koordinat tile tertentu.' },
  { usage: '/theme <tema> | /weather <tema>', minRole: 'vip', category: 'vip', description: 'Ganti langit world: daylight, sunset, night, harvest, crystal.' },
  { usage: '/nick <nama>', minRole: 'vip', category: 'vip', description: 'Ubah nama tampilan (display name) di atas kepala.' },
  // Moderator
  { usage: '/fly', minRole: 'moderator', category: 'mod', description: 'Toggle mode terbang (Mod Jetpack) bebas gravitasi.' },
  { usage: '/ghost', minRole: 'moderator', category: 'mod', description: 'Toggle noclip tembus blok solid seperti Moderator.' },
  { usage: '/invis | /vanish', minRole: 'moderator', category: 'mod', description: 'Toggle mode transparan / stealth inspeksi world.' },
  { usage: '/warn <user> [alasan]', minRole: 'moderator', category: 'mod', description: 'Berikan peringatan resmi moderator ke pemain.' },
  { usage: '/mute <user> [menit] | /unmute <user>', minRole: 'moderator', category: 'mod', description: 'Pasang/lepas Duct Tape bisu ke pemain (/ducttape).' },
  { usage: '/freeze <user> | /unfreeze <user>', minRole: 'moderator', category: 'mod', description: 'Bekukan atau cairkan gerakan pemain.' },
  { usage: '/curse <user> | /uncurse <user>', minRole: 'moderator', category: 'mod', description: 'Berikan/hapus status kutukan (Hell aura) pemain.' },
  { usage: '/kick <user> [alasan]', minRole: 'moderator', category: 'mod', description: 'Keluarkan pemain dari world ke Main Door.' },
  { usage: '/pull <user> | /summon <user>', minRole: 'moderator', category: 'mod', description: 'Tarik pemain mendekat ke posisi moderator.' },
  { usage: '/ban <user> | /unban <user>', minRole: 'moderator', category: 'mod', description: 'Blokir atau buka blokir akun pemain di server.' },
  { usage: '/ipban <ip> | /ipunban <ip>', minRole: 'moderator', category: 'mod', description: 'Blokir atau lepas blokir alamat IP di server.' },
  { usage: '/bc <pesan> | /modmsg <pesan>', minRole: 'moderator', category: 'mod', description: 'Kirim pengumuman banner biru resmi Moderator.' },
  { usage: '/nuke', minRole: 'moderator', category: 'mod', description: 'Kunci darurat world & pulangkan ke Main Door.' },
  { usage: '/inspect', minRole: 'moderator', category: 'mod', description: 'Pindai jumlah blok, pohon, pintu, lock & drop (Growscan).' },
  { usage: '/security', minRole: 'moderator', category: 'mod', description: 'Buka panel keamanan, brute-force, IP ban & rate limit.' },
  // Admin
  { usage: '/give <blok/seed> [jumlah]', minRole: 'admin', category: 'admin', description: 'Beri blok/seed ke tas (contoh: /give magplant 2, /give 1076 20).' },
  { usage: '/givekit [jumlah]', minRole: 'admin', category: 'admin', description: 'Berikan paket item pro V2.02 (Magplant, Dice, Roulette, Lock).' },
  { usage: '/gems <jumlah> | /setgems <jumlah>', minRole: 'admin', category: 'admin', description: 'Tambah atau atur langsung saldo gem akunmu.' },
  { usage: '/speed <0.5..3 | normal>', minRole: 'admin', category: 'admin', description: 'Ubah kecepatan jalan karakter (contoh: /speed 2).' },
  { usage: '/growall', minRole: 'admin', category: 'admin', description: 'Matangkan seketika SEMUA pohon yang ditanam di world!' },
  { usage: '/cleardrops', minRole: 'admin', category: 'admin', description: 'Bersihkan semua floating drop di world saat ini.' },
  { usage: '/fillbg <wallpaper>', minRole: 'admin', category: 'admin', description: 'Isi seluruh dinding belakang area atas dengan wallpaper.' },
  { usage: '/setspawn', minRole: 'admin', category: 'admin', description: 'Pindahkan titik respawn ke posisi kakimu sekarang.' },
  { usage: '/heal', minRole: 'admin', category: 'admin', description: 'Hapus freeze, mute, curse, dan reset efek luka.' },
  { usage: '/setrole <user> <role>', minRole: 'admin', category: 'admin', description: 'Ubah role akun (owner, admin, moderator, vip, player).' },
  { usage: '/setsupporter <none|supporter|super>', minRole: 'admin', category: 'admin', description: 'Atur tier Supporter / Super Supporter (Trash Gems & Big Nickname).' },
  { usage: '/clearworld', minRole: 'admin', category: 'admin', description: 'Reset isi atas tanah world menjadi datar bersih.' },
  // Owner
  { usage: '/servermsg <pesan>', minRole: 'owner', category: 'owner', description: 'Kirim pengumuman emas global dari Owner server.' },
  { usage: '/unlockall', minRole: 'owner', category: 'owner', description: 'Hapus semua area lock & buka kunci world saat ini.' },
  { usage: '/kickall', minRole: 'owner', category: 'owner', description: 'Darurat: cabut semua sesi token aktif di server.' },
];

const VALID_THEMES = new Set<WorldTheme>(['daylight', 'sunset', 'night', 'harvest', 'crystal']);

function parseItemAndQty(args: string[], defaultQty: number): { query: string; amount: number } {
  const lastArgNum = args.length >= 2 ? Number(args[args.length - 1]) : Number.NaN;
  const hasQty = Number.isInteger(lastArgNum) && lastArgNum > 0;
  const query = hasQty ? args.slice(0, -1).join(' ') : args.join(' ');
  const amount = hasQty ? Math.min(200, Math.max(1, lastArgNum)) : defaultQty;
  return { query, amount };
}

export function parseAndExecuteCommand(rawInput: string, ctx: CommandContext): CommandResult {
  const trimmed = rawInput.trim();
  if (!trimmed.startsWith('/')) {
    return { ok: false, lines: ['Command harus diawali tanda "/".'], effect: { type: 'none' } };
  }

  const tokens = trimmed.slice(1).split(/\s+/).filter(Boolean);
  const cmd = (tokens[0] || '').toLowerCase();
  const args = tokens.slice(1);
  const restText = args.join(' ').trim();

  // Check 21 Growtopia Emote commands first (plus aliases!)
  const emoteMatch = findEmoteCommand(cmd);
  if (emoteMatch) {
    return {
      ok: true,
      lines: [`* ${ctx.actorName} ${emoteMatch.actionText} (${emoteMatch.symbol})`],
      effect: { type: 'emote', emote: emoteMatch.id, speech: restText || undefined },
    };
  }

  switch (cmd) {
    case 'help':
    case '?': {
      const myRank = ROLE_META[ctx.role].rank;
      const filterCat = (args[0] || '').toLowerCase();
      let available = COMMAND_LIST.filter((c) => ROLE_META[c.minRole].rank <= myRank);
      if (filterCat === 'emote' || filterCat === 'emotes') {
        available = available.filter((c) => c.category === 'emote');
      } else if (filterCat === 'mod' || filterCat === 'moderator') {
        available = available.filter((c) => c.category === 'mod');
      } else if (filterCat === 'admin' || filterCat === 'owner') {
        available = available.filter((c) => c.category === 'admin' || c.category === 'owner');
      } else if (filterCat === 'vip') {
        available = available.filter((c) => c.category === 'vip');
      }
      if (available.length === 0) {
        return {
          ok: false,
          lines: [`Tidak ada command kategori "${filterCat}" untuk role ${ROLE_META[ctx.role].label}.`],
          effect: { type: 'none' },
        };
      }
      return {
        ok: true,
        lines: [
          `Command tersedia untuk role ${ROLE_META[ctx.role].label} (${available.length}):`,
          ...available.map((c) => `${c.usage} — ${c.description}`),
        ],
        effect: { type: 'none' },
      };
    }

    case 'emotes':
    case 'emote': {
      const list = EMOTE_CATALOG.map((e) => `/${e.cmd}`).join(' · ');
      return {
        ok: true,
        lines: [`Daftar ${EMOTE_CATALOG.length} Emote Growtopia:`, list],
        effect: { type: 'none' },
      };
    }

    case 'whois': {
      return {
        ok: true,
        lines: [
          `Akun: ${ctx.actorName} · Role: ${ROLE_META[ctx.role].label} · Gems: ${ctx.gems.toLocaleString('id-ID')} · World: ${ctx.worldName}`,
        ],
        effect: { type: 'none' },
      };
    }

    case 'me': {
      if (!restText) {
        return {
          ok: true,
          lines: [
            `Akun: ${ctx.actorName} · Role: ${ROLE_META[ctx.role].label} · Gems: ${ctx.gems.toLocaleString('id-ID')} · World: ${ctx.worldName}`,
          ],
          effect: { type: 'none' },
        };
      }
      return {
        ok: true,
        lines: [`* ${ctx.actorName} ${restText}`],
        effect: { type: 'emote', emote: 'smile', speech: `* ${restText}` },
      };
    }

    case 'stats':
    case 'coords':
    case 'info': {
      return {
        ok: true,
        lines: [
          `World ${ctx.worldName} (${ctx.worldWidth}×${ctx.worldHeight}) · Katalog: ${ALL_BLOCKS.length} blok + ${ALL_SEEDS.length} seed = ${ALL_ITEMS.length} item · Gems: ${ctx.gems.toLocaleString('id-ID')}.`,
        ],
        effect: { type: 'none' },
      };
    }

    case 'mods':
    case 'staff': {
      return {
        ok: true,
        lines: [
          `Hierarki Staff: Owner (OWN) > Admin (ADM) > Moderator (MOD) > VIP > Player. Role kamu: ${ROLE_META[ctx.role].label}.`,
        ],
        effect: { type: 'none' },
      };
    }

    case 'ping': {
      return {
        ok: true,
        lines: [`Pong! Mesin fisika 60Hz aktif · World ${ctx.worldName} tersinkron.`],
        effect: { type: 'none' },
      };
    }

    case 'rules': {
      return {
        ok: true,
        lines: [
          'Aturan GrowVault: (1) Jangan scam/grief world terbuka, (2) Hormati sesama pemain, (3) Jangan spam chat/API (Rate Limit aktif), (4) Amankan akun dengan password kuat.',
        ],
        effect: { type: 'none' },
      };
    }

    case 'clearchat':
    case 'cc': {
      return {
        ok: true,
        lines: ['Riwayat chat dibersihkan.'],
        effect: { type: 'clear_chat' },
      };
    }

    case 'roll':
    case 'dice': {
      const maxArg = Number(args[0]);
      const max = Number.isInteger(maxArg) && maxArg >= 2 && maxArg <= 1000 ? maxArg : 6;
      const rolled = Math.floor(Math.random() * max) + 1;
      return {
        ok: true,
        lines: [`[DICE] ${ctx.actorName} melempar dadu (1-${max}) -> hasil: ${rolled}!`],
        effect: { type: 'emote', emote: 'cheer', speech: `DICE ${rolled}/${max}` },
      };
    }

    case 'flip':
    case 'coin': {
      const side = Math.random() < 0.5 ? 'ANGKA (Heads)' : 'GAMBAR (Tails)';
      return {
        ok: true,
        lines: [`[COIN] ${ctx.actorName} melempar koin -> ${side}!`],
        effect: { type: 'emote', emote: 'smile', speech: `COIN: ${side.split(' ')[0]}` },
      };
    }

    case 'find':
    case 'search':
    case 'itemid': {
      if (!restText) {
        return {
          ok: false,
          lines: [`Format: /find <nama/kode/id> (total ${ALL_ITEMS.length} blok & seed).`],
          effect: { type: 'none' },
        };
      }
      const rawQ = restText.toLowerCase().trim();
      const aliasMap: Record<string, string> = {
        bgl: 'blue_gem_lock',
        dl: 'diamond_lock',
        wl: 'world_lock',
        mag: 'magplant_5000',
        magplant: 'magplant_5000',
      };
      const q = aliasMap[rawQ] ?? rawQ;
      const matches = ALL_ITEMS.filter(
        (b) =>
          String(b.id) === q ||
          b.code.toLowerCase().includes(q) ||
          b.name.toLowerCase().includes(q)
      ).slice(0, 6);
      if (matches.length === 0) {
        return {
          ok: false,
          lines: [`Tidak ditemukan item cocok dengan "${restText}".`],
          effect: { type: 'none' },
        };
      }
      return {
        ok: true,
        lines: [
          `Hasil pencarian "${restText}" (${matches.length} ditampilkan):`,
          ...matches.map(
            (b) =>
              `#${b.id} ${b.name} (${b.code}) · R${b.rarity} · ${b.isSeed ? 'Seed' : b.isLock ? 'Lock (0 Gem)' : b.folder}`
          ),
        ],
        effect: { type: 'none' },
      };
    }

    case 'recipe':
    case 'splice': {
      if (!restText) {
        return {
          ok: false,
          lines: ['Format: /recipe <nama_blok> (contoh: /recipe magplant atau /recipe grass).'],
          effect: { type: 'none' },
        };
      }
      const q = restText.toLowerCase();
      const found = SPLICE_RECIPES.filter((r) => {
        const out = getBlock(r.outputId);
        return (
          r.label.toLowerCase().includes(q) ||
          (out?.code.toLowerCase().includes(q) ?? false) ||
          String(r.outputId) === q
        );
      }).slice(0, 4);
      if (found.length === 0) {
        return {
          ok: false,
          lines: [`Belum ada resep splice tercatat untuk "${restText}".`],
          effect: { type: 'none' },
        };
      }
      return {
        ok: true,
        lines: found.map((r) => {
          const a = getBlock(r.inputA)?.name ?? `#${r.inputA}`;
          const b = getBlock(r.inputB)?.name ?? `#${r.inputB}`;
          return `Resep ${r.label}: ${r.countA}x ${a} + ${r.countB}x ${b} → ${r.outputCount}x ${r.label}`;
        }),
        effect: { type: 'none' },
      };
    }

    case 'drop': {
      if (args.length === 0) {
        return { ok: false, lines: ['Format: /drop <blok/seed> [jumlah]'], effect: { type: 'none' } };
      }
      const { query, amount } = parseItemAndQty(args, 1);
      const block = findBlockByQuery(query);
      if (!block) {
        return { ok: false, lines: [`Item "${query}" tidak ditemukan.`], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`Menjatuhkan ${amount}x ${block.name}...`],
        effect: { type: 'drop_item', blockId: block.id, amount },
      };
    }

    case 'trash': {
      if (args.length === 0) {
        return { ok: false, lines: ['Format: /trash <blok/seed> [jumlah]'], effect: { type: 'none' } };
      }
      const { query, amount } = parseItemAndQty(args, 1);
      const block = findBlockByQuery(query);
      if (!block) {
        return { ok: false, lines: [`Item "${query}" tidak ditemukan.`], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`Membuang ${amount}x ${block.name}...`],
        effect: { type: 'trash_item', blockId: block.id, amount },
      };
    }

    case 'msg':
    case 'w':
    case 'whisper': {
      const target = args[0];
      const body = args.slice(1).join(' ').trim();
      if (!target || !body) {
        return { ok: false, lines: ['Format: /msg <username> <pesan>'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`[Bisik → ${target}] ${ctx.actorName}: ${body}`],
        effect: { type: 'none' },
      };
    }

    case 'sb': {
      if (!restText) {
        return { ok: false, lines: ['Format: /sb <pesan pengumuman>'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`** Super-Broadcast dari ${ctx.actorName} (di ${ctx.worldName}): ${restText} **`],
        effect: { type: 'broadcast', scope: 'sb', text: restText },
      };
    }

    case 'spawn':
    case 'respawn':
      return {
        ok: true,
        lines: ['Teleport ke Main Door.'],
        effect: { type: 'spawn' },
      };

    case 'kill':
    case 'die':
      return {
        ok: true,
        lines: ['[RESPAWN] Kamu memilih respawn paksa di Main Door...'],
        effect: { type: 'kill_self' },
      };

    case 'fish':
    case 'mancing':
    case 'rod':
      return {
        ok: true,
        lines: ['[ROD] Pancingan [R] diaktifkan! Arahkan & klik blok Air (#36), lalu tarik saat muncul "! TARIK !".'],
        effect: { type: 'equip_rod' },
      };

    case 'gear':
    case 'wardrobe':
    case 'eq':
      return {
        ok: true,
        lines: ['[GEAR] Membuka Wardrobe & Gear (Rod, Senjata, Baju, Sepatu, Topi, Rambut, Wing, Ances).'],
        effect: { type: 'open_modal', modal: 'avatar' },
      };

    case 'givegear': {
      if (!canGiveItems(ctx.role)) {
        return {
          ok: false,
          lines: ['Hanya Admin / Owner yang bisa menggunakan /givegear.'],
          effect: { type: 'none' },
        };
      }
      const targetId = (args[0] || 'all').trim().toLowerCase();
      return {
        ok: true,
        lines: [
          targetId === 'all'
            ? '[DEV] Membuka SEMUA item Gear & Ances!'
            : `[DEV] Membuka gear: ${targetId}...`,
        ],
        effect: { type: 'give_gear', targetId },
        auditAction: 'CMD_GIVEGEAR',
        auditDetail: `givegear ${targetId}`,
      };
    }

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
        cyan: { hex: '#0891B2', label: 'Cyan' },
        pink: { hex: '#DB2777', label: 'Sakura Pink' },
      };
      const key = (args[0] || '').toLowerCase();
      const picked = palette[key];
      if (!picked) {
        return {
          ok: false,
          lines: ['Pilih warna: cobalt, emerald, amber, crimson, violet, slate, cyan, pink.'],
          effect: { type: 'none' },
        };
      }
      return {
        ok: true,
        lines: [`Warna baju avatar diubah ke ${picked.label}.`],
        effect: { type: 'skin', hex: picked.hex, label: picked.label },
      };
    }

    case 'nick':
    case 'nickname': {
      if (!canTeleportCoords(ctx.role)) {
        return { ok: false, lines: ['Command /nick membutuhkan minimal role VIP.'], effect: { type: 'none' } };
      }
      const cleanNick = restText.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 18);
      if (cleanNick.length < 2) {
        return { ok: false, lines: ['Format: /nick <nama 2..18 huruf/angka>'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`Nama tampilan diubah menjadi "${cleanNick}".`],
        effect: { type: 'nick', displayName: cleanNick },
        auditAction: 'CMD_NICK',
        auditDetail: `Ubah nick -> ${cleanNick}`,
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

    case 'theme':
    case 'weather': {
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

    // ==================== MODERATOR COMMANDS ====================
    case 'fly':
    case 'modfly': {
      if (!canModerate(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /fly hanya untuk Moderator, Admin, atau Owner.'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: ['Mengubah mode terbang (Mod Fly)...'],
        effect: { type: 'toggle_mod_flag', flag: 'fly' },
        auditAction: 'CMD_FLY',
        auditDetail: `Toggle /fly di ${ctx.worldName}`,
      };
    }

    case 'ghost':
    case 'noclip': {
      if (!canModerate(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /ghost hanya untuk Moderator, Admin, atau Owner.'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: ['Mengubah mode noclip (Mod Ghost)...'],
        effect: { type: 'toggle_mod_flag', flag: 'ghost' },
        auditAction: 'CMD_GHOST',
        auditDetail: `Toggle /ghost di ${ctx.worldName}`,
      };
    }

    case 'invis':
    case 'vanish':
    case 'hide': {
      if (!canModerate(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /invis hanya untuk Moderator, Admin, atau Owner.'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: ['Mengubah mode stealth (Mod Invis)...'],
        effect: { type: 'toggle_mod_flag', flag: 'invis' },
        auditAction: 'CMD_INVIS',
        auditDetail: `Toggle /invis di ${ctx.worldName}`,
      };
    }

    case 'bc':
    case 'modmsg':
    case 'announce': {
      if (!canModerate(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /bc hanya untuk Moderator, Admin, atau Owner.'], effect: { type: 'none' } };
      }
      if (!restText) {
        return { ok: false, lines: ['Format: /bc <pesan moderator>'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`[MOD BROADCAST] ${ctx.actorName}: ${restText}`],
        effect: { type: 'broadcast', scope: 'mod', text: restText },
        auditAction: 'CMD_BC',
        auditDetail: restText.slice(0, 80),
      };
    }

    case 'warn': {
      if (!canModerate(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /warn hanya untuk Moderator, Admin, atau Owner.'], effect: { type: 'none' } };
      }
      const target = (args[0] || '').trim();
      const reason = args.slice(1).join(' ').trim() || 'Melanggar aturan world';
      if (!target) {
        return { ok: false, lines: ['Format: /warn <username> [alasan]'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`[WARN] ${target} diperingatkan oleh ${ctx.actorName}: ${reason}`],
        effect: { type: 'mod_action', action: 'warn', target, reason },
        auditAction: 'CMD_WARN',
        auditDetail: `Warn ${target}: ${reason}`,
      };
    }

    case 'mute':
    case 'ducttape':
    case 'tape': {
      if (!canModerate(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /mute hanya untuk Moderator, Admin, atau Owner.'], effect: { type: 'none' } };
      }
      const target = (args[0] || '').trim();
      if (!target) {
        return { ok: false, lines: ['Format: /mute <username> [menit]'], effect: { type: 'none' } };
      }
      const mins = Number.isInteger(Number(args[1])) && Number(args[1]) > 0 ? Math.min(1440, Number(args[1])) : 10;
      return {
        ok: true,
        lines: [`[DUCT TAPE] ${target} dibisukan selama ${mins} menit oleh ${ctx.actorName}.`],
        effect: { type: 'mod_action', action: 'mute', target, minutes: mins },
        auditAction: 'CMD_MUTE',
        auditDetail: `Mute ${target} (${mins}m)`,
      };
    }

    case 'unmute':
    case 'untape': {
      if (!canModerate(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /unmute hanya untuk Moderator, Admin, atau Owner.'], effect: { type: 'none' } };
      }
      const target = (args[0] || '').trim();
      if (!target) {
        return { ok: false, lines: ['Format: /unmute <username>'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`[UNMUTE] Duct Tape dilepas dari ${target}.`],
        effect: { type: 'mod_action', action: 'unmute', target },
        auditAction: 'CMD_UNMUTE',
        auditDetail: `Unmute ${target}`,
      };
    }

    case 'freeze':
    case 'unfreeze': {
      if (!canModerate(ctx.role)) {
        return { ok: false, lines: [`Akses ditolak: /${cmd} hanya untuk Moderator, Admin, atau Owner.`], effect: { type: 'none' } };
      }
      const target = (args[0] || '').trim();
      if (!target) {
        return { ok: false, lines: [`Format: /${cmd} <username>`], effect: { type: 'none' } };
      }
      const isFreeze = cmd === 'freeze';
      return {
        ok: true,
        lines: [isFreeze ? `[FREEZE] ${target} dibekukan oleh ${ctx.actorName}.` : `[UNFREEZE] ${target} dicairkan kembali.`],
        effect: { type: 'mod_action', action: isFreeze ? 'freeze' : 'unfreeze', target },
        auditAction: isFreeze ? 'CMD_FREEZE' : 'CMD_UNFREEZE',
        auditDetail: `${cmd} ${target}`,
      };
    }

    case 'curse':
    case 'uncurse': {
      if (!canModerate(ctx.role)) {
        return { ok: false, lines: [`Akses ditolak: /${cmd} hanya untuk Moderator, Admin, atau Owner.`], effect: { type: 'none' } };
      }
      const target = (args[0] || '').trim();
      if (!target) {
        return { ok: false, lines: [`Format: /${cmd} <username>`], effect: { type: 'none' } };
      }
      const isCurse = cmd === 'curse';
      return {
        ok: true,
        lines: [isCurse ? `[CURSE] ${target} terkena Curse dari ${ctx.actorName}!` : `[UNCURSE] Kutukan ${target} telah dicabut.`],
        effect: { type: 'mod_action', action: isCurse ? 'curse' : 'uncurse', target },
        auditAction: isCurse ? 'CMD_CURSE' : 'CMD_UNCURSE',
        auditDetail: `${cmd} ${target}`,
      };
    }

    case 'kick': {
      if (!canModerate(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /kick hanya untuk Moderator, Admin, atau Owner.'], effect: { type: 'none' } };
      }
      const target = (args[0] || '').trim();
      const reason = args.slice(1).join(' ').trim() || 'Dikeluarkan oleh Moderator';
      if (!target) {
        return { ok: false, lines: ['Format: /kick <username> [alasan]'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`[KICK] ${target} dikembalikan ke Main Door (${reason}).`],
        effect: { type: 'mod_action', action: 'kick', target, reason },
        auditAction: 'CMD_KICK',
        auditDetail: `Kick ${target}: ${reason}`,
      };
    }

    case 'pull':
    case 'summon': {
      if (!canModerate(ctx.role)) {
        return { ok: false, lines: [`Akses ditolak: /${cmd} hanya untuk Moderator, Admin, atau Owner.`], effect: { type: 'none' } };
      }
      const target = (args[0] || '').trim();
      if (!target) {
        return { ok: false, lines: [`Format: /${cmd} <username>`], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`[${cmd.toUpperCase()}] Menarik ${target} ke lokasi ${ctx.actorName}.`],
        effect: { type: 'mod_action', action: cmd, target },
        auditAction: cmd === 'pull' ? 'CMD_PULL' : 'CMD_SUMMON',
        auditDetail: `${cmd} ${target}`,
      };
    }

    case 'nuke': {
      if (!canModerate(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /nuke hanya untuk Moderator, Admin, atau Owner.'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`[NUKE] World ${ctx.worldName} di-NUKE (dikunci darurat & respawn) oleh ${ctx.actorName}!`],
        effect: { type: 'nuke_world' },
        auditAction: 'CMD_NUKE',
        auditDetail: `Nuke darurat world ${ctx.worldName}`,
      };
    }

    case 'inspect':
    case 'scan':
    case 'growscan': {
      if (!canModerate(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /inspect hanya untuk Moderator, Admin, atau Owner.'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`Memindai isi world ${ctx.worldName}...`],
        effect: { type: 'inspect_world' },
      };
    }

    case 'ipban':
    case 'ipunban': {
      if (!canBanPlayers(ctx.role)) {
        return { ok: false, lines: [`Akses ditolak: /${cmd} hanya untuk Moderator, Admin, atau Owner.`], effect: { type: 'none' } };
      }
      const ip = (args[0] || '').trim();
      if (!ip) {
        return { ok: false, lines: [`Format: /${cmd} <alamat_ip>`], effect: { type: 'none' } };
      }
      const banned = cmd === 'ipban';
      return {
        ok: true,
        lines: [`Memproses ${banned ? 'IP ban' : 'IP unban'} untuk ${ip}...`],
        effect: { type: 'ipban', ip, banned },
        auditAction: banned ? 'CMD_IPBAN' : 'CMD_IPUNBAN',
        auditDetail: `${cmd} ${ip}`,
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

    // ==================== ADMIN COMMANDS ====================
    case 'give':
    case 'item':
    case 'sgive': {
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
      const { query, amount } = parseItemAndQty(args, 10);
      const block = findBlockByQuery(query);
      if (!block) {
        return { ok: false, lines: [`Blok "${query}" tidak ditemukan. Cek kode di Folder Aset [B] atau /find.`], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`Memberikan ${amount}x ${block.name} (#${block.id}) ke backpack.`],
        effect: { type: 'give', blockId: block.id, blockName: block.name, amount },
        auditAction: 'CMD_GIVE',
        auditDetail: `Memberi ${amount}x ${block.code} (#${block.id})`,
      };
    }

    case 'givekit':
    case 'kit': {
      if (!canGiveItems(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /givekit hanya untuk Admin atau Owner.'], effect: { type: 'none' } };
      }
      const qtyArg = Number(args[0]);
      const qty = Number.isInteger(qtyArg) && qtyArg > 0 ? Math.min(50, qtyArg) : 3;
      return {
        ok: true,
        lines: [`Memberikan paket pro V2.02 (Magplant 5000, Science Station, Growscan, Dice, Roulette, Piano, Dragon Fruit Seed).`],
        effect: {
          type: 'give_bundle',
          items: [
            { blockId: 146, amount: qty },
            { blockId: 142, amount: qty },
            { blockId: 149, amount: 1 },
            { blockId: 150, amount: qty },
            { blockId: 151, amount: qty },
            { blockId: 152, amount: qty * 2 },
            { blockId: 1156, amount: qty * 3 },
          ],
        },
        auditAction: 'CMD_GIVEKIT',
        auditDetail: `Paket pro V2.02 x${qty}`,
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

    case 'setgems': {
      if (!canSetGems(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /setgems hanya untuk Admin atau Owner.'], effect: { type: 'none' } };
      }
      const amt = Number(args[0]);
      if (!Number.isInteger(amt) || amt < 0 || amt > 10_000_000) {
        return { ok: false, lines: ['Format: /setgems <0..10000000>'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`Saldo Gems diatur menjadi ${amt.toLocaleString('id-ID')}.`],
        effect: { type: 'gems', amount: amt, mode: 'set' },
        auditAction: 'CMD_SETGEMS',
        auditDetail: `Set gems -> ${amt}`,
      };
    }

    case 'speed': {
      if (!canGiveItems(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /speed hanya untuk Admin atau Owner.'], effect: { type: 'none' } };
      }
      const rawVal = (args[0] || '').toLowerCase();
      const mult = rawVal === 'normal' || rawVal === 'reset' ? 1 : Number(rawVal);
      if (!Number.isFinite(mult) || mult < 0.5 || mult > 3) {
        return { ok: false, lines: ['Format: /speed <0.5..3 | normal> (contoh: /speed 1.8)'], effect: { type: 'none' } };
      }
      const rounded = Math.round(mult * 10) / 10;
      return {
        ok: true,
        lines: [`Kecepatan gerak diatur ke ${rounded}x.`],
        effect: { type: 'set_speed', multiplier: rounded },
        auditAction: 'CMD_SPEED',
        auditDetail: `Speed -> ${rounded}x`,
      };
    }

    case 'growall':
    case 'ripen': {
      if (!canGiveItems(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /growall hanya untuk Admin atau Owner.'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`Mematangkan semua pohon di world ${ctx.worldName}...`],
        effect: { type: 'grow_all' },
        auditAction: 'CMD_GROWALL',
        auditDetail: `Growall pohon di ${ctx.worldName}`,
      };
    }

    case 'cleardrops':
    case 'cd': {
      if (!canGiveItems(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /cleardrops hanya untuk Admin atau Owner.'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`Membersihkan seluruh floating drop di world ${ctx.worldName}...`],
        effect: { type: 'clear_drops' },
        auditAction: 'CMD_CLEARDROPS',
        auditDetail: `Clear drops di ${ctx.worldName}`,
      };
    }

    case 'fillbg': {
      if (!canGiveItems(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /fillbg hanya untuk Admin atau Owner.'], effect: { type: 'none' } };
      }
      if (!restText) {
        return { ok: false, lines: ['Format: /fillbg <kode/nama wallpaper> (contoh: /fillbg galaxy_wall_bg)'], effect: { type: 'none' } };
      }
      const block = findBlockByQuery(restText);
      if (!block || block.layer !== 'background') {
        return { ok: false, lines: [`"${restText}" bukan blok background/wallpaper valid.`], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`Mengisi dinding atas world dengan ${block.name}...`],
        effect: { type: 'fill_bg', blockId: block.id, blockName: block.name },
        auditAction: 'CMD_FILLBG',
        auditDetail: `Fill BG ${block.code}`,
      };
    }

    case 'setspawn': {
      if (!canGiveItems(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /setspawn hanya untuk Admin atau Owner.'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`Titik spawn world ${ctx.worldName} dipindahkan ke posisimu.`],
        effect: { type: 'setspawn' },
        auditAction: 'CMD_SETSPAWN',
        auditDetail: `Set spawn di ${ctx.worldName}`,
      };
    }

    case 'heal':
    case 'cure': {
      if (!canGiveItems(ctx.role)) {
        return { ok: false, lines: ['Akses ditolak: /heal hanya untuk Admin atau Owner.'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: ['Semua efek negatif (freeze, mute, curse, hurt) telah dibersihkan!'],
        effect: { type: 'heal' },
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

    case 'setsupporter':
    case 'supporter': {
      if (!canGiveItems(ctx.role)) {
        return {
          ok: false,
          lines: ['Akses ditolak: /setsupporter hanya untuk Admin atau Owner.'],
          effect: { type: 'none' },
        };
      }
      const rawTier = (args[0] || '').trim().toLowerCase();
      let resolved: SupporterTier | null = null;
      if (rawTier === 'none' || rawTier === 'off' || rawTier === 'normal' || rawTier === '0') {
        resolved = 'none';
      } else if (rawTier === 'supporter' || rawTier === 'sup' || rawTier === '1') {
        resolved = 'supporter';
      } else if (
        rawTier === 'super' ||
        rawTier === 'super_supporter' ||
        rawTier === 'supersupporter' ||
        rawTier === 'ss' ||
        rawTier === '2'
      ) {
        resolved = 'super_supporter';
      }
      if (!resolved) {
        return {
          ok: false,
          lines: ['Format: /setsupporter <none|supporter|super>'],
          effect: { type: 'none' },
        };
      }
      const label =
        resolved === 'super_supporter'
          ? 'SUPER SUPPORTER [SS] (Big Nickname + Trash 50% Gems)'
          : resolved === 'supporter'
            ? 'SUPPORTER [SUP] (Trash 25% Gems)'
            : 'REGULAR (Trash 0 Gems)';
      return {
        ok: true,
        lines: [`Status tier diubah menjadi: ${label}`],
        effect: { type: 'set_supporter', tier: resolved },
        auditAction: 'CMD_SETSUPPORTER',
        auditDetail: `Set supporter tier -> ${resolved}`,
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

    // ==================== OWNER COMMANDS ====================
    case 'servermsg':
    case 'gmsg': {
      if (ctx.role !== 'owner') {
        return { ok: false, lines: ['Akses ditolak: /servermsg hanya untuk Owner.'], effect: { type: 'none' } };
      }
      if (!restText) {
        return { ok: false, lines: ['Format: /servermsg <pesan global server>'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`[SERVER OWNER] ${ctx.actorName}: ${restText}`],
        effect: { type: 'broadcast', scope: 'server', text: restText },
        auditAction: 'CMD_SERVERMSG',
        auditDetail: restText.slice(0, 80),
      };
    }

    case 'unlockall': {
      if (ctx.role !== 'owner') {
        return { ok: false, lines: ['Akses ditolak: /unlockall hanya untuk Owner.'], effect: { type: 'none' } };
      }
      return {
        ok: true,
        lines: [`Membuka seluruh kunci world & area lock di ${ctx.worldName}...`],
        effect: { type: 'unlockall' },
        auditAction: 'CMD_UNLOCKALL',
        auditDetail: `Unlock semua lock di ${ctx.worldName}`,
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

    default:
      return {
        ok: false,
        lines: [`Command "/${cmd}" tidak dikenal. Ketik /help atau /emotes untuk daftar lengkap.`],
        effect: { type: 'none' },
      };
  }
}
