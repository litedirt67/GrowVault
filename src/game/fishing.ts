import { getItemRarityStyle, type RarityTier } from './rarity';
import type { SoundName } from '../assets/audio/soundEngine';

export interface FishCatch {
  id: string;
  name: string;
  rarity: number;
  weightMin: number;
  weightMax: number;
  gemsReward: number;
  bonusBlockId?: number;
  bonusBlockCount?: number;
  accentColor: string;
  description: string;
}

export interface ActiveFishingState {
  tileX: number;
  tileY: number;
  castTime: number;
  strikeTime: number; // when fish bites
  expiryTime: number; // bite window closes
  state: 'waiting' | 'bite' | 'hooked' | 'missed';
  fish: FishCatch;
}

export interface FishCatchEffect {
  tier: RarityTier;
  soundName: SoundName;
  headline: string;
  flashColor: string;
  flashAlpha: number;
  flashDecay: number;
  trauma: number;
  hitstop: number;
  particleCount: number;
  particleSpeed: number;
  particleColors: readonly string[];
  ringCount: number;
  ringMaxRadius: number;
  ringColor: string;
  bannerDurationMs: number;
  sparkles: number;
  dramaticRays: boolean;
  auraDurationSec: number;
  lightningBolts: number;
  fishScale: number;
  hoverDurationSec: number;
  vignetteAlpha: number;
  globalAnnounce: boolean;
}

export const FISH_CATALOG: readonly FishCatch[] = [
  // Common (rarity <= 10)
  {
    id: 'sardine',
    name: 'Sardine',
    rarity: 6,
    weightMin: 0.6,
    weightMax: 2.2,
    gemsReward: 15,
    accentColor: '#94A3B8',
    description: 'Ikan kecil perak yang lincah di perairan dangkal.',
  },
  {
    id: 'minnow',
    name: 'Silver Minnow',
    rarity: 9,
    weightMin: 0.4,
    weightMax: 1.5,
    gemsReward: 20,
    accentColor: '#CBD5E1',
    description: 'Ikan sungai mini yang sering menyambar umpan cepat.',
  },
  // Uncommon (11..25)
  {
    id: 'clownfish',
    name: 'Clownfish',
    rarity: 16,
    weightMin: 1.5,
    weightMax: 4.8,
    gemsReward: 38,
    accentColor: '#4ADE80',
    description: 'Ikan badut oranye belang putih khas terumbu karang.',
  },
  {
    id: 'coral_cluster',
    name: 'Coral Reef Perch',
    rarity: 22,
    weightMin: 1.2,
    weightMax: 3.6,
    gemsReward: 65,
    accentColor: '#22C55E',
    description: 'Ikan karang segar berbonus Gems tambahan.',
  },
  // Rare (26..50)
  {
    id: 'catfish',
    name: 'Whiskered Catfish',
    rarity: 30,
    weightMin: 4.5,
    weightMax: 14.0,
    gemsReward: 75,
    accentColor: '#38BDF8',
    description: 'Lele berkumis tebal yang suka bersembunyi di dasar gua berair.',
  },
  {
    id: 'salmon',
    name: 'River Salmon',
    rarity: 40,
    weightMin: 6.0,
    weightMax: 20.0,
    gemsReward: 120,
    accentColor: '#0EA5E9',
    description: 'Ikan salmon merah segar dengan stamina tarikan kuat!',
  },
  {
    id: 'old_boot',
    name: 'Old Treasure Boot',
    rarity: 44,
    weightMin: 2.0,
    weightMax: 4.5,
    gemsReward: 95,
    accentColor: '#38BDF8',
    description: 'Sepatu kulit klasik pemancing yang berisi serpihan permata!',
  },
  // Epic (51..75)
  {
    id: 'golden_bass',
    name: 'Golden Bass',
    rarity: 60,
    weightMin: 12.0,
    weightMax: 34.0,
    gemsReward: 340,
    accentColor: '#C084FC',
    description: 'Ikan kakap emas bersisik berkilau dengan bonus Gems besar!',
  },
  {
    id: 'pearl_oyster',
    name: 'Giant Pearl Oyster',
    rarity: 72,
    weightMin: 8.0,
    weightMax: 18.0,
    gemsReward: 450,
    accentColor: '#A855F7',
    description: 'Kerang mutiara raksasa berisi tumpukan Gems murni!',
  },
  // Legendary (76..95)
  {
    id: 'electric_eel',
    name: 'Neon Electric Eel',
    rarity: 84,
    weightMin: 14.0,
    weightMax: 42.0,
    gemsReward: 880,
    accentColor: '#FBBF24',
    description: 'Belut listrik beraura neon yang menyetrum tajam dengan hadiah Gems melimpah!',
  },
  {
    id: 'great_shark',
    name: 'Golden Hammerhead',
    rarity: 92,
    weightMin: 48.0,
    weightMax: 140.0,
    gemsReward: 1350,
    accentColor: '#F59E0B',
    description: 'Hiu martil emas ganas! Tarikannya menggetarkan seluruh layar!',
  },
  // Mythic (> 95)
  {
    id: 'diamond_fish',
    name: 'Mythic Diamond Fish',
    rarity: 98,
    weightMin: 25.0,
    weightMax: 88.0,
    gemsReward: 3200,
    accentColor: '#F472B6',
    description: 'Ikan berlian legendaris GrowVault! Berhadiah jackpot Gems murni!',
  },
  {
    id: 'cosmic_whale',
    name: 'Astral Leviathan',
    rarity: 99,
    weightMin: 120.0,
    weightMax: 299.9,
    gemsReward: 5200,
    accentColor: '#EC4899',
    description: 'Monster laut kosmik super langka dengan jackpot Gems tertinggi!',
  },
];

