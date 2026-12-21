import { getItemRarityStyle, type RarityTier } from './rarity';
import type { SoundName } from '../assets/audio/soundEngine';

export type WearableSlot =
  | 'hand'
  | 'shirt'
  | 'shoes'
  | 'hat'
  | 'hair'
  | 'back'
  | 'ances';

export type HandSubtype = 'rod' | 'weapon' | 'tool';

export type VfxQuality = 'low' | 'normal' | 'max';

export interface WearableStats {
  fishingLuck?: number; // +0..+24 added to fishing catch roll
  gemBonusPct?: number; // e.g. 0.25 => +25% bonus gems
  jumpBonus?: number; // e.g. 0.08 => +8% jump velocity boost
  speedBonus?: number; // e.g. 0.08 => +8% walk speed boost
  breakPower?: number; // extra hit damage on normal breakable blocks
  hpRegenBonus?: number; // extra HP/sec passive regen
}

export interface WearableItem {
  id: string;
  name: string;
  slot: WearableSlot;
  subtype?: HandSubtype;
  rarity: number;
  costGems: number;
  starterOwned?: boolean;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
  description: string;
  stats?: WearableStats;
}

export type EquippedGear = Partial<Record<WearableSlot, string>>;

export interface WearableSlotMeta {
  slot: WearableSlot;
  label: string;
  shortLabel: string;
  hint: string;
}

export const WEARABLE_SLOT_META: readonly WearableSlotMeta[] = [
  { slot: 'hand', label: 'Rod & Senjata', shortLabel: 'Hand', hint: 'Pancingan, pickaxe, pedang, & tongkat' },
  { slot: 'hat', label: 'Topi / Helm', shortLabel: 'Topi', hint: 'Aksesoris kepala & mahkota' },
  { slot: 'hair', label: 'Rambut', shortLabel: 'Rambut', hint: 'Gaya rambut & aura api' },
  { slot: 'shirt', label: 'Pakaian / Armor', shortLabel: 'Baju', hint: 'Tunik, jubah, & armor' },
  { slot: 'shoes', label: 'Sepatu', shortLabel: 'Sepatu', hint: 'Sepatu lari, lompat & jejak api' },
  { slot: 'back', label: 'Wing / Sayap', shortLabel: 'Wing', hint: 'Sayap, halo & trail partikel' },
  { slot: 'ances', label: 'Ances / Companion', shortLabel: 'Ances', hint: 'Orb leluhur melayang + efek pasif' },
] as const;

