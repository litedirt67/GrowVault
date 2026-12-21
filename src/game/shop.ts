import { getSeedIdForWearable } from '../assets/blocks/index';
import type { BlockDefinition } from '../assets/blocks/terrain/terrainBlocks';
import { addToBackpack, getItemCount, removeFromBackpack } from './inventory';
import { getWearable, type WearableItem } from './wearables';
import type { InventorySlot, SupporterTier } from './types';

export interface SupporterTierMeta {
  id: Exclude<SupporterTier, 'none'>;
  name: string;
  tag: string;
  costGems: number;
  trashRateLabel: string;
  accentColor: string;
  perks: readonly string[];
}

export const SUPPORTER_TIERS: readonly SupporterTierMeta[] = [
  {
    id: 'supporter',
    name: 'Supporter',
    tag: 'SUP',
    costGems: 1500,
    trashRateLabel: '25% Rarity (min 1 Gem/item)',
    accentColor: '#38BDF8',
    perks: [
      'Trash item non-lock menghasilkan Gems (+25% rarity)',
      'Badge [SUP] cyan eksklusif di chat & atas avatar',
      'Upgrade ke Super Supporter cukup bayar selisih (2.500 Gems)',
    ],
  },
  {
    id: 'super_supporter',
    name: 'Super Supporter',
    tag: 'SS',
    costGems: 4000,
    trashRateLabel: '50% Rarity (min 2 Gem/item)',
    accentColor: '#FDE047',
    perks: [
      'Nickname BESAR berkilau emas di atas karakter',
      'Trash item non-lock dapat Gems 2x lipat (+50% rarity)',
      'Badge [SS] emas eksklusif di chat & profil HUD',
    ],
  },
];

export function getSupporterUpgradeCost(
  current: SupporterTier,
  target: Exclude<SupporterTier, 'none'>
): number | null {
  if (current === 'super_supporter') return null;
  if (target === 'supporter') {
    return current === 'supporter' ? null : 1500;
  }
  return current === 'supporter' ? 2500 : 4000;
}

export function computeTrashGemRefund(
  block: BlockDefinition | undefined,
  amount: number,
  tier: SupporterTier
): number {
  if (tier === 'none' || !block || block.isLock || !Number.isFinite(amount) || amount <= 0) {
    return 0;
  }
  const qty = Math.floor(amount);
  if (qty <= 0) return 0;
  const rarity = Math.max(1, block.rarity || 1);
  const perItem =
    tier === 'super_supporter'
      ? Math.max(2, Math.round(rarity * 0.5))
      : Math.max(1, Math.round(rarity * 0.25));
  return perItem * qty;
}

export function getGearSeedPrice(wearable: WearableItem): number {
  if (wearable.costGems <= 0) return 45;
  return Math.max(45, Math.round(wearable.costGems * 0.65));
}

export interface GearSeedPurchaseResult {
  ok: boolean;
  reason?: string;
  gems: number;
  backpack: InventorySlot[];
  seedId?: number;
  wearable?: WearableItem;
  costGems?: number;
}

export function buyGearSeed(
  wearableId: string,
  currentGems: number,
  backpack: InventorySlot[],
  quantity = 1
): GearSeedPurchaseResult {
  const wearable = getWearable(wearableId);
  const seedId = getSeedIdForWearable(wearableId);
  if (!wearable || !seedId) {
    return { ok: false, reason: 'Seed gear tidak ditemukan.', gems: currentGems, backpack };
  }
  const qty = Math.max(1, Math.min(200, Math.floor(quantity || 1)));
  const unitPrice = getGearSeedPrice(wearable);
  const totalCost = unitPrice * qty;
  if (currentGems < totalCost) {
    return {
      ok: false,
      reason: `Gems tidak cukup (butuh ${totalCost.toLocaleString('id-ID')}, saldo ${currentGems.toLocaleString('id-ID')}).`,
      gems: currentGems,
      backpack,
    };
  }
  const nextBag = addToBackpack(backpack, seedId, qty).slots;
  return {
    ok: true,
    gems: currentGems - totalCost,
    backpack: nextBag,
    seedId,
    wearable,
    costGems: totalCost,
  };
}

