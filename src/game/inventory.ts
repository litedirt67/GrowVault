import { getBlock, SPLICE_RECIPES, type BlockFolder } from '../assets/blocks/index';
import type { InventorySlot, StorageSlot } from './types';

export const MAX_BACKPACK_SLOTS = 64;
export const MAX_STACK_BACKPACK = 200;
export const MAX_STACK_VAULT = 9999;

export type InventorySortMode = 'folder' | 'rarity' | 'count' | 'name';

export function createStarterBackpack(): InventorySlot[] {
  return [
    { blockId: 1, count: 64 }, // Dirt
    { blockId: 2, count: 32 }, // Grass
    { blockId: 10, count: 48 }, // Wood Planks
    { blockId: 11, count: 24 }, // Red Brick
    { blockId: 30, count: 32 }, // Wood Platform
    { blockId: 32, count: 12 }, // Gem Sapling
    { blockId: 23, count: 3 }, // World Lock
    { blockId: 20, count: 3 }, // Small Lock (10 tiles)
    { blockId: 21, count: 1 }, // Big Lock (48 tiles)
    { blockId: 41, count: 36 }, // Cedar Wall
    { blockId: 13, count: 16 }, // Glass Pane
    { blockId: 16, count: 4 }, // White Door
    { blockId: 86, count: 2 }, // Wooden Door
    { blockId: 85, count: 2 }, // Dungeon Door
    { blockId: 1001, count: 12 }, // Dirt Seed (splice w/ Rock -> Grass, Lava -> Wood!)
    { blockId: 1003, count: 8 }, // Cave Rock Seed
    { blockId: 1034, count: 6 }, // Lava Seed
    { blockId: 1077, count: 4 }, // Pepper Tree Seed
    { blockId: 1010, count: 3 }, // Wood Planks Seed
    { blockId: 33, count: 10 }, // Glow Mushroom
    { blockId: 37, count: 6 }, // Pinball Bumper
    { blockId: 19, count: 2 }, // Display Box Showcase
    { blockId: 36, count: 16 }, // Water (mancing pakai Rod [R]!)
  ];
}

export function createStarterVaultStorage(): StorageSlot[] {
  return [
    { blockId: 3, folder: 'terrain', count: 180 },
    { blockId: 5, folder: 'terrain', count: 120 },
    { blockId: 6, folder: 'terrain', count: 80 },
    { blockId: 12, folder: 'buildings', count: 96 },
    { blockId: 14, folder: 'buildings', count: 64 },
    { blockId: 19, folder: 'buildings', count: 8 },
    { blockId: 76, folder: 'buildings', count: 16 }, // Laser Grid
    { blockId: 77, folder: 'buildings', count: 24 }, // Pepper Tree Block
    { blockId: 78, folder: 'buildings', count: 12 }, // Fish Tank
    { blockId: 87, folder: 'buildings', count: 4 }, // Steel Door
    { blockId: 90, folder: 'buildings', count: 2 }, // Golden Door
    { blockId: 92, folder: 'buildings', count: 2 }, // ATM Machine
    { blockId: 20, folder: 'locks', count: 12 },
    { blockId: 21, folder: 'locks', count: 5 },
    { blockId: 22, folder: 'locks', count: 2 },
    { blockId: 23, folder: 'locks', count: 10 },
    { blockId: 61, folder: 'locks', count: 2 }, // Builder's Lock
    { blockId: 63, folder: 'locks', count: 1 }, // Signal Jammer
    { blockId: 31, folder: 'nature', count: 140 },
    { blockId: 35, folder: 'nature', count: 20 },
    { blockId: 115, folder: 'nature', count: 12 }, // Rainbow Block
    { blockId: 40, folder: 'backgrounds', count: 240 },
    { blockId: 43, folder: 'backgrounds', count: 60 },
    { blockId: 45, folder: 'backgrounds', count: 48 },
    { blockId: 5638, folder: 'buildings', count: 2 }, // Magplant 5000
    { blockId: 147, folder: 'buildings', count: 1 }, // Gaia's Beacon (GAUT)
    { blockId: 148, folder: 'buildings', count: 1 }, // Unstable Tesseract (GAUT)
    { blockId: 1010, folder: 'buildings', count: 10 }, // Wood Planks Seed
    { blockId: 1011, folder: 'buildings', count: 8 }, // Red Brick Seed
    { blockId: 1078, folder: 'buildings', count: 6 }, // Fish Tank Seed
  ];
}