export const WEARABLE_CATALOG: readonly WearableItem[] = [
  // ── HAND: FISHING RODS ──────────────────────────────────────────────────
  {
    id: 'rod_wood',
    name: 'Wooden Fishing Rod',
    slot: 'hand',
    subtype: 'rod',
    rarity: 12,
    costGems: 0,
    starterOwned: true,
    primaryColor: '#A16207',
    secondaryColor: '#FDE68A',
    glowColor: '#38BDF8',
    description: 'Pancingan kayu klasik untuk memancing ikan di blok Air (#36).',
    stats: { fishingLuck: 2 },
  },
  {
    id: 'rod_gold',
    name: 'Golden Fishing Rod',
    slot: 'hand',
    subtype: 'rod',
    rarity: 68,
    costGems: 420,
    primaryColor: '#F59E0B',
    secondaryColor: '#FEF08A',
    glowColor: '#FBBF24',
    description: 'Joran emas berkilau yang meningkatkan peluang ikan Rare & Epic!',
    stats: { fishingLuck: 11, gemBonusPct: 0.08 },
  },
  {
    id: 'rod_mythic',
    name: 'Mythic Astral Rod',
    slot: 'hand',
    subtype: 'rod',
    rarity: 98,
    costGems: 1650,
    primaryColor: '#EC4899',
    secondaryColor: '#38BDF8',
    glowColor: '#F472B6',
    description: 'Joran kosmik super langka dengan tali neon dan luck jackpot tinggi!',
    stats: { fishingLuck: 22, gemBonusPct: 0.15 },
  },

  // ── HAND: WEAPONS & TOOLS ───────────────────────────────────────────────
  {
    id: 'wpn_pickaxe',
    name: 'Diamond Pickaxe',
    slot: 'hand',
    subtype: 'tool',
    rarity: 38,
    costGems: 0,
    starterOwned: true,
    primaryColor: '#38BDF8',
    secondaryColor: '#92400E',
    glowColor: '#7DD3FC',
    description: 'Beliung berlian yang memecah blok biasa lebih cepat (+1 break power).',
    stats: { breakPower: 1 },
  },
  {
    id: 'wpn_growsaber',
    name: 'GrowSaber Emerald',
    slot: 'hand',
    subtype: 'weapon',
    rarity: 64,
    costGems: 0,
    starterOwned: true,
    primaryColor: '#22C55E',
    secondaryColor: '#D1FAE5',
    glowColor: '#4ADE80',
    description: 'Pedang laser zamrud dengan tebasan cahaya dramatis saat memukul!',
    stats: { breakPower: 1, speedBonus: 0.04 },
  },
  {
    id: 'wpn_flame_katana',
    name: 'Flame Katana',
    slot: 'hand',
    subtype: 'weapon',
    rarity: 82,
    costGems: 680,
    primaryColor: '#F97316',
    secondaryColor: '#FEF08A',
    glowColor: '#FB923C',
    description: 'Katana api menyala yang memancarkan busur bara setiap pukulan.',
    stats: { breakPower: 2, speedBonus: 0.06 },
  },
  {
    id: 'wpn_thunder_wand',
    name: 'Thunder Wand',
    slot: 'hand',
    subtype: 'weapon',
    rarity: 88,
    costGems: 890,
    primaryColor: '#0EA5E9',
    secondaryColor: '#E0F2FE',
    glowColor: '#38BDF8',
    description: 'Tongkat petir beraliran listrik biru dengan efek kilat tajam.',
    stats: { breakPower: 2, gemBonusPct: 0.1 },
  },
  {
    id: 'wpn_celestial_scythe',
    name: 'Celestial Scythe',
    slot: 'hand',
    subtype: 'weapon',
    rarity: 97,
    costGems: 1850,
    primaryColor: '#A855F7',
    secondaryColor: '#F472B6',
    glowColor: '#E879F9',
    description: 'Sabit bintang Mythic dengan tebasan ungu-magenta berdaya hancur besar!',
    stats: { breakPower: 3, speedBonus: 0.08, gemBonusPct: 0.12 },
  },

  // ── SHIRT / PAKAIAN ─────────────────────────────────────────────────────
  {
    id: 'shirt_classic',
    name: 'Classic Tunic',
    slot: 'shirt',
    rarity: 8,
    costGems: 0,
    starterOwned: true,
    primaryColor: '#3B82F6',
    secondaryColor: '#DBEAFE',
    glowColor: '#60A5FA',
    description: 'Tunik petualang klasik yang nyaman dipakai sehari-hari.',
  },
  {
    id: 'shirt_emerald',
    name: 'Emerald Robe',
    slot: 'shirt',
    rarity: 32,
    costGems: 0,
    starterOwned: true,
    primaryColor: '#059669',
    secondaryColor: '#FDE68A',
    glowColor: '#34D399',
    description: 'Jubah zamrud berlis emas khas penjaga dunia GrowVault.',
    stats: { hpRegenBonus: 1.2 },
  },
  {
    id: 'shirt_ninja',
    name: 'Shadow Ninja Gi',
    slot: 'shirt',
    rarity: 58,
    costGems: 320,
    primaryColor: '#1E293B',
    secondaryColor: '#EF4444',
    glowColor: '#64748B',
    description: 'Kostum ninja gelap dengan sabuk merah yang menambah kelincahan.',
    stats: { speedBonus: 0.07 },
  },
  {
    id: 'shirt_royal',
    name: 'Royal Golden Armor',
    slot: 'shirt',
    rarity: 84,
    costGems: 760,
    primaryColor: '#D97706',
    secondaryColor: '#FEF3C7',
    glowColor: '#FBBF24',
    description: 'Zirah emas kerajaan yang berkilau dan mempercepat pemulihan HP.',
    stats: { hpRegenBonus: 2.5, gemBonusPct: 0.08 },
  },
  {
    id: 'shirt_nebula',
    name: 'Cosmic Nebula Coat',
    slot: 'shirt',
    rarity: 96,
    costGems: 1450,
    primaryColor: '#6D28D9',
    secondaryColor: '#F472B6',
    glowColor: '#C084FC',
    description: 'Mantel galaksi Mythic bertabur bintang dengan aura kosmik.',
    stats: { hpRegenBonus: 3.5, speedBonus: 0.06, gemBonusPct: 0.12 },
  },

  // ── SHOES / SEPATU ──────────────────────────────────────────────────────
  {
    id: 'shoes_leather',
    name: 'Leather Boots',
    slot: 'shoes',
    rarity: 10,
    costGems: 0,
    starterOwned: true,
    primaryColor: '#78350F',
    secondaryColor: '#D97706',
    glowColor: '#B45309',
    description: 'Sepatu bot kulit tangguh untuk menjelajah gua dan gurun.',
  },
  {
    id: 'shoes_air_rob',
    name: 'Air Robinsons',
    slot: 'shoes',
    rarity: 62,
    costGems: 0,
    starterOwned: true,
    primaryColor: '#EF4444',
    secondaryColor: '#FFFFFF',
    glowColor: '#FCA5A5',
    description: 'Sneakers ikonik dengan dorongan lompat ekstra & jejak angin!',
    stats: { jumpBonus: 0.09, speedBonus: 0.05 },
  },
  {
    id: 'shoes_cyan',
    name: 'Cyan Runners',
    slot: 'shoes',
    rarity: 44,
    costGems: 240,
    primaryColor: '#06B6D4',
    secondaryColor: '#CFFAFE',
    glowColor: '#22D3EE',
    description: 'Sepatu lari neon cyan super ringan untuk sprint cepat.',
    stats: { speedBonus: 0.11 },
  },
  {
    id: 'shoes_flame',
    name: 'Flame Greaves',
    slot: 'shoes',
    rarity: 85,
    costGems: 720,
    primaryColor: '#EA580C',
    secondaryColor: '#FDE047',
    glowColor: '#FB923C',
    description: 'Sepatu zirah api yang meninggalkan percikan bara di tiap langkah!',
    stats: { jumpBonus: 0.08, speedBonus: 0.09 },
  },
  {
    id: 'shoes_angel',
    name: 'Angelic Slippers',
    slot: 'shoes',
    rarity: 94,
    costGems: 1120,
    primaryColor: '#F8FAFC',
    secondaryColor: '#FDE68A',
    glowColor: '#BAE6FD',
    description: 'Sepatu bersayap cahaya suci dengan lompatan paling tinggi!',
    stats: { jumpBonus: 0.14, speedBonus: 0.07 },
  },

  // ── HAT / TOPI ──────────────────────────────────────────────────────────
  {
    id: 'hat_straw',
    name: 'Straw Hat',
    slot: 'hat',
    rarity: 14,
    costGems: 0,
    starterOwned: true,
    primaryColor: '#EAB308',
    secondaryColor: '#DC2626',
    glowColor: '#FDE047',
    description: 'Topi jerami pita merah favorit para petani & pemancing!',
    stats: { fishingLuck: 2 },
  },
  {
    id: 'hat_viking',
    name: 'Viking Helm',
    slot: 'hat',
    rarity: 36,
    costGems: 190,
    primaryColor: '#64748B',
    secondaryColor: '#F8FAFC',
    glowColor: '#94A3B8',
    description: 'Helm baja bertanduk gagah untuk penjelajah sejati.',
    stats: { breakPower: 1 },
  },
  {
    id: 'hat_wizard',
    name: 'Wizard Hat',
    slot: 'hat',
    rarity: 54,
    costGems: 340,
    primaryColor: '#4F46E5',
    secondaryColor: '#FDE047',
    glowColor: '#818CF8',
    description: 'Topi penyihir runcing berbintang emas penuh daya magis.',
    stats: { gemBonusPct: 0.08 },
  },
  {
    id: 'hat_visor',
    name: 'Cyber Visor',
    slot: 'hat',
    rarity: 70,
    costGems: 480,
    primaryColor: '#0F172A',
    secondaryColor: '#22D3EE',
    glowColor: '#38BDF8',
    description: 'Kacamata visor futuristik dengan lensa neon cyan menyala.',
    stats: { speedBonus: 0.05, fishingLuck: 4 },
  },
  {
    id: 'hat_horns',
    name: 'Devil Horns',
    slot: 'hat',
    rarity: 86,
    costGems: 820,
    primaryColor: '#DC2626',
    secondaryColor: '#450A0A',
    glowColor: '#F87171',
    description: 'Tanduk merah menyala beraura sangar Legendary.',
    stats: { breakPower: 1, speedBonus: 0.05 },
  },
  {
    id: 'hat_crown',
    name: 'Royal Crown',
    slot: 'hat',
    rarity: 97,
    costGems: 1600,
    primaryColor: '#FACC15',
    secondaryColor: '#EF4444',
    glowColor: '#FEF08A',
    description: 'Mahkota emas bertatahkan rubi & safir simbol sultan GrowVault!',
    stats: { gemBonusPct: 0.18, hpRegenBonus: 2 },
  },

  // ── HAIR / RAMBUT ───────────────────────────────────────────────────────
  {
    id: 'hair_spiky',
    name: 'Spiky Classic',
    slot: 'hair',
    rarity: 9,
    costGems: 0,
    starterOwned: true,
    primaryColor: '#292524',
    secondaryColor: '#57534E',
    glowColor: '#78716C',
    description: 'Rambut jabrik klasik yang ikonik & penuh energi.',
  },
  {
    id: 'hair_anime',
    name: 'Messy Anime',
    slot: 'hair',
    rarity: 28,
    costGems: 0,
    starterOwned: true,
    primaryColor: '#1D4ED8',
    secondaryColor: '#60A5FA',
    glowColor: '#93C5FD',
    description: 'Rambut biru acak gaya protagonis anime keren.',
  },
  {
    id: 'hair_sakura',
    name: 'Sakura Bob',
    slot: 'hair',
    rarity: 42,
    costGems: 210,
    primaryColor: '#F472B6',
    secondaryColor: '#FBCFE8',
    glowColor: '#F9A8D4',
    description: 'Potongan rambut bob merah muda lembut seindah bunga sakura.',
  },
  {
    id: 'hair_frost',
    name: 'Frost Punk',
    slot: 'hair',
    rarity: 65,
    costGems: 390,
    primaryColor: '#38BDF8',
    secondaryColor: '#E0F2FE',
    glowColor: '#7DD3FC',
    description: 'Gaya rambut kristal es biru yang tajam & memukau.',
  },
  {
    id: 'hair_gold',
    name: 'Flowing Gold',
    slot: 'hair',
    rarity: 81,
    costGems: 640,
    primaryColor: '#FBBF24',
    secondaryColor: '#FEF9C3',
    glowColor: '#FDE047',
    description: 'Rambut pirang emas panjang berkilau seperti pahlawan langit.',
    stats: { gemBonusPct: 0.05 },
  },
  {
    id: 'hair_inferno',
    name: 'Inferno Hair',
    slot: 'hair',
    rarity: 96,
    costGems: 1350,
    primaryColor: '#F97316',
    secondaryColor: '#FEF08A',
    glowColor: '#FB923C',
    description: 'Rambut api hidup yang berkobar-kobar dengan percikan bara!',
    stats: { speedBonus: 0.05, breakPower: 1 },
  },

  // ── BACK / WINGS ────────────────────────────────────────────────────────
  {
    id: 'wing_angel',
    name: 'Angel Wings',
    slot: 'back',
    rarity: 56,
    costGems: 0,
    starterOwned: true,
    primaryColor: '#F8FAFC',
    secondaryColor: '#BAE6FD',
    glowColor: '#E0F2FE',
    description: 'Sayap malaikat putih lembut yang menebarkan bulu saat melompat.',
    stats: { jumpBonus: 0.07 },
  },
  {
    id: 'wing_gold',
    name: 'Golden Wings',
    slot: 'back',
    rarity: 78,
    costGems: 620,
    primaryColor: '#FBBF24',
    secondaryColor: '#FEF3C7',
    glowColor: '#FDE047',
    description: 'Sayap emas megah dengan jejak debu emas saat melayang!',
    stats: { jumpBonus: 0.09, gemBonusPct: 0.08 },
  },
  {
    id: 'wing_halo',
    name: 'Emerald Halo',
    slot: 'back',
    rarity: 66,
    costGems: 440,
    primaryColor: '#10B981',
    secondaryColor: '#A7F3D0',
    glowColor: '#34D399',
    description: 'Lingkaran cahaya zamrud melayang di atas kepala + regen HP.',
    stats: { hpRegenBonus: 2.2, jumpBonus: 0.05 },
  },
  {
    id: 'wing_demon',
    name: 'Demon Bat Wings',
    slot: 'back',
    rarity: 84,
    costGems: 780,
    primaryColor: '#7E22CE',
    secondaryColor: '#DC2626',
    glowColor: '#A855F7',
    description: 'Sayap kelelawar gelap ungu-merah dengan aura shadow tajam.',
    stats: { jumpBonus: 0.1, speedBonus: 0.05 },
  },
  {
    id: 'wing_phoenix',
    name: 'Phoenix Flame Wings',
    slot: 'back',
    rarity: 92,
    costGems: 1180,
    primaryColor: '#F97316',
    secondaryColor: '#FDE047',
    glowColor: '#FB923C',
    description: 'Sayap api phoenix berkobar yang menebarkan bara menyala!',
    stats: { jumpBonus: 0.12, hpRegenBonus: 2 },
  },
  {
    id: 'wing_dragon',
    name: 'Crystal Dragon Wings',
    slot: 'back',
    rarity: 95,
    costGems: 1480,
    primaryColor: '#06B6D4',
    secondaryColor: '#E0F2FE',
    glowColor: '#38BDF8',
    description: 'Sayap naga kristal es bersinar yang sangat prestisius.',
    stats: { jumpBonus: 0.13, breakPower: 1 },
  },
  {
    id: 'wing_rainbow',
    name: 'Rainbow Wings',
    slot: 'back',
    rarity: 99,
    costGems: 2100,
    primaryColor: '#EC4899',
    secondaryColor: '#38BDF8',
    glowColor: '#FDE047',
    description: 'Sayap pelangi Mythic penuh warna dengan jejak prismatik dramatis!',
    stats: { jumpBonus: 0.16, speedBonus: 0.08, gemBonusPct: 0.12 },
  },

  // ── ANCES / ANCESTRAL COMPANIONS ────────────────────────────────────────
  {
    id: 'ances_seed',
    name: 'Ancestral Seed of Life',
    slot: 'ances',
    rarity: 76,
    costGems: 0,
    starterOwned: true,
    primaryColor: '#22C55E',
    secondaryColor: '#BBF7D0',
    glowColor: '#4ADE80',
    description: 'Orb leluhur kehidupan zamrud yang mempercepat regenerasi HP & memancarkan aura daun!',
    stats: { hpRegenBonus: 4.5, fishingLuck: 3 },
  },
  {
    id: 'ances_totem',
    name: 'Ancestral Totem of Wisdom',
    slot: 'ances',
    rarity: 87,
    costGems: 980,
    primaryColor: '#0EA5E9',
    secondaryColor: '#BAE6FD',
    glowColor: '#38BDF8',
    description: 'Totem safir kebijaksanaan yang meningkatkan luck memancing & kecepatan gerak.',
    stats: { fishingLuck: 9, speedBonus: 0.06, hpRegenBonus: 2.5 },
  },
  {
    id: 'ances_lens',
    name: 'Ancestral Lens of Riches',
    slot: 'ances',
    rarity: 94,
    costGems: 1550,
    primaryColor: '#F59E0B',
    secondaryColor: '#FEF08A',
    glowColor: '#FBBF24',
    description: 'Lensa mata emas leluhur! Memberikan +25% bonus Gems dari blok & ikan!',
    stats: { gemBonusPct: 0.25, fishingLuck: 6 },
  },
  {
    id: 'ances_tesseract',
    name: 'Ancestral Tesseract',
    slot: 'ances',
    rarity: 99,
    costGems: 2450,
    primaryColor: '#A855F7',
    secondaryColor: '#F472B6',
    glowColor: '#E879F9',
    description: 'Kubus dimensi Mythic berputar dengan pecahan bintang & buff lengkap!',
    stats: { breakPower: 2, gemBonusPct: 0.2, fishingLuck: 10, jumpBonus: 0.08, hpRegenBonus: 4 },
  },
];

