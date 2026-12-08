import {
  TERRAIN_BLOCKS,
  type BlockDefinition,
  type BlockFolder,
  type BlockLayer,
  type BlockCollision,
  type BlockSpriteStyle,
} from './terrain/terrainBlocks';
import { BUILDING_BLOCKS } from './buildings/buildingBlocks';
import { LOCK_BLOCKS } from './locks/lockBlocks';
import { NATURE_BLOCKS } from './nature/natureBlocks';
import { BACKGROUND_BLOCKS } from './backgrounds/backgroundBlocks';

export type { BlockDefinition, BlockFolder, BlockLayer, BlockCollision, BlockSpriteStyle };
export { TERRAIN_BLOCKS, BUILDING_BLOCKS, LOCK_BLOCKS, NATURE_BLOCKS, BACKGROUND_BLOCKS };

export const AIR_ID = 0;
export const SEED_ID_OFFSET = 1000;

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
    label: 'Terrain',
    directory: 'src/assets/blocks/terrain/',
    description: 'Tanah, rumput, batu gua, pasir, salju, mars/moon rock, es, obsidian, bedrock.',
    blocks: TERRAIN_BLOCKS,
  },
  {
    id: 'buildings',
    label: 'Buildings & Doors',
    directory: 'src/assets/blocks/buildings/',
    description: 'Kayu, bata, farmable (LGrid, Pepper, Fish Tank, Chand), pintu blok, ATM & pajangan.',
    blocks: BUILDING_BLOCKS,
  },
  {
    id: 'locks',
    label: 'Locks',
    directory: 'src/assets/blocks/locks/',
    description: 'Small/Big/Huge/Builder Area Lock, World Lock, DL, BGL, Emerald, Royal & Jammer.',
    blocks: LOCK_BLOCKS,
  },
  {
    id: 'nature',
    label: 'Nature & Flora',
    directory: 'src/assets/blocks/nature/',
    description: 'Platform farm, daun, pohon bibit, bunga, lava, kristal, air, spike, bumper, rainbow.',
    blocks: NATURE_BLOCKS,
  },
  {
    id: 'backgrounds',
    label: 'Backgrounds',
    directory: 'src/assets/blocks/backgrounds/',
    description: 'Wallpaper dinding belakang (cave, kayu, cat warna, emas, cyber grid, mural senja).',
    blocks: BACKGROUND_BLOCKS,
  },
];

/** All 150 placeable foreground/background blocks */
export const ALL_BLOCKS: readonly BlockDefinition[] = BLOCK_FOLDERS.flatMap((f) => f.blocks);

export function canBlockHaveSeed(block: BlockDefinition): boolean {
  return !block.isLock && !block.isSeed && Number.isFinite(block.hardness);
}

/** Auto-generated Growtopia-style Seed items (ID = 1000 + block.id, stays <= 9999 for Firestore rules) */
export const ALL_SEEDS: readonly BlockDefinition[] = ALL_BLOCKS.filter(canBlockHaveSeed).map(
  (block): BlockDefinition => ({
    id: SEED_ID_OFFSET + block.id,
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
    description: `Benih pohon ${block.name} (R${block.rarity}). Tanam di atas blok untuk menumbuhkan pohon Growtopia atau splice dengan benih lain!`,
  })
);

/** Combined O(1) registry: all blocks + all paired seeds (288 unique items!) */
export const ALL_ITEMS: readonly BlockDefinition[] = [...ALL_BLOCKS, ...ALL_SEEDS];

export function isSeedId(id: number): boolean {
  return id >= SEED_ID_OFFSET && BLOCK_BY_ID.get(id)?.isSeed === true;
}

export function getSeedIdForBlock(blockId: number): number | null {
  const seedId = SEED_ID_OFFSET + blockId;
  return BLOCK_BY_ID.has(seedId) ? seedId : null;
}

export function getBlockIdForSeed(seedId: number): number | null {
  const def = BLOCK_BY_ID.get(seedId);
  return def?.isSeed && typeof def.seedOf === 'number' ? def.seedOf : null;
}

// O(1) lookup tables covering BOTH blocks and paired seeds for 60Hz engine, inventory, backup & commands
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
  { id: 'wl_to_dl', inputA: 23, countA: 100, inputB: 35, countB: 1, outputId: 24, outputCount: 1, label: 'Diamond Lock' },
  { id: 'dl_to_bgl', inputA: 24, countA: 100, inputB: 35, countB: 2, outputId: 55, outputCount: 1, label: 'Blue Gem Lock' },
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
