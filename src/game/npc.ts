import type { Role, WorldData } from './types';
import { getBlock } from '../assets/blocks/index';
import { TILE_SIZE } from './physics';

export type NpcKind = 'merchant' | 'helper' | 'bot' | 'guard' | 'farmer';

export interface NpcActor {
  id: string;
  name: string;
  title: string;
  role: Role;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  grounded: boolean;
  color: string;
  hairColor: string;
  hatStyle: 'none' | 'crown' | 'cap' | 'wizard' | 'helmet' | 'antenna';
  type: NpcKind;
  dialogueLines: string[];
  currentSpeech: string | null;
  speechTimer: number;
  wanderTimer: number;
  jumpTimer: number;
  walkPhase: number;
  blinkTimer: number;
  patrolMinX: number;
  patrolMaxX: number;
  rewardGems: number;
  rewardBlockId?: number;
  rewardBlockCount?: number;
  isCustomBot?: boolean;
}

const DEFAULT_NPC_W = 22;
const DEFAULT_NPC_H = 28;
const NPC_GRAVITY = 1280;

/**
 * Check if a tile at (tx, ty) has solid/platform ground the NPC can stand on.
 */
function isGroundTile(world: WorldData, tx: number, ty: number): boolean {
  if (tx < 0 || tx >= world.width) return true;
  if (ty < 0) return false;
  if (ty >= world.height) return true;
  const fgId = world.fg[ty * world.width + tx];
  if (fgId === 0) return false;
  const col = getBlock(fgId)?.collision ?? 'none';
  return col === 'solid' || col === 'platform' || col === 'bounce';
}

function isSolidWallTile(world: WorldData, tx: number, ty: number): boolean {
  if (tx < 0 || tx >= world.width) return true;
  if (ty < 0 || ty >= world.height) return true;
  const fgId = world.fg[ty * world.width + tx];
  if (fgId === 0) return false;
  return getBlock(fgId)?.collision === 'solid';
}

/**
 * Find the safe ground Y pixel coordinate for an NPC standing at tile column `tx`.
 * Falls back cleanly near world spawn if no ground exists in the column.
 */
export function findNpcSpawnPos(
  world: WorldData | null | undefined,
  preferredTx: number,
  npcH: number = DEFAULT_NPC_H
): { x: number; y: number } {
  if (!world) {
    return { x: preferredTx * TILE_SIZE + 5, y: 18 * TILE_SIZE };
  }
  const tx = Math.max(1, Math.min(world.width - 2, Math.round(preferredTx)));
  const startTy = Math.max(1, Math.min(world.height - 2, world.spawnY - 4));

  // Scan downward from slightly above spawn row to find first ground surface
  for (let ty = startTy; ty < world.height - 1; ty++) {
    if (!isSolidWallTile(world, tx, ty) && isGroundTile(world, tx, ty + 1)) {
      return {
        x: tx * TILE_SIZE + Math.round((TILE_SIZE - DEFAULT_NPC_W) * 0.5),
        y: (ty + 1) * TILE_SIZE - npcH - 0.01,
      };
    }
  }
  // Scan whole column from top if nothing found below startTy
  for (let ty = 1; ty < world.height - 1; ty++) {
    if (!isSolidWallTile(world, tx, ty) && isGroundTile(world, tx, ty + 1)) {
      return {
        x: tx * TILE_SIZE + Math.round((TILE_SIZE - DEFAULT_NPC_W) * 0.5),
        y: (ty + 1) * TILE_SIZE - npcH - 0.01,
      };
    }
  }
  return {
    x: world.spawnX * TILE_SIZE + Math.round((TILE_SIZE - DEFAULT_NPC_W) * 0.5),
    y: world.spawnY * TILE_SIZE + (TILE_SIZE - npcH) - 1,
  };
}

function makeNpc(
  world: WorldData | null | undefined,
  tx: number,
  partial: Omit<
    NpcActor,
    'x' | 'y' | 'vx' | 'vy' | 'w' | 'h' | 'grounded' | 'walkPhase' | 'blinkTimer' | 'jumpTimer'
  >
): NpcActor {
  const pos = findNpcSpawnPos(world, tx, DEFAULT_NPC_H);
  return {
    ...partial,
    x: pos.x,
    y: pos.y,
    vx: 0,
    vy: 0,
    w: DEFAULT_NPC_W,
    h: DEFAULT_NPC_H,
    grounded: true,
    walkPhase: Math.random() * Math.PI * 2,
    blinkTimer: 2 + Math.random() * 4,
    jumpTimer: 3 + Math.random() * 5,
  };
}

