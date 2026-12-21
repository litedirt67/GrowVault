import {
  TERRAIN_BLOCKS as CORE_TERRAIN_BLOCKS,
  type BlockDefinition,
  type BlockFolder,
  type BlockLayer,
  type BlockCollision,
  type BlockSpriteStyle,
} from './terrain/terrainBlocks';
import { BUILDING_BLOCKS as CORE_BUILDING_BLOCKS } from './buildings/buildingBlocks';
import { LOCK_BLOCKS as CORE_LOCK_BLOCKS } from './locks/lockBlocks';
import { NATURE_BLOCKS as CORE_NATURE_BLOCKS } from './nature/natureBlocks';
import { BACKGROUND_BLOCKS as CORE_BACKGROUND_BLOCKS } from './backgrounds/backgroundBlocks';
import {
  CLASSIC_TERRAIN_PACK,
  CLASSIC_BUILDING_PACK,
  CLASSIC_LOCK_PACK,
  CLASSIC_NATURE_PACK,
  CLASSIC_BACKGROUND_PACK,
} from './growtopiaClassicPacks';
import {
  ITEMS_DAT_EVEN_START,
  EXTENDED_TERRAIN_BLOCKS,
  EXTENDED_BUILDING_BLOCKS,
  EXTENDED_NATURE_BLOCKS,
  EXTENDED_BACKGROUND_BLOCKS,
} from './itemsDatCatalog';
import { WEARABLE_CATALOG, WEARABLE_SLOT_META } from '../../game/wearables';

export type { BlockDefinition, BlockFolder, BlockLayer, BlockCollision, BlockSpriteStyle };
export { ITEMS_DAT_EVEN_START };

export const TERRAIN_BLOCKS: readonly BlockDefinition[] = [
  ...CORE_TERRAIN_BLOCKS,
  ...CLASSIC_TERRAIN_PACK,
  ...EXTENDED_TERRAIN_BLOCKS,
];
export const MAGPLANT_CANONICAL_BLOCK: BlockDefinition = {
  id: 5638,
  code: 'magplant_5000_gt',
  name: 'Magplant 5000',
  folder: 'buildings',
  assetPath: 'src/assets/blocks/buildings/magplant_5000.tile',
  layer: 'foreground',
  collision: 'solid',
  hardness: 8,
  rarity: 98,
  gemRange: [15, 32],
  maxStack: 200,
  isFarmable: true,
  baseColor: '#10B981',
  accentColor: '#0F172A',
  detailColor: '#38BDF8',
  emissive: true,
  spriteStyle: 'machine',
  description: 'Magplant 5000: masukkan item dulu lewat Wrench [E], lalu tarik & simpan hingga 100.000 item cocok + pakai Magplant Remote! [items.dat #5638 · Seed #5639].',
};

export const BUILDING_BLOCKS: readonly BlockDefinition[] = [
  ...CORE_BUILDING_BLOCKS,
  ...CLASSIC_BUILDING_PACK,
  ...EXTENDED_BUILDING_BLOCKS,
  MAGPLANT_CANONICAL_BLOCK,
];
export const LOCK_BLOCKS: readonly BlockDefinition[] = [
  ...CORE_LOCK_BLOCKS,
  ...CLASSIC_LOCK_PACK,
];
export const NATURE_BLOCKS: readonly BlockDefinition[] = [
  ...CORE_NATURE_BLOCKS,
  ...CLASSIC_NATURE_PACK,
  ...EXTENDED_NATURE_BLOCKS,
];
export const BACKGROUND_BLOCKS: readonly BlockDefinition[] = [
  ...CORE_BACKGROUND_BLOCKS,
  ...CLASSIC_BACKGROUND_PACK,
  ...EXTENDED_BACKGROUND_BLOCKS,
];

export const AIR_ID = 0;
export const SEED_ID_OFFSET = 1000;
export const GEAR_SEED_ID_OFFSET = 2000;

export interface BlockFolderManifest {
  id: BlockFolder;
  label: string;
  directory: string;
  description: string;
  blocks: readonly BlockDefinition[];
}