const WEARABLE_MAP = new Map<string, WearableItem>(
  WEARABLE_CATALOG.map((item) => [item.id, item])
);

export function getWearable(id: string | undefined | null): WearableItem | undefined {
  if (!id) return undefined;
  return WEARABLE_MAP.get(id);
}

export function getStarterOwnedWearables(): string[] {
  return WEARABLE_CATALOG.filter((item) => item.starterOwned).map((item) => item.id);
}

export function getAllWearableIds(): string[] {
  return WEARABLE_CATALOG.map((item) => item.id);
}

export function getStarterEquippedGear(): EquippedGear {
  return {
    hair: 'hair_spiky',
    shirt: 'shirt_classic',
    shoes: 'shoes_leather',
  };
}

export interface ComputedGearBonuses {
  fishingLuck: number;
  gemBonusPct: number;
  jumpBonus: number;
  speedBonus: number;
  breakPower: number;
  hpRegenBonus: number;
}

export function computeGearBonuses(gear: EquippedGear): ComputedGearBonuses {
  let fishingLuck = 0;
  let gemBonusPct = 0;
  let jumpBonus = 0;
  let speedBonus = 0;
  let breakPower = 0;
  let hpRegenBonus = 0;

  for (const id of Object.values(gear)) {
    const item = getWearable(id);
    if (!item?.stats) continue;
    fishingLuck += item.stats.fishingLuck ?? 0;
    gemBonusPct += item.stats.gemBonusPct ?? 0;
    jumpBonus += item.stats.jumpBonus ?? 0;
    speedBonus += item.stats.speedBonus ?? 0;
    breakPower += item.stats.breakPower ?? 0;
    hpRegenBonus += item.stats.hpRegenBonus ?? 0;
  }

  return {
    fishingLuck: Math.min(40, fishingLuck),
    gemBonusPct: Math.min(0.85, Number(gemBonusPct.toFixed(2))),
    jumpBonus: Math.min(0.32, Number(jumpBonus.toFixed(2))),
    speedBonus: Math.min(0.35, Number(speedBonus.toFixed(2))),
    breakPower: Math.min(5, breakPower),
    hpRegenBonus: Math.min(12, Number(hpRegenBonus.toFixed(1))),
  };
}