export interface ShopItemGrant {
  blockId: number;
  count: number;
}

export interface ShopOffer {
  id: string;
  name: string;
  category: 'packs' | 'locks' | 'luxury';
  costGems: number;
  iconBlockId: number;
  description: string;
  grants: readonly ShopItemGrant[];
}

export const SHOP_OFFERS: readonly ShopOffer[] = [
  {
    id: 'farmer_pack',
    name: 'Farmer Pack',
    category: 'packs',
    costGems: 120,
    iconBlockId: 32,
    description: 'Paket mulai farming gem cepat dengan Gem Sapling & platform satu arah.',
    grants: [
      { blockId: 32, count: 10 },
      { blockId: 30, count: 16 },
      { blockId: 8, count: 8 },
    ],
  },
  {
    id: 'builder_pack',
    name: 'Builder Pack',
    category: 'packs',
    costGems: 140,
    iconBlockId: 11,
    description: 'Material bangunan lengkap beserta kaca jendela dan obor dinding.',
    grants: [
      { blockId: 11, count: 24 },
      { blockId: 12, count: 20 },
      { blockId: 13, count: 12 },
      { blockId: 53, count: 4 },
    ],
  },
  {
    id: 'single_wl',
    name: 'World Lock',
    category: 'locks',
    costGems: 150,
    iconBlockId: 23,
    description: 'Kunci emas ikonik untuk mengklaim dan melindungi seluruh world.',
    grants: [{ blockId: 23, count: 1 }],
  },
  {
    id: 'lock_bundle',
    name: 'Security Lock Trio',
    category: 'locks',
    costGems: 210,
    iconBlockId: 22,
    description: 'Koleksi Small, Big, dan Huge Lock untuk mengamankan zona koleksi.',
    grants: [
      { blockId: 20, count: 3 },
      { blockId: 21, count: 2 },
      { blockId: 22, count: 1 },
    ],
  },
  {
    id: 'weather_pack',
    name: 'Weather & Portal Kit',
    category: 'luxury',
    costGems: 190,
    iconBlockId: 56,
    description: 'Ubah langit world dengan Wrench [E] dan pasang gerbang Warp Portal.',
    grants: [
      { blockId: 56, count: 1 },
      { blockId: 57, count: 1 },
      { blockId: 35, count: 3 },
    ],
  },
  {
    id: 'luxury_pack',
    name: 'Trade Hub Luxury Pack',
    category: 'luxury',
    costGems: 280,
    iconBlockId: 51,
    description: 'Lampu Chandelier farmable, Vending Machine, Treasure Chest & Trophy.',
    grants: [
      { blockId: 51, count: 2 },
      { blockId: 50, count: 1 },
      { blockId: 52, count: 1 },
      { blockId: 54, count: 1 },
    ],
  },
  {
    id: 'farmable_seed_pack',
    name: 'Rare Farmable Seed Pack',
    category: 'packs',
    costGems: 175,
    iconBlockId: 1076,
    description: 'Benih farmable favorit Growtopia: Laser Grid, Pepper Tree, Fish Tank & Chandelier.',
    grants: [
      { blockId: 1076, count: 6 },
      { blockId: 1077, count: 8 },
      { blockId: 1078, count: 6 },
      { blockId: 1051, count: 2 },
    ],
  },
  {
    id: 'door_security_kit',
    name: 'Doors & Area Lock Kit',
    category: 'locks',
    costGems: 165,
    iconBlockId: 90,
    description: 'Pintu Golden, VIP, Dungeon + Builder Lock & Signal Jammer anti-spam.',
    grants: [
      { blockId: 90, count: 2 },
      { blockId: 91, count: 2 },
      { blockId: 85, count: 4 },
      { blockId: 61, count: 1 },
      { blockId: 63, count: 1 },
    ],
  },
  {
    id: 'bfg_tech_pack',
    name: 'Magplant 5000 & Lab Pack',
    category: 'luxury',
    costGems: 420,
    iconBlockId: 5638,
    description: 'Paket BFG Growtopia: Magplant 5000 (#5638), Science Station, Growscan 9000 & Donation Box.',
    grants: [
      { blockId: 5638, count: 1 },
      { blockId: 142, count: 3 },
      { blockId: 149, count: 1 },
      { blockId: 144, count: 2 },
    ],
  },
  {
    id: 'gaut_farm_pack',
    name: 'GAUT Farming Pack',
    category: 'luxury',
    costGems: 320,
    iconBlockId: 147,
    description: "Paket GAUT lengkap: Gaia's Beacon (#147 khusus Seed) & Unstable Tesseract (#148 khusus Block).",
    grants: [
      { blockId: 147, count: 1 },
      { blockId: 148, count: 1 },
    ],
  },
  {
    id: 'party_game_pack',
    name: 'Dice & Music Pack',
    category: 'packs',
    costGems: 155,
    iconBlockId: 150,
    description: 'Blok interaktif: Dice Block (1–6), Roulette Wheel (0–36), Piano Note & Heart Monitor.',
    grants: [
      { blockId: 150, count: 4 },
      { blockId: 151, count: 2 },
      { blockId: 152, count: 8 },
      { blockId: 154, count: 2 },
    ],
  },
  {
    id: 'harvest_tree_pack',
    name: 'Harvest Orchard Pack',
    category: 'packs',
    costGems: 160,
    iconBlockId: 1205,
    description: 'Paket benih kebun V4.0: Pumpkin, Watermelon, Sunflower, Wheat & Golden Apple Seed.',
    grants: [
      { blockId: 1205, count: 6 },
      { blockId: 1206, count: 6 },
      { blockId: 1201, count: 8 },
      { blockId: 1203, count: 10 },
      { blockId: 1207, count: 2 },
    ],
  },
  {
    id: 'gem_ore_pack',
    name: 'Crystal & Ore Miner Pack',
    category: 'packs',
    costGems: 220,
    iconBlockId: 172,
    description: 'Koleksi bijih farmable berkilau: Topaz, Ruby, Sapphire & Amethyst Ore + Glowrock.',
    grants: [
      { blockId: 171, count: 6 },
      { blockId: 172, count: 5 },
      { blockId: 173, count: 4 },
      { blockId: 174, count: 3 },
      { blockId: 176, count: 8 },
    ],
  },
  {
    id: 'home_deco_pack',
    name: 'City & Home Deco Pack',
    category: 'packs',
    costGems: 185,
    iconBlockId: 187,
    description: 'Perabot klasik Growtopia: Toilet, Bathtub, Campfire, Oven, Arcade Machine & Disco Ball.',
    grants: [
      { blockId: 177, count: 2 },
      { blockId: 178, count: 1 },
      { blockId: 182, count: 3 },
      { blockId: 184, count: 1 },
      { blockId: 187, count: 2 },
      { blockId: 191, count: 1 },
    ],
  },
  {
    id: 'dragon_royal_pack',
    name: 'Royal Dragon Palace Pack',
    category: 'luxury',
    costGems: 480,
    iconBlockId: 196,
    description: 'Set istana sultan: Dragon Gate, Royal Throne, Golden Chandelier, Fountain & Starfruit Seed!',
    grants: [
      { blockId: 196, count: 2 },
      { blockId: 193, count: 2 },
      { blockId: 192, count: 2 },
      { blockId: 195, count: 1 },
      { blockId: 1208, count: 3 },
    ],
  },
  {
    id: 'ruby_lock_offer',
    name: 'Ruby World Lock',
    category: 'locks',
    costGems: 320,
    iconBlockId: 197,
    description: 'Kunci world permata ruby merah menyala untuk melindungi seluruh world dengan gaya!',
    grants: [{ blockId: 197, count: 1 }],
  },
  // V5.0 Classic Growtopia Store Packs
  {
    id: 'music_producer_pack',
    name: 'Music World Producer Pack',
    category: 'packs',
    costGems: 210,
    iconBlockId: 289,
    description: 'Lengkap untuk bikin lagu! Jukebox, Drum Kit, Electric Guitar, Boombox & Note Blocks.',
    grants: [
      { blockId: 289, count: 1 },
      { blockId: 290, count: 1 },
      { blockId: 291, count: 1 },
      { blockId: 288, count: 1 },
      { blockId: 292, count: 6 },
      { blockId: 293, count: 6 },
      { blockId: 294, count: 6 },
    ],
  },
  {
    id: 'surgery_lab_pack',
    name: 'Hospital & Surgery Pack',
    category: 'luxury',
    costGems: 360,
    iconBlockId: 295,
    description: 'Kit rumah sakit & lab Growtopia: Operating Table, Auto-Surgeon, Geiger Charger & Chemical Lab.',
    grants: [
      { blockId: 295, count: 2 },
      { blockId: 296, count: 1 },
      { blockId: 297, count: 2 },
      { blockId: 298, count: 2 },
    ],
  },
  {
    id: 'city_street_pack',
    name: 'City & Town Builder Pack',
    category: 'packs',
    costGems: 170,
    iconBlockId: 271,
    description: 'Bangun kota hidup: Street Lamp, Traffic Light, Fire Hydrant, Park Bench & Shingle Roofs.',
    grants: [
      { blockId: 271, count: 6 },
      { blockId: 272, count: 2 },
      { blockId: 273, count: 3 },
      { blockId: 274, count: 4 },
      { blockId: 263, count: 16 },
      { blockId: 264, count: 16 },
    ],
  },
  {
    id: 'home_furniture_pack',
    name: 'Cozy Home & Kitchen Pack',
    category: 'packs',
    costGems: 195,
    iconBlockId: 276,
    description: 'Isi rumah lengkap: Red Sofa, Royal Bed, Table, Bookshelf, Clock, Fridge, TV & Coffee Maker.',
    grants: [
      { blockId: 276, count: 2 },
      { blockId: 277, count: 1 },
      { blockId: 279, count: 2 },
      { blockId: 280, count: 4 },
      { blockId: 281, count: 1 },
      { blockId: 284, count: 1 },
      { blockId: 287, count: 1 },
      { blockId: 286, count: 1 },
    ],
  },
  {
    id: 'parkour_race_pack',
    name: 'Parkour & Steam Race Kit',
    category: 'packs',
    costGems: 205,
    iconBlockId: 308,
    description: 'Rancang arena parkour: Checkpoint Flag, Finish Line, Timer, Bumper Pad, Conveyor & Spikes.',
    grants: [
      { blockId: 308, count: 4 },
      { blockId: 309, count: 2 },
      { blockId: 310, count: 1 },
      { blockId: 311, count: 6 },
      { blockId: 314, count: 8 },
      { blockId: 315, count: 8 },
      { blockId: 313, count: 6 },
    ],
  },
  {
    id: 'pirate_treasure_pack',
    name: 'Pirate Cove Adventure Pack',
    category: 'luxury',
    costGems: 340,
    iconBlockId: 316,
    description: 'Set bajak laut klasik: Pirate Cannon, Gold Treasure Pile, Oak Barrel, Crate & Hull BG.',
    grants: [
      { blockId: 316, count: 2 },
      { blockId: 317, count: 4 },
      { blockId: 318, count: 8 },
      { blockId: 319, count: 8 },
      { blockId: 381, count: 24 },
      { blockId: 301, count: 2 },
    ],
  },
  {
    id: 'mega_seed_orchard',
    name: 'Mega Fruit & Crop Seed Box',
    category: 'packs',
    costGems: 185,
    iconBlockId: 1351,
    description: 'Benih buah & farmable lebat: Pineapple, Strawberry, Grape, Ghost Pepper, Honeycomb & Shroom!',
    grants: [
      { blockId: 1351, count: 6 },
      { blockId: 1347, count: 8 },
      { blockId: 1353, count: 6 },
      { blockId: 1367, count: 4 },
      { blockId: 1362, count: 4 },
      { blockId: 1364, count: 6 },
    ],
  },
  {
    id: 'stained_wallpaper_pack',
    name: 'Cathedral & Galaxy BG Pack',
    category: 'packs',
    costGems: 165,
    iconBlockId: 400,
    description: 'Koleksi latar mewah: Stained Glass (Red/Blue/Gold), Starry Galaxy, Royal Tapestry & Sakura BG.',
    grants: [
      { blockId: 400, count: 12 },
      { blockId: 401, count: 12 },
      { blockId: 402, count: 12 },
      { blockId: 386, count: 16 },
      { blockId: 379, count: 16 },
      { blockId: 384, count: 16 },
    ],
  },
  {
    id: 'super_ore_vault_pack',
    name: 'Mythril & Uranium Ore Pack',
    category: 'luxury',
    costGems: 390,
    iconBlockId: 245,
    description: 'Bijih farmable langka: Silver, Platinum, Titanium, Mythril, Uranium, Opal & Void Stone!',
    grants: [
      { blockId: 242, count: 6 },
      { blockId: 243, count: 5 },
      { blockId: 244, count: 4 },
      { blockId: 245, count: 4 },
      { blockId: 247, count: 3 },
      { blockId: 249, count: 3 },
      { blockId: 254, count: 2 },
    ],
  },
  {
    id: 'crystal_lock_offer',
    name: 'Crystal World Lock',
    category: 'locks',
    costGems: 450,
    iconBlockId: 325,
    description: 'World Lock kristal biru berkilau bening yang melindungi seluruh world!',
    grants: [{ blockId: 325, count: 1 }],
  },
  {
    id: 'obsidian_lock_offer',
    name: 'Obsidian World Lock',
    category: 'locks',
    costGems: 620,
    iconBlockId: 326,
    description: 'World Lock obsidian gelap berinti ungu eksklusif kelas sultan.',
    grants: [{ blockId: 326, count: 1 }],
  },
  {
    id: 'golden_gem_lock_offer',
    name: 'Golden Gem Lock (GGL)',
    category: 'locks',
    costGems: 1850,
    iconBlockId: 327,
    description: 'Puncak prestise sultan GrowVault! Golden Gem Lock berkilau emas legendaris.',
    grants: [{ blockId: 327, count: 1 }],
  },
];