export function getFishCatchEffect(rarity: number): FishCatchEffect {
  const style = getItemRarityStyle(rarity);
  switch (style.tier) {
    case 'common':
      return {
        tier: 'common',
        soundName: 'catch_common',
        headline: 'TANGKAPAN',
        flashColor: '#BAE6FD',
        flashAlpha: 0.08,
        flashDecay: 1.8,
        trauma: 0.12,
        hitstop: 0,
        particleCount: 14,
        particleSpeed: 115,
        particleColors: ['#BAE6FD', '#E2E8F0', '#38BDF8'],
        ringCount: 1,
        ringMaxRadius: 38,
        ringColor: '#94A3B8',
        bannerDurationMs: 2600,
        sparkles: 1,
        dramaticRays: false,
        auraDurationSec: 1.4,
        lightningBolts: 0,
        fishScale: 1.35,
        hoverDurationSec: 0.75,
        vignetteAlpha: 0,
        globalAnnounce: false,
      };
    case 'uncommon':
      return {
        tier: 'uncommon',
        soundName: 'catch_uncommon',
        headline: 'TANGKAPAN BAGUS!',
        flashColor: '#86EFAC',
        flashAlpha: 0.16,
        flashDecay: 1.5,
        trauma: 0.2,
        hitstop: 0.018,
        particleCount: 22,
        particleSpeed: 150,
        particleColors: ['#4ADE80', '#86EFAC', '#67E8F9'],
        ringCount: 2,
        ringMaxRadius: 54,
        ringColor: '#22C55E',
        bannerDurationMs: 3100,
        sparkles: 2,
        dramaticRays: false,
        auraDurationSec: 2.2,
        lightningBolts: 0,
        fishScale: 1.55,
        hoverDurationSec: 0.95,
        vignetteAlpha: 0.08,
        globalAnnounce: false,
      };
    case 'rare':
      return {
        tier: 'rare',
        soundName: 'catch_rare',
        headline: 'IKAN LANGKA!',
        flashColor: '#38BDF8',
        flashAlpha: 0.25,
        flashDecay: 1.2,
        trauma: 0.34,
        hitstop: 0.035,
        particleCount: 34,
        particleSpeed: 185,
        particleColors: ['#38BDF8', '#7DD3FC', '#FEF08A', '#FFFFFF'],
        ringCount: 3,
        ringMaxRadius: 76,
        ringColor: '#0EA5E9',
        bannerDurationMs: 3700,
        sparkles: 3,
        dramaticRays: true,
        auraDurationSec: 3.4,
        lightningBolts: 1,
        fishScale: 1.8,
        hoverDurationSec: 1.25,
        vignetteAlpha: 0.18,
        globalAnnounce: false,
      };
    case 'epic':
      return {
        tier: 'epic',
        soundName: 'catch_epic',
        headline: 'EPIC CATCH!!',
        flashColor: '#C084FC',
        flashAlpha: 0.36,
        flashDecay: 0.9,
        trauma: 0.54,
        hitstop: 0.06,
        particleCount: 52,
        particleSpeed: 235,
        particleColors: ['#C084FC', '#A855F7', '#FDE047', '#E0F2FE'],
        ringCount: 4,
        ringMaxRadius: 112,
        ringColor: '#A855F7',
        bannerDurationMs: 4400,
        sparkles: 4,
        dramaticRays: true,
        auraDurationSec: 5.5,
        lightningBolts: 2,
        fishScale: 2.15,
        hoverDurationSec: 1.65,
        vignetteAlpha: 0.34,
        globalAnnounce: false,
      };
    case 'legendary':
      return {
        tier: 'legendary',
        soundName: 'catch_legendary',
        headline: 'LEGENDARY CATCH!!!',
        flashColor: '#FDE047',
        flashAlpha: 0.52,
        flashDecay: 0.65,
        trauma: 0.78,
        hitstop: 0.095,
        particleCount: 78,
        particleSpeed: 290,
        particleColors: ['#FDE047', '#F59E0B', '#FFFBEB', '#FB923C', '#38BDF8'],
        ringCount: 5,
        ringMaxRadius: 162,
        ringColor: '#F59E0B',
        bannerDurationMs: 5600,
        sparkles: 5,
        dramaticRays: true,
        auraDurationSec: 9.0,
        lightningBolts: 4,
        fishScale: 2.6,
        hoverDurationSec: 2.15,
        vignetteAlpha: 0.5,
        globalAnnounce: true,
      };
    case 'mythic':
      return {
        tier: 'mythic',
        soundName: 'catch_mythic',
        headline: 'MYTHIC JACKPOT!!!',
        flashColor: '#F472B6',
        flashAlpha: 0.68,
        flashDecay: 0.48,
        trauma: 1.0,
        hitstop: 0.135,
        particleCount: 112,
        particleSpeed: 360,
        particleColors: ['#EC4899', '#F472B6', '#FDE047', '#38BDF8', '#A855F7', '#FFFFFF'],
        ringCount: 6,
        ringMaxRadius: 220,
        ringColor: '#EC4899',
        bannerDurationMs: 6800,
        sparkles: 6,
        dramaticRays: true,
        auraDurationSec: 12.5,
        lightningBolts: 6,
        fishScale: 3.05,
        hoverDurationSec: 2.65,
        vignetteAlpha: 0.62,
        globalAnnounce: true,
      };
  }
}