export const BLOCK_FOLDERS: readonly BlockFolderManifest[] = [
  {
    id: 'terrain',
    label: 'Terrain & Ores',
    directory: 'src/assets/blocks/terrain/',
    description: 'Dirt, grass, rock, marmer, pasir, salju, 20+ bijih logam & permata, bedrock, dan koleksi items.dat.',
    blocks: TERRAIN_BLOCKS,
  },
  {
    id: 'buildings',
    label: 'Buildings, Music & Tech',
    directory: 'src/assets/blocks/buildings/',
    description: 'Kayu, bata, atap genteng, perabot rumah, note musik, surgery, farmable, parkour, pintu & mesin.',
    blocks: BUILDING_BLOCKS,
  },
  {
    id: 'locks',
    label: 'Locks (Non-Seed)',
    directory: 'src/assets/blocks/locks/',
    description: 'Small/Big/Huge/Builder Area Lock, WL, DL, BGL, Ruby, Black, Crystal, Obsidian & Golden Gem Lock.',
    blocks: LOCK_BLOCKS,
  },
  {
    id: 'nature',
    label: 'Nature, Crops & Trees',
    directory: 'src/assets/blocks/nature/',
    description: 'Platform, daun, bunga, buah, sayur panen, jamur pantul, lava, air, kristal, spike & farmable.',
    blocks: NATURE_BLOCKS,
  },
  {
    id: 'backgrounds',
    label: 'Backgrounds & Wallpaper',
    directory: 'src/assets/blocks/backgrounds/',
    description: 'Cave BG, bata, kayu, cat pastel, kaca patri, permadani, sirkuit, galaksi & mural event.',
    blocks: BACKGROUND_BLOCKS,
  },
];

/** All 3,590 placeable foreground/background blocks (390 handcrafted + 3,200 items.dat even-ID blocks) */
export const ALL_BLOCKS: readonly BlockDefinition[] = BLOCK_FOLDERS.flatMap((f) => f.blocks);

export function canBlockHaveSeed(block: BlockDefinition): boolean {
  if (block.isLock || block.isSeed) return false;
  return true;
}

/**
 * Compute canonical seed ID for a block:
 * - Legacy core blocks (#1..#404): `1000 + block.id` (preserves existing saved worlds & backpacks)
 * - Extended items.dat blocks (#3000..#9398 EVEN): `block.id + 1` (ODD, matching real Growtopia items.dat!)
 */
export function computeCanonicalSeedId(blockId: number): number {
  return blockId >= ITEMS_DAT_EVEN_START ? blockId + 1 : SEED_ID_OFFSET + blockId;
}

/** Auto-generated Growtopia-style Block Seed items (3,575 seeds, all strictly <= 9999 for Firestore rules) */
export const ALL_BLOCK_SEEDS: readonly BlockDefinition[] = ALL_BLOCKS.filter(canBlockHaveSeed).map(
  (block): BlockDefinition => {
    const isEvenOdd = block.id >= ITEMS_DAT_EVEN_START;
    const seedId = computeCanonicalSeedId(block.id);
    return {
      id: seedId,
      code: `${block.code}_seed`,
      name: `${block.name} Seed`,
      folder: block.folder,
      assetPath: block.assetPath.replace(/\.tile$/, '.seed'),
      layer: 'foreground',
      collision: 'none',
      hardness: 1,
      rarity: block.rarity,
      gemRange: [0, 0],
      maxStack: 200,
      baseColor: block.baseColor,
      accentColor: block.accentColor,
      detailColor: block.detailColor,
      emissive: block.emissive,
      isSeed: true,
      seedOf: block.id,
      isFarmable: block.isFarmable,
      description: isEvenOdd
        ? `Benih pohon ${block.name} (R${block.rarity} · ID ganjil +1 dari Blok #${block.id}). Max 200/slot inventory.`
        : `Benih pohon ${block.name} (R${block.rarity}). Tanam di atas blok untuk menumbuhkan pohon Growtopia atau splice!`,
    };
  }
);

const SLOT_LABEL_MAP = new Map(WEARABLE_SLOT_META.map((m) => [m.slot, m.shortLabel]));