export function getItemCount(slots: readonly InventorySlot[], blockId: number): number {
  const found = slots.find((s) => s.blockId === blockId);
  return found ? found.count : 0;
}

export function addToBackpack(
  slots: readonly InventorySlot[],
  blockId: number,
  amount: number
): { slots: InventorySlot[]; added: number; overflow: number } {
  if (amount <= 0 || !Number.isFinite(amount)) {
    return { slots: [...slots], added: 0, overflow: 0 };
  }
  const def = getBlock(blockId);
  if (!def) {
    return { slots: [...slots], added: 0, overflow: amount };
  }

  const maxStack = Math.min(MAX_STACK_BACKPACK, def.maxStack);
  const qty = Math.floor(amount);
  const next = slots.map((s) => ({ ...s }));
  const existing = next.find((s) => s.blockId === blockId);

  if (existing) {
    const space = Math.max(0, maxStack - existing.count);
    const added = Math.min(space, qty);
    existing.count += added;
    return { slots: next, added, overflow: qty - added };
  }

  if (next.length >= MAX_BACKPACK_SLOTS) {
    return { slots: next, added: 0, overflow: qty };
  }

  const added = Math.min(maxStack, qty);
  next.push({ blockId, count: added });
  return { slots: next, added, overflow: qty - added };
}

export function removeFromBackpack(
  slots: readonly InventorySlot[],
  blockId: number,
  amount: number
): { slots: InventorySlot[]; removed: number } {
  if (amount <= 0) return { slots: [...slots], removed: 0 };
  const qty = Math.floor(amount);
  const next: InventorySlot[] = [];
  let removed = 0;

  for (const slot of slots) {
    if (slot.blockId === blockId && removed < qty) {
      const take = Math.min(slot.count, qty - removed);
      removed += take;
      const rem = slot.count - take;
      if (rem > 0) {
        next.push({ blockId: slot.blockId, count: rem });
      }
    } else {
      next.push({ ...slot });
    }
  }

  return { slots: next, removed };
}

export function depositToVault(
  backpack: readonly InventorySlot[],
  vault: readonly StorageSlot[],
  blockId: number,
  amount: number
): { backpack: InventorySlot[]; vault: StorageSlot[]; moved: number } {
  const def = getBlock(blockId);
  if (!def || amount <= 0) {
    return { backpack: [...backpack], vault: [...vault], moved: 0 };
  }
  const have = getItemCount(backpack, blockId);
  const existingVault = vault.find((v) => v.blockId === blockId);
  const vaultSpace = MAX_STACK_VAULT - (existingVault?.count ?? 0);
  const moveQty = Math.min(have, vaultSpace, Math.floor(amount));
  if (moveQty <= 0) {
    return { backpack: [...backpack], vault: [...vault], moved: 0 };
  }

  const { slots: nextBackpack } = removeFromBackpack(backpack, blockId, moveQty);
  const nextVault = vault.map((v) => ({ ...v }));
  const target = nextVault.find((v) => v.blockId === blockId);
  if (target) {
    target.count += moveQty;
  } else {
    nextVault.push({ blockId, folder: def.folder, count: moveQty });
  }
  return { backpack: nextBackpack, vault: nextVault, moved: moveQty };
}

export function withdrawFromVault(
  backpack: readonly InventorySlot[],
  vault: readonly StorageSlot[],
  blockId: number,
  amount: number
): { backpack: InventorySlot[]; vault: StorageSlot[]; moved: number } {
  if (amount <= 0) {
    return { backpack: [...backpack], vault: [...vault], moved: 0 };
  }
  const source = vault.find((v) => v.blockId === blockId);
  if (!source || source.count <= 0) {
    return { backpack: [...backpack], vault: [...vault], moved: 0 };
  }
  const tryQty = Math.min(source.count, Math.floor(amount));
  const { slots: nextBackpack, added } = addToBackpack(backpack, blockId, tryQty);
  if (added <= 0) {
    return { backpack: [...backpack], vault: [...vault], moved: 0 };
  }

  const nextVault: StorageSlot[] = [];
  for (const v of vault) {
    if (v.blockId === blockId) {
      const rem = v.count - added;
      if (rem > 0) nextVault.push({ ...v, count: rem });
    } else {
      nextVault.push({ ...v });
    }
  }
  return { backpack: nextBackpack, vault: nextVault, moved: added };
}

