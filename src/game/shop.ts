import { addToBackpack, getItemCount, removeFromBackpack } from './inventory';
import type { InventorySlot } from './types';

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
    name: 'Magplant & Lab Pack',
    category: 'luxury',
    costGems: 420,
    iconBlockId: 146,
    description: 'Paket pro Growtopia: Magplant 5000, Science Station, Growscan 9000 & Donation Box.',
    grants: [
      { blockId: 146, count: 1 },
      { blockId: 142, count: 3 },
      { blockId: 149, count: 1 },
      { blockId: 144, count: 2 },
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
        backpack: addToBackpack(removed.slots, 55, 1).slots,
      };
    }
    case 'bgl_to_dl': {
      if (getItemCount(backpack, 55) < 1) {
        return { ok: false, message: 'Butuh minimal 1 Blue Gem Lock untuk dipecah ke 100 Diamond Lock.', backpack };
      }
      const removed = removeFromBackpack(backpack, 55, 1);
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