/** Special GrowVault Gear/Wearable Seed items (ID = 2001..2041, strictly <= 9999 for Firestore rules) */
export const ALL_GEAR_SEEDS: readonly BlockDefinition[] = WEARABLE_CATALOG.map(
  (w, index): BlockDefinition => ({
    id: GEAR_SEED_ID_OFFSET + index + 1,
    code: `${w.id}_seed`,
    name: `${w.name} Seed`,
    folder: 'nature',
    assetPath: `src/assets/gear/${w.id}.seed`,
    layer: 'foreground',
    collision: 'none',
    hardness: 1,
    rarity: w.rarity,
    gemRange: [0, 0],
    maxStack: 200,
    baseColor: w.primaryColor,
    accentColor: w.secondaryColor,
    detailColor: w.glowColor,
    emissive: w.rarity >= 70,
    isSeed: true,
    seedOfWearable: w.id,
    description: `Benih Gear ${SLOT_LABEL_MAP.get(w.slot) ?? w.slot}: ${w.name} (R${w.rarity}). Tanam & panen saat matang untuk membuka item gear atau bonus Gems!`,
  })
);

const WEARABLE_TO_SEED_ID = new Map<string, number>(
  ALL_GEAR_SEEDS.map((s) => [s.seedOfWearable!, s.id])
);

export const BLUE_GEM_LOCK_SEED: BlockDefinition = {
  id: 7189,
  code: 'blue_gem_lock_seed',
  name: 'Blue Gem Lock Seed',
  folder: 'locks',
  assetPath: 'src/assets/blocks/locks/blue_gem_lock.seed',
  layer: 'foreground',
  collision: 'none',
  hardness: 1,
  rarity: 100,
  gemRange: [0, 0],
  maxStack: 200,
  baseColor: '#2563EB',
  accentColor: '#1E3A8A',
  detailColor: '#BAE6FD',
  emissive: true,
  isSeed: true,
  seedOf: 7188,
  description: 'Benih Blue Gem Lock legendaris [items.dat #7189 · Pair Blok #7188].',
};

/** All seeds combined: 3,576 block seeds + 41 special wearable gear seeds + 1 BGL seed = 3,618 seeds */
export const ALL_SEEDS: readonly BlockDefinition[] = [...ALL_BLOCK_SEEDS, ...ALL_GEAR_SEEDS, BLUE_GEM_LOCK_SEED];

/** Combined O(1) registry: 3,591 blocks + 3,618 seeds = 7,209 unique items! */
export const ALL_ITEMS: readonly BlockDefinition[] = [...ALL_BLOCKS, ...ALL_SEEDS];

export function isMagplantBlock(id: number): boolean {
  return id === 146 || id === 5638;
}

export function isGaiaBeaconBlock(id: number): boolean {
  return id === 147;
}

export function isUnstableTesseractBlock(id: number): boolean {
  return id === 148;
}

export function isSeedId(id: number): boolean {
  return id >= SEED_ID_OFFSET && BLOCK_BY_ID.get(id)?.isSeed === true;
}

export function isGearSeedId(id: number): boolean {
  return id > GEAR_SEED_ID_OFFSET && id < ITEMS_DAT_EVEN_START && typeof BLOCK_BY_ID.get(id)?.seedOfWearable === 'string';
}

export function getSeedIdForBlock(blockId: number): number | null {
  const seedId = computeCanonicalSeedId(blockId);
  return BLOCK_BY_ID.get(seedId)?.isSeed === true ? seedId : null;
}

export function getBlockIdForSeed(seedId: number): number | null {
  const def = BLOCK_BY_ID.get(seedId);
  return def?.isSeed && typeof def.seedOf === 'number' ? def.seedOf : null;
}

export function getSeedIdForWearable(wearableId: string): number | null {
  return WEARABLE_TO_SEED_ID.get(wearableId) ?? null;
}

export function getWearableIdForSeed(seedId: number): string | null {
  const def = BLOCK_BY_ID.get(seedId);
  return def?.isSeed && typeof def.seedOfWearable === 'string' ? def.seedOfWearable : null;
}

// O(1) lookup tables covering all 7,206 blocks, paired block seeds, and wearable gear seeds
export const BLOCK_BY_ID = new Map<number, BlockDefinition>(ALL_ITEMS.map((b) => [b.id, b]));
export const BLOCK_BY_CODE = new Map<string, BlockDefinition>(
  ALL_ITEMS.map((b) => [b.code.toLowerCase(), b])
);

export function getBlock(id: number): BlockDefinition | undefined {
  return BLOCK_BY_ID.get(id);
}

export function findBlockByQuery(query: string): BlockDefinition | undefined {
  const clean = query.trim().toLowerCase();
  if (!clean) return undefined;
  const asNum = Number(clean);
  if (Number.isInteger(asNum) && BLOCK_BY_ID.has(asNum)) {
    return BLOCK_BY_ID.get(asNum);
  }
  const byCode = BLOCK_BY_CODE.get(clean);
  if (byCode) return byCode;
  return ALL_ITEMS.find(
    (b) => b.name.toLowerCase() === clean || b.name.toLowerCase().includes(clean)
  );
}