/**
 * Create lively, world-themed NPCs & Bots grounded accurately on terrain.
 */
export function createWorldNpcs(
  worldName: string,
  worldWidthTiles: number,
  world?: WorldData | null
): NpcActor[] {
  const upper = worldName.toUpperCase();
  const maxX = Math.max(8 * TILE_SIZE, (worldWidthTiles - 3) * TILE_SIZE);
  const spawnTx = world?.spawnX ?? Math.floor(worldWidthTiles / 2);

  if (upper === 'START') {
    return [
      makeNpc(world, Math.max(3, spawnTx - 5), {
        id: 'npc_helper_sam',
        name: 'GrowHelper Sam',
        title: 'Panduan & Tips',
        role: 'moderator',
        facing: 1,
        color: '#0EA5E9',
        hairColor: '#451A03',
        hatStyle: 'cap',
        type: 'helper',
        dialogueLines: [
          'Selamat datang di GrowVault! Klik NPC untuk ambil hadiah Gems harian.',
          'Tekan [I] untuk tas & gear, [B] untuk katalog 7.000+ block & seed.',
          'Ketik /find bgl atau /find magplant untuk mencari Item ID asli.',
          'Buka menu Private Server untuk main bareng teman secara real-time!',
        ],
        currentSpeech: 'Halo! Klik aku buat tips & hadiah Gems!',
        speechTimer: 5.5,
        wanderTimer: 2.8,
        patrolMinX: Math.max(2 * TILE_SIZE, (spawnTx - 9) * TILE_SIZE),
        patrolMaxX: Math.min(maxX, (spawnTx + 4) * TILE_SIZE),
        rewardGems: 75,
        rewardBlockId: 2,
        rewardBlockCount: 10,
      }),
      makeNpc(world, Math.min(worldWidthTiles - 4, spawnTx + 5), {
        id: 'npc_merchant_pete',
        name: 'Merchant Pete',
        title: 'Trader WL / DL / BGL',
        role: 'vip',
        facing: -1,
        color: '#F59E0B',
        hairColor: '#1E293B',
        hatStyle: 'crown',
        type: 'merchant',
        dialogueLines: [
          'Ketik /dl untuk tukar 100 WL -> 1 DL, atau /bgl untuk tukar 100 DL -> 1 BGL!',
          'Magplant 5000 (#5638) dan GAUT Beacon siap dipakai untuk farm otomatis.',
          'Simpan item berharga di Display Box atau Vault Storage agar aman.',
        ],
        currentSpeech: 'Beli WL / DL / BGL? Cek Toko di [I]!',
        speechTimer: 7.2,
        wanderTimer: 3.6,
        patrolMinX: Math.max(3 * TILE_SIZE, (spawnTx + 1) * TILE_SIZE),
        patrolMaxX: Math.min(maxX, (spawnTx + 12) * TILE_SIZE),
        rewardGems: 100,
        rewardBlockId: 242,
        rewardBlockCount: 1,
      }),
      makeNpc(world, Math.max(4, spawnTx - 12), {
        id: 'npc_builder_nia',
        name: 'Builder Nia',
        title: 'Arsitek & Splicing',
        role: 'player',
        facing: 1,
        color: '#EC4899',
        hairColor: '#7C2D12',
        hatStyle: 'wizard',
        type: 'helper',
        dialogueLines: [
          'Tanam dua seed berbeda pada tile yang sama untuk melakukan Splicing!',
          'Gunakan Wrench [E] pada Sign, Door, Lock, atau Magplant untuk konfigurasi.',
          'Klik tombol App di menu untuk install GrowVault jadi aplikasi standalone!',
        ],
        currentSpeech: 'Mau bikin world keren? Coba splicing seed!',
        speechTimer: 9.0,
        wanderTimer: 4.1,
        patrolMinX: Math.max(2 * TILE_SIZE, (spawnTx - 18) * TILE_SIZE),
        patrolMaxX: Math.min(maxX, (spawnTx - 4) * TILE_SIZE),
        rewardGems: 60,
        rewardBlockId: 3,
        rewardBlockCount: 8,
      }),
      makeNpc(world, Math.min(worldWidthTiles - 4, spawnTx + 13), {
        id: 'npc_bot_roam',
        name: 'RoverBot',
        title: 'Bot Komunitas',
        role: 'player',
        facing: -1,
        color: '#10B981',
        hairColor: '#0F172A',
        hatStyle: 'antenna',
        type: 'bot',
        dialogueLines: [
          'Status world: ramai dan lancar! Jangan lupa memancing di kolam [R].',
          'Kamu bisa spawn lebih banyak bot dari menu Private Server atau /spawnbot!',
          'Ajak teman pakai link invite Private Server biar makin seru.',
        ],
        currentSpeech: 'Beep boop! Siap nemenin nge-farm!',
        speechTimer: 6.4,
        wanderTimer: 2.2,
        patrolMinX: Math.max(2 * TILE_SIZE, (spawnTx + 6) * TILE_SIZE),
        patrolMaxX: Math.min(maxX, (spawnTx + 20) * TILE_SIZE),
        rewardGems: 50,
      }),
    ];
  }

  if (upper === 'BUYWL') {
    return [
      makeNpc(world, Math.max(4, spawnTx - 5), {
        id: 'npc_broker_dan',
        name: 'Broker Dan',
        title: 'Pasar WL / DL / BGL',
        role: 'admin',
        facing: 1,
        color: '#10B981',
        hairColor: '#1E293B',
        hatStyle: 'crown',
        type: 'merchant',
        dialogueLines: [
          'Pasar World Lock ramai! Jangan pernah drop item di luar area yang terkunci.',
          'Gunakan Display Box [E] untuk pamer koleksi langka dengan aman.',
          'Cek kurs DL/BGL otomatis lewat /wl, /dl, /bgl.',
        ],
        currentSpeech: 'Trade aman WL, DL, & BGL di sini!',
        speechTimer: 6.0,
        wanderTimer: 3.1,
        patrolMinX: Math.max(2 * TILE_SIZE, (spawnTx - 12) * TILE_SIZE),
        patrolMaxX: Math.min(maxX, (spawnTx + 12) * TILE_SIZE),
        rewardGems: 120,
        rewardBlockId: 242,
        rewardBlockCount: 1,
      }),
      makeNpc(world, Math.min(worldWidthTiles - 4, spawnTx + 7), {
        id: 'npc_guard_rex',
        name: 'Guard Rex',
        title: 'Keamanan Trade',
        role: 'moderator',
        facing: -1,
        color: '#6366F1',
        hairColor: '#0F172A',
        hatStyle: 'helmet',
        type: 'guard',
        dialogueLines: [
          'Jangan pernah bagikan password GrowID kamu kepada siapapun.',
          'Selalu periksa pemilik lock dengan Wrench [E] sebelum membangun.',
        ],
        currentSpeech: 'Jaga lock & GrowID kamu tetap aman!',
        speechTimer: 8.4,
        wanderTimer: 3.8,
        patrolMinX: Math.max(2 * TILE_SIZE, (spawnTx + 2) * TILE_SIZE),
        patrolMaxX: Math.min(maxX, (spawnTx + 16) * TILE_SIZE),
        rewardGems: 50,
      }),
    ];
  }

  if (upper === 'FARM') {
    return [
      makeNpc(world, Math.max(4, spawnTx - 4), {
        id: 'npc_farmbot_prime',
        name: 'FarmBot 5000',
        title: 'Asisten BFG & Magplant',
        role: 'vip',
        facing: 1,
        color: '#06B6D4',
        hairColor: '#0F172A',
        hatStyle: 'antenna',
        type: 'farmer',
        dialogueLines: [
          'Masukkan item dulu ke Magplant 5000 via Wrench [E] sebelum Remote aktif.',
          'Gaia Beacon khusus menarik Seed, Unstable Tesseract khusus menarik Block.',
          'Tekan [T] saat pegang Magplant Remote untuk toggle penempatan cepat.',
        ],
        currentSpeech: 'Magplant & GAUT siap bekerja!',
        speechTimer: 6.2,
        wanderTimer: 2.5,
        patrolMinX: Math.max(2 * TILE_SIZE, (spawnTx - 10) * TILE_SIZE),
        patrolMaxX: Math.min(maxX, (spawnTx + 14) * TILE_SIZE),
        rewardGems: 80,
      }),
      makeNpc(world, Math.min(worldWidthTiles - 4, spawnTx + 6), {
        id: 'npc_farmer_lina',
        name: 'Farmer Lina',
        title: 'Ahli Panen & Splice',
        role: 'player',
        facing: -1,
        color: '#22C55E',
        hairColor: '#713F12',
        hatStyle: 'cap',
        type: 'farmer',
        dialogueLines: [
          'Combo break berturut-turut meningkatkan bonus Gems!',
          'Coba campur dua jenis seed untuk mencari resep pohon langka.',
        ],
        currentSpeech: 'Panen pohon matang buat Gems bonus!',
        speechTimer: 7.5,
        wanderTimer: 3.3,
        patrolMinX: Math.max(2 * TILE_SIZE, (spawnTx - 2) * TILE_SIZE),
        patrolMaxX: Math.min(maxX, (spawnTx + 16) * TILE_SIZE),
        rewardGems: 65,
      }),
    ];
  }

  return [
    makeNpc(world, Math.max(3, spawnTx - 4), {
      id: `npc_bot_${upper}`,
      name: `HelperBot ${upper.slice(0, 4)}`,
      title: 'Bot Dunia',
      role: 'player',
      facing: 1,
      color: '#EC4899',
      hairColor: '#0F172A',
      hatStyle: 'antenna',
      type: 'bot',
      dialogueLines: [
        `Selamat datang di world ${upper}! Gunakan World Lock untuk melindungi bangunan.`,
        'Ketik /spawnbot untuk menambah bot NPC baru di world ini.',
        'Undang teman ke Private Server lewat menu Server.',
      ],
      currentSpeech: `Halo dari world ${upper}!`,
      speechTimer: 6.5,
      wanderTimer: 3.0,
      patrolMinX: Math.max(2 * TILE_SIZE, (spawnTx - 12) * TILE_SIZE),
      patrolMaxX: Math.min(maxX, (spawnTx + 12) * TILE_SIZE),
      rewardGems: 50,
    }),
  ];
}