export interface ShopPurchaseResult {
  ok: boolean;
  reason?: string;
  gems: number;
  backpack: InventorySlot[];
  offer?: ShopOffer;
}

export function buyShopOffer(
  offerId: string,
  currentGems: number,
  backpack: InventorySlot[]
): ShopPurchaseResult {
  const offer = SHOP_OFFERS.find((o) => o.id === offerId);
  if (!offer) {
    return { ok: false, reason: 'Item toko tidak ditemukan.', gems: currentGems, backpack };
  }
  if (currentGems < offer.costGems) {
    return {
      ok: false,
      reason: `Gems tidak cukup (butuh ${offer.costGems}, saldo ${currentGems}).`,
      gems: currentGems,
      backpack,
    };
  }
  let nextBag = backpack;
  for (const g of offer.grants) {
    nextBag = addToBackpack(nextBag, g.blockId, g.count).slots;
  }
  return {
    ok: true,
    gems: currentGems - offer.costGems,
    backpack: nextBag,
    offer,
  };
}

export type LockConversionKind = 'wl_to_dl' | 'dl_to_wl' | 'dl_to_bgl' | 'bgl_to_dl';

export interface LockConversionResult {
  ok: boolean;
  message: string;
  backpack: InventorySlot[];
}

export function convertLockCurrency(
  kind: LockConversionKind,
  backpack: InventorySlot[]
): LockConversionResult {
  switch (kind) {
    case 'wl_to_dl': {
      if (getItemCount(backpack, 23) < 100) {
        return { ok: false, message: 'Butuh minimal 100 World Lock untuk konversi ke 1 Diamond Lock.', backpack };
      }
      const removed = removeFromBackpack(backpack, 23, 100);
      return {
        ok: true,
        message: 'Berhasil menukar 100 World Lock → 1 Diamond Lock!',
        backpack: addToBackpack(removed.slots, 24, 1).slots,
      };
    }
    case 'dl_to_wl': {
      if (getItemCount(backpack, 24) < 1) {
        return { ok: false, message: 'Butuh minimal 1 Diamond Lock untuk dipecah ke 100 World Lock.', backpack };
      }
      const removed = removeFromBackpack(backpack, 24, 1);
      return {
        ok: true,
        message: 'Berhasil memecah 1 Diamond Lock → 100 World Lock!',
        backpack: addToBackpack(removed.slots, 23, 100).slots,
      };
    }
    case 'dl_to_bgl': {
      if (getItemCount(backpack, 24) < 100) {
        return { ok: false, message: 'Butuh minimal 100 Diamond Lock untuk konversi ke 1 Blue Gem Lock.', backpack };
      }
      const removed = removeFromBackpack(backpack, 24, 100);
      return {
        ok: true,
        message: 'Berhasil menukar 100 Diamond Lock → 1 Blue Gem Lock (BGL)!',
        backpack: addToBackpack(removed.slots, 7188, 1).slots,
      };
    }
    case 'bgl_to_dl': {
      if (getItemCount(backpack, 7188) < 1) {
        return { ok: false, message: 'Butuh minimal 1 Blue Gem Lock untuk dipecah ke 100 Diamond Lock.', backpack };
      }
      const removed = removeFromBackpack(backpack, 7188, 1);
      return {
        ok: true,
        message: 'Berhasil memecah 1 Blue Gem Lock → 100 Diamond Lock!',
        backpack: addToBackpack(removed.slots, 24, 100).slots,
      };
    }
  }
}