export interface SpliceRecipe {
  id: string;
  inputA: number; // parent block ID
  countA: number;
  inputB: number; // parent block ID
  countB: number;
  outputId: number;
  outputCount: number;
  label: string;
}

/**
 * 28 Classic Growtopia-style Splice recipes!
 * Works BOTH inside the Splice workshop (using blocks) AND live in-world (by planting Seed A + Seed B on the same tile!).
 */
export const SPLICE_RECIPES: readonly SpliceRecipe[] = [
  // Basic Terrain & Nature Splices
  { id: 'grass_craft', inputA: 1, countA: 2, inputB: 3, countB: 1, outputId: 2, outputCount: 2, label: 'Grass Block' },
  { id: 'wood_craft', inputA: 1, countA: 2, inputB: 34, countB: 1, outputId: 10, outputCount: 2, label: 'Wood Planks' },
  { id: 'brick_craft', inputA: 1, countA: 2, inputB: 3, countB: 2, outputId: 11, outputCount: 2, label: 'Red Brick' },
  { id: 'sand_craft', inputA: 1, countA: 2, inputB: 64, countB: 1, outputId: 5, outputCount: 2, label: 'Desert Sand' },
  { id: 'daisy_craft', inputA: 1, countA: 1, inputB: 2, countB: 1, outputId: 110, outputCount: 2, label: 'Daisy Flower' },
  { id: 'rose_craft', inputA: 2, countA: 2, inputB: 11, countB: 1, outputId: 108, outputCount: 2, label: 'Rose Bush' },
  { id: 'cactus_craft', inputA: 5, countA: 2, inputB: 2, countB: 1, outputId: 109, outputCount: 2, label: 'Desert Cactus' },
  { id: 'glass_craft', inputA: 5, countA: 2, inputB: 34, countB: 1, outputId: 13, outputCount: 4, label: 'Glass Pane' },
  { id: 'ice_craft', inputA: 6, countA: 2, inputB: 36, countB: 1, outputId: 67, outputCount: 2, label: 'Ice Block' },
  { id: 'obsidian_craft', inputA: 3, countA: 3, inputB: 34, countB: 2, outputId: 7, outputCount: 2, label: 'Obsidian' },
  { id: 'castle_craft', inputA: 3, countA: 3, inputB: 6, countB: 1, outputId: 12, outputCount: 3, label: 'Castle Stone' },
  { id: 'cloud_craft', inputA: 6, countA: 2, inputB: 43, countB: 1, outputId: 114, outputCount: 2, label: 'Cloudstone Block' },
  { id: 'platform_craft', inputA: 10, countA: 2, inputB: 2, countB: 1, outputId: 30, outputCount: 3, label: 'Wood Platform' },
  { id: 'sapling_craft', inputA: 10, countA: 2, inputB: 31, countB: 3, outputId: 32, outputCount: 2, label: 'Gem Sapling' },
  // Doors & Utility
  { id: 'wood_door_craft', inputA: 10, countA: 2, inputB: 1, countB: 1, outputId: 86, outputCount: 1, label: 'Wooden Door' },
  { id: 'dungeon_door_craft', inputA: 12, countA: 2, inputB: 15, countB: 1, outputId: 85, outputCount: 1, label: 'Dungeon Door' },
  { id: 'window_craft', inputA: 10, countA: 2, inputB: 13, countB: 1, outputId: 99, outputCount: 2, label: 'Window Block' },
  { id: 'display_craft', inputA: 10, countA: 2, inputB: 13, countB: 2, outputId: 19, outputCount: 1, label: 'Display Box' },
  { id: 'torch_craft', inputA: 10, countA: 2, inputB: 34, countB: 1, outputId: 53, outputCount: 4, label: 'Torch Sconce' },
  { id: 'chest_craft', inputA: 10, countA: 4, inputB: 15, countB: 2, outputId: 52, outputCount: 1, label: 'Treasure Chest' },
  // Iconic Farmables & Rare Blocks
  { id: 'sugar_craft', inputA: 2, countA: 2, inputB: 5, countB: 2, outputId: 79, outputCount: 2, label: 'Sugar Cane' },
  { id: 'fishtank_craft', inputA: 13, countA: 2, inputB: 36, countB: 2, outputId: 78, outputCount: 2, label: 'Fish Tank' },
  { id: 'pepper_craft', inputA: 111, countA: 2, inputB: 34, countB: 2, outputId: 77, outputCount: 2, label: 'Pepper Tree Block' },
  { id: 'venus_craft', inputA: 31, countA: 2, inputB: 108, countB: 2, outputId: 112, outputCount: 1, label: 'Venus Guytrap' },
  { id: 'crystal_craft', inputA: 3, countA: 4, inputB: 32, countB: 2, outputId: 35, outputCount: 1, label: 'Crystal Ore' },
  { id: 'bounce_craft', inputA: 30, countA: 2, inputB: 33, countB: 2, outputId: 37, outputCount: 1, label: 'Pinball Bumper' },
  { id: 'lgrid_craft', inputA: 80, countA: 2, inputB: 35, countB: 2, outputId: 76, outputCount: 1, label: 'Laser Grid' },
  { id: 'chandelier_craft', inputA: 13, countA: 3, inputB: 33, countB: 3, outputId: 51, outputCount: 1, label: 'Chandelier' },
  { id: 'vending_craft', inputA: 15, countA: 3, inputB: 19, countB: 1, outputId: 50, outputCount: 1, label: 'Vending Machine' },
  { id: 'weather_craft', inputA: 15, countA: 2, inputB: 35, countB: 2, outputId: 56, outputCount: 1, label: 'Weather Machine' },
  { id: 'rainbow_craft', inputA: 13, countA: 2, inputB: 103, countB: 2, outputId: 115, outputCount: 1, label: 'Rainbow Block' },
  { id: 'dice_craft', inputA: 12, countA: 2, inputB: 15, countB: 1, outputId: 150, outputCount: 1, label: 'Dice Block' },
  { id: 'roulette_craft', inputA: 150, countA: 1, inputB: 100, countB: 2, outputId: 151, outputCount: 1, label: 'Roulette Wheel' },
  { id: 'science_craft', inputA: 13, countA: 3, inputB: 80, countB: 2, outputId: 142, outputCount: 1, label: 'Science Station' },
  { id: 'donation_craft', inputA: 10, countA: 3, inputB: 100, countB: 1, outputId: 144, outputCount: 1, label: 'Donation Box' },
  { id: 'piano_craft', inputA: 10, countA: 2, inputB: 82, countB: 1, outputId: 152, outputCount: 2, label: 'Piano Note Block' },
  { id: 'dragon_fruit_craft', inputA: 77, countA: 2, inputB: 108, countB: 2, outputId: 156, outputCount: 2, label: 'Dragon Fruit Block' },
  { id: 'sakura_craft', inputA: 31, countA: 2, inputB: 110, countB: 2, outputId: 159, outputCount: 2, label: 'Sakura Leaves' },
  { id: 'magplant_craft', inputA: 76, countA: 4, inputB: 142, countB: 2, outputId: 146, outputCount: 1, label: 'Magplant 5000' },
  // V4.0 Classic Growtopia Splice Recipes
  { id: 'cobble_craft', inputA: 3, countA: 2, inputB: 69, countB: 1, outputId: 166, outputCount: 3, label: 'Cobblestone' },
  { id: 'terracotta_craft', inputA: 74, countA: 2, inputB: 34, countB: 1, outputId: 167, outputCount: 3, label: 'Terracotta' },
  { id: 'topaz_ore_craft', inputA: 3, countA: 3, inputB: 100, countB: 1, outputId: 171, outputCount: 2, label: 'Topaz Ore' },
  { id: 'ruby_ore_craft', inputA: 171, countA: 2, inputB: 34, countB: 2, outputId: 172, outputCount: 2, label: 'Ruby Ore' },
  { id: 'sapphire_ore_craft', inputA: 171, countA: 2, inputB: 36, countB: 2, outputId: 173, outputCount: 2, label: 'Sapphire Ore' },
  { id: 'amethyst_ore_craft', inputA: 172, countA: 1, inputB: 173, countB: 1, outputId: 174, outputCount: 2, label: 'Amethyst Ore' },
  { id: 'campfire_craft', inputA: 10, countA: 3, inputB: 53, countB: 2, outputId: 182, outputCount: 2, label: 'Campfire' },
  { id: 'toilet_craft', inputA: 165, countA: 2, inputB: 36, countB: 1, outputId: 177, outputCount: 1, label: 'Toilet' },
  { id: 'arcade_craft', inputA: 80, countA: 2, inputB: 103, countB: 2, outputId: 187, outputCount: 1, label: 'Arcade Machine' },
  { id: 'disco_ball_craft', inputA: 13, countA: 3, inputB: 101, countB: 1, outputId: 191, outputCount: 1, label: 'Disco Ball' },
  { id: 'gold_chand_craft', inputA: 51, countA: 2, inputB: 100, countB: 2, outputId: 192, outputCount: 1, label: 'Golden Chandelier' },
  { id: 'royal_throne_craft', inputA: 100, countA: 3, inputB: 108, countB: 2, outputId: 193, outputCount: 1, label: 'Royal Throne' },
  { id: 'dragon_gate_craft', inputA: 90, countA: 1, inputB: 172, countB: 2, outputId: 196, outputCount: 1, label: 'Dragon Gate' },
  { id: 'sunflower_craft', inputA: 110, countA: 2, inputB: 203, countB: 1, outputId: 201, outputCount: 2, label: 'Sunflower' },
  { id: 'pumpkin_craft', inputA: 2, countA: 2, inputB: 167, countB: 1, outputId: 205, outputCount: 2, label: 'Pumpkin Block' },
  { id: 'watermelon_craft', inputA: 205, countA: 2, inputB: 36, countB: 2, outputId: 206, outputCount: 2, label: 'Watermelon Block' },
  { id: 'golden_apple_craft', inputA: 111, countA: 2, inputB: 100, countB: 2, outputId: 207, outputCount: 1, label: 'Golden Apple' },
  { id: 'starfruit_craft', inputA: 207, countA: 2, inputB: 35, countB: 2, outputId: 208, outputCount: 1, label: 'Starfruit Block' },
  { id: 'rainbow_bg_craft', inputA: 43, countA: 2, inputB: 115, countB: 1, outputId: 224, outputCount: 4, label: 'Rainbow Wall BG' },
  // V5.0 Classic Growtopia Splice Recipes (+40 recipes -> 101 total!)
  { id: 'mudbrick_craft', inputA: 1, countA: 2, inputB: 36, countB: 1, outputId: 227, outputCount: 3, label: 'Mudbrick' },
  { id: 'permafrost_craft', inputA: 1, countA: 2, inputB: 67, countB: 2, outputId: 226, outputCount: 3, label: 'Permafrost' },
  { id: 'rose_marble_craft', inputA: 165, countA: 2, inputB: 108, countB: 1, outputId: 232, outputCount: 2, label: 'Rose Marble' },
  { id: 'jade_marble_craft', inputA: 165, countA: 2, inputB: 31, countB: 2, outputId: 233, outputCount: 2, label: 'Jade Marble' },
  { id: 'checker_marble_craft', inputA: 165, countA: 2, inputB: 7, countB: 1, outputId: 234, outputCount: 4, label: 'Checkered Marble' },
  { id: 'copper_ore_craft', inputA: 3, countA: 2, inputB: 229, countB: 2, outputId: 239, outputCount: 2, label: 'Copper Ore' },
  { id: 'iron_ore_craft', inputA: 3, countA: 3, inputB: 15, countB: 1, outputId: 241, outputCount: 2, label: 'Iron Ore' },
  { id: 'silver_ore_craft', inputA: 241, countA: 2, inputB: 13, countB: 2, outputId: 242, outputCount: 2, label: 'Silver Ore' },
  { id: 'platinum_ore_craft', inputA: 242, countA: 2, inputB: 35, countB: 1, outputId: 243, outputCount: 2, label: 'Platinum Ore' },
  { id: 'mythril_ore_craft', inputA: 243, countA: 2, inputB: 173, countB: 2, outputId: 245, outputCount: 1, label: 'Mythril Ore' },
  { id: 'uranium_ore_craft', inputA: 244, countA: 2, inputB: 33, countB: 2, outputId: 247, outputCount: 1, label: 'Uranium Ore' },
  { id: 'opal_ore_craft', inputA: 248, countA: 2, inputB: 115, countB: 1, outputId: 249, outputCount: 2, label: 'Opal Crystal' },
  { id: 'meteorite_craft', inputA: 7, countA: 3, inputB: 174, countB: 2, outputId: 252, outputCount: 1, label: 'Meteorite Rock' },
  { id: 'void_stone_craft', inputA: 252, countA: 2, inputB: 245, countB: 1, outputId: 254, outputCount: 1, label: 'Void Stone' },
  { id: 'cheese_block_craft', inputA: 5, countA: 2, inputB: 230, countB: 2, outputId: 259, outputCount: 3, label: 'Cheese Block' },
  { id: 'red_roof_craft', inputA: 11, countA: 2, inputB: 10, countB: 2, outputId: 263, outputCount: 4, label: 'Red Shingle Roof' },
  { id: 'blue_roof_craft', inputA: 263, countA: 2, inputB: 36, countB: 1, outputId: 264, outputCount: 4, label: 'Blue Shingle Roof' },
  { id: 'green_roof_craft', inputA: 263, countA: 2, inputB: 31, countB: 1, outputId: 265, outputCount: 4, label: 'Green Shingle Roof' },
  { id: 'gothic_roof_craft', inputA: 12, countA: 2, inputB: 7, countB: 1, outputId: 266, outputCount: 4, label: 'Gothic Slate Roof' },
  { id: 'street_lamp_craft', inputA: 15, countA: 2, inputB: 53, countB: 2, outputId: 271, outputCount: 2, label: 'Street Lamp' },
  { id: 'traffic_light_craft', inputA: 271, countA: 1, inputB: 80, countB: 1, outputId: 272, outputCount: 1, label: 'Traffic Light' },
  { id: 'comfy_sofa_craft', inputA: 10, countA: 2, inputB: 108, countB: 2, outputId: 276, outputCount: 1, label: 'Comfy Red Sofa' },
  { id: 'royal_bed_craft', inputA: 276, countA: 1, inputB: 100, countB: 2, outputId: 277, outputCount: 1, label: 'Royal Bed' },
  { id: 'bookshelf_craft', inputA: 10, countA: 4, inputB: 30, countB: 2, outputId: 280, outputCount: 2, label: 'Bookshelf' },
  { id: 'grandfather_clock_craft', inputA: 10, countA: 3, inputB: 100, countB: 1, outputId: 281, outputCount: 1, label: 'Grandfather Clock' },
  { id: 'retro_fridge_craft', inputA: 15, countA: 2, inputB: 67, countB: 2, outputId: 284, outputCount: 1, label: 'Retro Fridge' },
  { id: 'retro_tv_craft', inputA: 15, countA: 2, inputB: 13, countB: 2, outputId: 287, outputCount: 1, label: 'Retro TV Set' },
  { id: 'jukebox_craft', inputA: 152, countA: 2, inputB: 103, countB: 2, outputId: 289, outputCount: 1, label: 'Jukebox' },
  { id: 'drum_kit_craft', inputA: 152, countA: 1, inputB: 11, countB: 2, outputId: 290, outputCount: 1, label: 'Drum Kit' },
  { id: 'guitar_stand_craft', inputA: 152, countA: 1, inputB: 80, countB: 1, outputId: 291, outputCount: 1, label: 'Electric Guitar' },
  { id: 'surgery_table_craft', inputA: 165, countA: 2, inputB: 15, countB: 2, outputId: 295, outputCount: 1, label: 'Operating Table' },
  { id: 'auto_surgeon_craft', inputA: 295, countA: 1, inputB: 142, countB: 2, outputId: 296, outputCount: 1, label: 'Auto-Surgeon Station' },
  { id: 'geiger_charger_craft', inputA: 247, countA: 2, inputB: 142, countB: 1, outputId: 297, outputCount: 1, label: 'Geiger Charger' },
  { id: 'checkpoint_flag_craft', inputA: 15, countA: 1, inputB: 108, countB: 1, outputId: 308, outputCount: 2, label: 'Checkpoint Flag' },
  { id: 'conveyor_left_craft', inputA: 15, countA: 2, inputB: 30, countB: 2, outputId: 314, outputCount: 3, label: 'Conveyor Left' },
  { id: 'pirate_cannon_craft', inputA: 241, countA: 3, inputB: 34, countB: 2, outputId: 316, outputCount: 1, label: 'Pirate Cannon' },
  { id: 'treasure_pile_craft', inputA: 100, countA: 3, inputB: 172, countB: 2, outputId: 317, outputCount: 1, label: 'Gold Treasure Pile' },
  { id: 'pineapple_craft', inputA: 203, countA: 2, inputB: 2, countB: 2, outputId: 351, outputCount: 2, label: 'Pineapple Block' },
  { id: 'honeycomb_craft', inputA: 201, countA: 2, inputB: 251, countB: 1, outputId: 362, outputCount: 2, label: 'Honeycomb Block' },
  { id: 'toadstool_craft', inputA: 33, countA: 2, inputB: 108, countB: 1, outputId: 364, outputCount: 2, label: 'Red Toadstool' },
  { id: 'stained_red_bg_craft', inputA: 13, countA: 2, inputB: 172, countB: 1, outputId: 400, outputCount: 4, label: 'Stained Glass Red BG' },
  { id: 'starry_galaxy_bg_craft', inputA: 45, countA: 2, inputB: 252, countB: 1, outputId: 386, outputCount: 4, label: 'Starry Galaxy BG' },
  { id: 'wl_to_dl', inputA: 23, countA: 100, inputB: 35, countB: 1, outputId: 24, outputCount: 1, label: 'Diamond Lock' },
  { id: 'dl_to_bgl', inputA: 24, countA: 100, inputB: 35, countB: 2, outputId: 7188, outputCount: 1, label: 'Blue Gem Lock' },
];