export interface ActiveRodVisual {
  id: string;
  name: string;
  poleColor: string;
  trimColor: string;
  lineColor: string;
  glowColor: string;
  rarity: number;
  luckBonus: number;
  isShimmer: boolean;
}

export function getActiveRodVisual(gear: EquippedGear): ActiveRodVisual {
  const hand = getWearable(gear.hand);
  if (hand && hand.subtype === 'rod') {
    return {
      id: hand.id,
      name: hand.name,
      poleColor: hand.primaryColor,
      trimColor: hand.secondaryColor,
      lineColor: hand.id === 'rod_mythic' ? '#F472B6' : hand.id === 'rod_gold' ? '#FEF08A' : 'rgba(241,245,249,0.9)',
      glowColor: hand.glowColor,
      rarity: hand.rarity,
      luckBonus: hand.stats?.fishingLuck ?? 0,
      isShimmer: hand.rarity >= 60,
    };
  }
  return {
    id: 'rod_wood',
    name: 'Wooden Fishing Rod',
    poleColor: '#A16207',
    trimColor: '#FDE68A',
    lineColor: 'rgba(241,245,249,0.9)',
    glowColor: '#38BDF8',
    rarity: 12,
    luckBonus: 0,
    isShimmer: false,
  };
}

export interface EquipDramaticEffect {
  tier: RarityTier;
  soundName: SoundName;
  beamDuration: number;
  beamWidth: number;
  flashAlpha: number;
  trauma: number;
  particleCount: number;
  particleSpeed: number;
  ringCount: number;
  ringMaxRadius: number;
  announceInChat: boolean;
}