export interface AvatarColorPreset {
  id: string;
  label: string;
  hex: string;
}

export const AVATAR_COLOR_PRESETS: readonly AvatarColorPreset[] = [
  { id: 'cobalt', label: 'Cobalt', hex: '#2563EB' },
  { id: 'emerald', label: 'Emerald', hex: '#059669' },
  { id: 'amber', label: 'Amber', hex: '#D97706' },
  { id: 'crimson', label: 'Crimson', hex: '#DC2626' },
  { id: 'violet', label: 'Violet', hex: '#7C3AED' },
  { id: 'slate', label: 'Obsidian', hex: '#334155' },
];

export type AvatarAccessory = 'none' | 'angel_wings' | 'gold_wings' | 'emerald_halo';

export interface PasswordStrengthInfo {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  color: string;
  hint: string;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthInfo {
  if (!password) {
    return { score: 0, label: 'Kosong', color: '#64748B', hint: 'Minimal 8 karakter dengan huruf dan angka.' };
  }
  let pts = 0;
  if (password.length >= 8) pts++;
  if (password.length >= 12) pts++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) pts++;
  if (/[0-9]/.test(password)) pts++;
  if (/[^a-zA-Z0-9]/.test(password)) pts++;

  if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      score: 1,
      label: 'Lemah',
      color: '#F87171',
      hint: 'Tambahkan huruf & angka (minimal 8 karakter).',
    };
  }
  if (pts <= 2) {
    return {
      score: 2,
      label: 'Cukup',
      color: '#FBBF24',
      hint: 'Tambahkan huruf besar atau simbol agar lebih aman.',
    };
  }
  if (pts === 3 || pts === 4) {
    return {
      score: 3,
      label: 'Kuat',
      color: '#34D399',
      hint: 'Bagus! Siap melindungi akun dari brute force.',
    };
  }
  return {
    score: 4,
    label: 'Sangat Kuat',
    color: '#38BDF8',
    hint: 'Entropi tinggi dengan kombinasi lengkap.',
  };
}