/**
 * Look up live in-world Seed A + Seed B splice target block ID (order-independent!).
 * Returns the resulting block ID (must be a non-lock growable block), or null if no match.
 */
const SEED_SPLICE_MAP = new Map<string, number>();
for (const r of SPLICE_RECIPES) {
  const out = BLOCK_BY_ID.get(r.outputId);
  if (!out || out.isLock || !Number.isFinite(out.hardness)) continue;
  const a = Math.min(r.inputA, r.inputB);
  const b = Math.max(r.inputA, r.inputB);
  const key = `${a}+${b}`;
  if (!SEED_SPLICE_MAP.has(key)) {
    SEED_SPLICE_MAP.set(key, r.outputId);
  }
}
// Extra iconic direct 2-seed splices
const EXTRA_SEED_PAIRS: Array<[number, number, number]> = [
  [1, 40, 12], // Dirt + Cave BG -> Castle Stone
  [3, 40, 83], // Rock + Cave BG -> Blackrock Wall
  [1, 31, 2],  // Dirt + Oak Leaves -> Grass Block
  [2, 31, 111], // Grass + Leaves -> Apple Block
  [3, 36, 64], // Rock + Water -> Limestone
  [5, 3, 68],  // Sand + Rock -> Sandstone
  [10, 3, 15], // Wood + Rock -> Steel Block
  [15, 13, 80], // Steel + Glass -> High Tech Block
  [15, 35, 92], // Steel + Crystal -> ATM Machine
  [35, 100, 101], // Crystal + Gold -> Diamond Block
  [35, 113, 102], // Crystal + Clover -> Emerald Block
  [11, 34, 65], // Brick + Lava -> Mars Rock
  [3, 6, 66],  // Rock + Snow -> Moon Rock
  [3, 15, 116], // Rock + Steel -> Death Spikes
  [36, 33, 118], // Water + Mushroom -> Slime Bounce
  [10, 30, 106], // Wood + Platform -> Wooden Ladder
  [10, 18, 94], // Wood + Sign -> Bulletin Board
  [7, 35, 81], // Obsidian + Crystal -> Sorcerer Stone
  [100, 33, 82], // Gold + Mushroom -> Magic Bell
  [16, 100, 90], // White Door + Gold -> Golden Door
  [16, 15, 87], // White Door + Steel -> Steel Door
  [10, 119, 89], // Wood + Bamboo -> Shoji Door
  [16, 128, 91], // White Door + Purple Wall -> VIP Entrance
];
for (const [x, y, target] of EXTRA_SEED_PAIRS) {
  const a = Math.min(x, y);
  const b = Math.max(x, y);
  const key = `${a}+${b}`;
  if (!SEED_SPLICE_MAP.has(key)) {
    SEED_SPLICE_MAP.set(key, target);
  }
}

export function findSeedSpliceOutput(blockIdA: number, blockIdB: number): number | null {
  if (blockIdA === blockIdB) return null;
  const a = Math.min(blockIdA, blockIdB);
  const b = Math.max(blockIdA, blockIdB);
  return SEED_SPLICE_MAP.get(`${a}+${b}`) ?? null;
}