export function sortBackpack(
  slots: readonly InventorySlot[],
  mode: InventorySortMode
): InventorySlot[] {
  const folderOrder: Record<BlockFolder, number> = {
    locks: 0,
    terrain: 1,
    buildings: 2,
    nature: 3,
    backgrounds: 4,
  };
  return [...slots].sort((a, b) => {
    const defA = getBlock(a.blockId);
    const defB = getBlock(b.blockId);
    if (!defA || !defB) return a.blockId - b.blockId;
    switch (mode) {
      case 'folder':
        return folderOrder[defA.folder] - folderOrder[defB.folder] || defA.id - defB.id;
      case 'rarity':
        return defB.rarity - defA.rarity || defA.name.localeCompare(defB.name);
      case 'count':
        return b.count - a.count || defA.id - defB.id;
      case 'name':
        return defA.name.localeCompare(defB.name);
    }
  });
}

export function craftSpliceRecipe(
  backpack: readonly InventorySlot[],
  recipeId: string
): { ok: boolean; slots: InventorySlot[]; message: string } {
  const recipe = SPLICE_RECIPES.find((r) => r.id === recipeId);
  if (!recipe) {
    return { ok: false, slots: [...backpack], message: 'Resep splice tidak ditemukan.' };
  }
  const haveA = getItemCount(backpack, recipe.inputA);
  const haveB = getItemCount(backpack, recipe.inputB);
  const defA = getBlock(recipe.inputA);
  const defB = getBlock(recipe.inputB);
  if (haveA < recipe.countA || haveB < recipe.countB) {
    return {
      ok: false,
      slots: [...backpack],
      message: `Butuh ${recipe.countA}x ${defA?.name ?? recipe.inputA} & ${recipe.countB}x ${defB?.name ?? recipe.inputB}.`,
    };
  }
  const afterA = removeFromBackpack(backpack, recipe.inputA, recipe.countA).slots;
  const afterB = removeFromBackpack(afterA, recipe.inputB, recipe.countB).slots;
  const { slots: finalSlots, added } = addToBackpack(afterB, recipe.outputId, recipe.outputCount);
  if (added < recipe.outputCount) {
    return {
      ok: false,
      slots: [...backpack],
      message: 'Slot backpack penuh untuk hasil splice.',
    };
  }
  return {
    ok: true,
    slots: finalSlots,
    message: `Berhasil splice ${recipe.outputCount}x ${recipe.label}!`,
  };
}

/**
 * Pack backpack into bounded parallel native integer arrays for compact Firestore storage.
 */
export function packBackpackForFirestore(slots: readonly InventorySlot[]): {
  backpackIds: number[];
  backpackCounts: number[];
} {
  const bounded = slots.filter((s) => s.count > 0 && getBlock(s.blockId)).slice(0, MAX_BACKPACK_SLOTS);
  return {
    backpackIds: bounded.map((s) => Math.floor(s.blockId)),
    backpackCounts: bounded.map((s) => Math.min(MAX_STACK_BACKPACK, Math.max(1, Math.floor(s.count)))),
  };
}

export function unpackBackpackFromFirestore(
  ids: readonly number[],
  counts: readonly number[]
): InventorySlot[] {
  const result: InventorySlot[] = [];
  const len = Math.min(ids.length, counts.length, MAX_BACKPACK_SLOTS);
  for (let i = 0; i < len; i++) {
    const id = Math.floor(Number(ids[i]));
    const count = Math.floor(Number(counts[i]));
    if (getBlock(id) && count > 0) {
      result.push({ blockId: id, count: Math.min(MAX_STACK_BACKPACK, count) });
    }
  }
  return result.length > 0 ? result : createStarterBackpack();
}