export function rollFishCatch(luckBonus = 0): { fish: FishCatch; weight: number } {
  const safeLuck = Math.max(0, Math.min(40, Number.isFinite(luckBonus) ? luckBonus : 0));
  const roll = Math.min(99.9, Math.random() * 100 + safeLuck * 0.45);
  let pool: FishCatch[];
  if (roll > 96.5) {
    // 3.5% Mythic
    pool = FISH_CATALOG.filter((f) => f.rarity > 95);
  } else if (roll > 87) {
    // 9.5% Legendary
    pool = FISH_CATALOG.filter((f) => f.rarity > 75 && f.rarity <= 95);
  } else if (roll > 72) {
    // 15% Epic
    pool = FISH_CATALOG.filter((f) => f.rarity > 50 && f.rarity <= 75);
  } else if (roll > 48) {
    // 24% Rare
    pool = FISH_CATALOG.filter((f) => f.rarity > 25 && f.rarity <= 50);
  } else if (roll > 24) {
    // 24% Uncommon
    pool = FISH_CATALOG.filter((f) => f.rarity > 10 && f.rarity <= 25);
  } else {
    // 24% Common
    pool = FISH_CATALOG.filter((f) => f.rarity <= 10);
  }
  const fish = pool[Math.floor(Math.random() * pool.length)] ?? FISH_CATALOG[0];
  const weight = Number(
    (fish.weightMin + Math.random() * (fish.weightMax - fish.weightMin)).toFixed(1)
  );
  return { fish, weight };
}