export function getEquipDramaticEffect(rarity: number): EquipDramaticEffect {
  const { tier } = getItemRarityStyle(rarity);
  switch (tier) {
    case 'common':
      return {
        tier,
        soundName: 'equip',
        beamDuration: 0.35,
        beamWidth: 26,
        flashAlpha: 0.05,
        trauma: 0.06,
        particleCount: 10,
        particleSpeed: 95,
        ringCount: 1,
        ringMaxRadius: 28,
        announceInChat: false,
      };
    case 'uncommon':
      return {
        tier,
        soundName: 'equip',
        beamDuration: 0.45,
        beamWidth: 32,
        flashAlpha: 0.09,
        trauma: 0.1,
        particleCount: 14,
        particleSpeed: 120,
        ringCount: 1,
        ringMaxRadius: 36,
        announceInChat: false,
      };
    case 'rare':
      return {
        tier,
        soundName: 'equip',
        beamDuration: 0.58,
        beamWidth: 40,
        flashAlpha: 0.14,
        trauma: 0.18,
        particleCount: 22,
        particleSpeed: 150,
        ringCount: 2,
        ringMaxRadius: 52,
        announceInChat: false,
      };
    case 'epic':
      return {
        tier,
        soundName: 'equip_epic',
        beamDuration: 0.78,
        beamWidth: 50,
        flashAlpha: 0.22,
        trauma: 0.28,
        particleCount: 34,
        particleSpeed: 195,
        ringCount: 3,
        ringMaxRadius: 72,
        announceInChat: true,
      };
    case 'legendary':
      return {
        tier,
        soundName: 'equip_epic',
        beamDuration: 1.0,
        beamWidth: 64,
        flashAlpha: 0.34,
        trauma: 0.46,
        particleCount: 48,
        particleSpeed: 240,
        ringCount: 4,
        ringMaxRadius: 104,
        announceInChat: true,
      };
    case 'mythic':
      return {
        tier,
        soundName: 'equip_mythic',
        beamDuration: 1.35,
        beamWidth: 82,
        flashAlpha: 0.48,
        trauma: 0.68,
        particleCount: 72,
        particleSpeed: 295,
        ringCount: 5,
        ringMaxRadius: 142,
        announceInChat: true,
      };
  }
}