const CUSTOM_BOT_NAMES = [
  'NikoBot',
  'SoraAI',
  'MikaTrader',
  'BimaGuard',
  'LarasFarm',
  'KiraHelper',
  'RakaBuilder',
  'TamaGuide',
];

const CUSTOM_BOT_COLORS = ['#38BDF8', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6', '#22C55E'];

export function createCustomNpc(
  world: WorldData,
  kind: NpcKind,
  customName?: string,
  nearTx?: number
): NpcActor {
  const tx = nearTx ?? world.spawnX;
  const idx = Math.floor(Math.random() * 10000);
  const name =
    customName?.trim().slice(0, 20) ||
    `${CUSTOM_BOT_NAMES[idx % CUSTOM_BOT_NAMES.length]} #${(idx % 89) + 10}`;
  const color = CUSTOM_BOT_COLORS[idx % CUSTOM_BOT_COLORS.length];
  const role: Role = kind === 'guard' ? 'moderator' : kind === 'merchant' ? 'vip' : 'player';
  const hatStyle: NpcActor['hatStyle'] =
    kind === 'guard'
      ? 'helmet'
      : kind === 'merchant'
      ? 'crown'
      : kind === 'helper'
      ? 'cap'
      : kind === 'farmer'
      ? 'wizard'
      : 'antenna';

  return makeNpc(world, tx, {
    id: `npc_custom_${Date.now()}_${idx}`,
    name,
    title:
      kind === 'merchant'
        ? 'Pedagang Bot'
        : kind === 'guard'
        ? 'Penjaga World'
        : kind === 'farmer'
        ? 'Asisten Farm'
        : kind === 'helper'
        ? 'Panduan Bot'
        : 'Bot Komunitas',
    role,
    facing: Math.random() > 0.5 ? 1 : -1,
    color,
    hairColor: '#1E293B',
    hatStyle,
    type: kind,
    dialogueLines: [
      `Halo! Aku ${name}, siap meramaikan world ${world.name}.`,
      'Main lebih seru bareng teman di Private Server!',
      'Jangan lupa simpan world atau ambil hadiah harian.',
    ],
    currentSpeech: `Halo semua! ${name} hadir!`,
    speechTimer: 5.0,
    wanderTimer: 2.0 + Math.random() * 2.0,
    patrolMinX: Math.max(2 * TILE_SIZE, (tx - 14) * TILE_SIZE),
    patrolMaxX: Math.min((world.width - 3) * TILE_SIZE, (tx + 14) * TILE_SIZE),
    rewardGems: 35,
    isCustomBot: true,
  });
}

/**
 * Update NPC physics (real gravity + terrain collision + step-up jump), wander AI, blinking, and speech.
 */
export function updateNpcs(
  npcs: NpcActor[],
  dt: number,
  playerX: number,
  playerY: number,
  isTileSolid: (tx: number, ty: number) => boolean
): void {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);

  for (const npc of npcs) {
    // Blink & speech timers
    npc.blinkTimer -= clampedDt;
    if (npc.blinkTimer <= -0.14) {
      npc.blinkTimer = 2.4 + Math.random() * 3.8;
    }

    npc.speechTimer -= clampedDt;
    if (npc.speechTimer <= 0) {
      npc.speechTimer = 6.5 + Math.random() * 5.5;
      if (npc.dialogueLines.length > 0) {
        const idx = Math.floor(Math.random() * npc.dialogueLines.length);
        npc.currentSpeech = npc.dialogueLines[idx];
      }
    }

    // Distance to local player
    const dx = playerX - npc.x;
    const dy = playerY - npc.y;
    const distSq = dx * dx + dy * dy;

    if (distSq < 110 * 110) {
      // Gently stop and greet nearby player
      npc.vx = 0;
      npc.facing = dx >= 0 ? 1 : -1;
    } else {
      // Wander AI back and forth within patrol bounds
      npc.wanderTimer -= clampedDt;
      if (npc.wanderTimer <= 0) {
        npc.wanderTimer = 2.4 + Math.random() * 3.8;
        const choice = Math.random();
        if (choice < 0.36) {
          npc.vx = -48;
          npc.facing = -1;
        } else if (choice < 0.72) {
          npc.vx = 48;
          npc.facing = 1;
        } else {
          npc.vx = 0;
        }
      }

      // Occasional playful hop for bots
      if (npc.type === 'bot' && npc.grounded) {
        npc.jumpTimer -= clampedDt;
        if (npc.jumpTimer <= 0) {
          npc.jumpTimer = 4.5 + Math.random() * 4.5;
          npc.vy = -310;
          npc.grounded = false;
        }
      }
    }

    // Horizontal move with solid wall check & auto-hop over 1-block ledges
    const nextX = npc.x + npc.vx * clampedDt;
    if (npc.vx !== 0) {
      const checkTx = Math.floor((npc.vx > 0 ? nextX + npc.w : nextX) / TILE_SIZE);
      const footTy = Math.floor((npc.y + npc.h - 4) / TILE_SIZE);
      const headTy = Math.floor((npc.y + 4) / TILE_SIZE);
      const wallAhead = isTileSolid(checkTx, footTy) || isTileSolid(checkTx, headTy);
      if (wallAhead) {
        // Can we jump over a 1-block step?
        if (npc.grounded && !isTileSolid(checkTx, headTy - 1) && !isTileSolid(checkTx, footTy - 1)) {
          npc.vy = -360;
          npc.grounded = false;
        } else {
          npc.vx = -npc.vx;
          npc.facing = npc.vx >= 0 ? 1 : -1;
        }
      } else {
        npc.x = nextX;
      }
    }

    if (npc.x < npc.patrolMinX) {
      npc.x = npc.patrolMinX;
      npc.vx = Math.abs(npc.vx) || 48;
      npc.facing = 1;
    } else if (npc.x > npc.patrolMaxX) {
      npc.x = npc.patrolMaxX;
      npc.vx = -(Math.abs(npc.vx) || 48);
      npc.facing = -1;
    }

    // Vertical gravity & ground collision
    npc.vy = Math.min(720, npc.vy + NPC_GRAVITY * clampedDt);
    npc.y += npc.vy * clampedDt;
    const leftTx = Math.floor((npc.x + 2) / TILE_SIZE);
    const rightTx = Math.floor((npc.x + npc.w - 2) / TILE_SIZE);
    npc.grounded = false;

    if (npc.vy >= 0) {
      const footTy = Math.floor((npc.y + npc.h) / TILE_SIZE);
      if (isTileSolid(leftTx, footTy) || isTileSolid(rightTx, footTy)) {
        npc.y = footTy * TILE_SIZE - npc.h - 0.01;
        npc.vy = 0;
        npc.grounded = true;
      }
    } else {
      const headTy = Math.floor(npc.y / TILE_SIZE);
      if (isTileSolid(leftTx, headTy) || isTileSolid(rightTx, headTy)) {
        npc.y = (headTy + 1) * TILE_SIZE + 0.01;
        npc.vy = 0;
      }
    }

    // Animate leg walk cycle
    if (Math.abs(npc.vx) > 5 && npc.grounded) {
      npc.walkPhase += clampedDt * 9.5;
    } else {
      npc.walkPhase = 0;
    }
  }
}