export function buyWearable(
  id: string,
  gems: number,
  ownedIds: readonly string[]
): { ok: boolean; error?: string; gems: number; ownedIds: string[]; item?: WearableItem } {
  const item = getWearable(id);
  if (!item) {
    return { ok: false, error: 'Item gear tidak ditemukan.', gems, ownedIds: [...ownedIds] };
  }
  if (ownedIds.includes(id)) {
    return { ok: false, error: `${item.name} sudah kamu miliki.`, gems, ownedIds: [...ownedIds], item };
  }
  if (gems < item.costGems) {
    return {
      ok: false,
      error: `Gems kurang! Butuh ${item.costGems.toLocaleString('id-ID')} Gems.`,
      gems,
      ownedIds: [...ownedIds],
      item,
    };
  }
  return {
    ok: true,
    gems: gems - item.costGems,
    ownedIds: [...ownedIds, id],
    item,
  };
}

export function formatWearableStatPills(stats?: WearableStats): string[] {
  if (!stats) return [];
  const list: string[] = [];
  if (stats.fishingLuck) list.push(`+${stats.fishingLuck} Luck`);
  if (stats.breakPower) list.push(`+${stats.breakPower} Break`);
  if (stats.gemBonusPct) list.push(`+${Math.round(stats.gemBonusPct * 100)}% Gems`);
  if (stats.jumpBonus) list.push(`+${Math.round(stats.jumpBonus * 100)}% Jump`);
  if (stats.speedBonus) list.push(`+${Math.round(stats.speedBonus * 100)}% Speed`);
  if (stats.hpRegenBonus) list.push(`+${stats.hpRegenBonus} HP/s`);
  return list;
}

export function mapBackIdToLegacyAccessory(
  backId: string | undefined
): 'none' | 'crown' | 'wings' | 'halo' {
  if (!backId) return 'none';
  if (backId === 'wing_halo') return 'halo';
  return 'wings';
}

export function sanitizeStoredWearables(raw: unknown): {
  owned: string[];
  equipped: EquippedGear;
} {
  const starterOwned = getStarterOwnedWearables();
  const ownedSet = new Set<string>(starterOwned);
  const equipped: EquippedGear = getStarterEquippedGear();

  if (raw && typeof raw === 'object') {
    const obj = raw as { owned?: unknown; equipped?: unknown };
    if (Array.isArray(obj.owned)) {
      for (const id of obj.owned) {
        if (typeof id === 'string' && WEARABLE_MAP.has(id)) {
          ownedSet.add(id);
        }
      }
    }
    if (obj.equipped && typeof obj.equipped === 'object') {
      const nextEq: EquippedGear = {};
      const validSlots: WearableSlot[] = ['hand', 'shirt', 'shoes', 'hat', 'hair', 'back', 'ances'];
      for (const slot of validSlots) {
        const val = (obj.equipped as Record<string, unknown>)[slot];
        if (typeof val === 'string' && ownedSet.has(val)) {
          const item = WEARABLE_MAP.get(val);
          if (item && item.slot === slot) {
            nextEq[slot] = val;
          }
        }
      }
      return { owned: Array.from(ownedSet), equipped: nextEq };
    }
  }

  return { owned: Array.from(ownedSet), equipped };
}
