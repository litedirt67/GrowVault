import { findSeedSpliceOutput, getBlock } from '../assets/blocks/index';

export type GrowthStage = 'seed' | 'sprout' | 'mature';

export interface PlantedTree {
  tileKey: string;
  tx: number;
  ty: number;
  /** Parent block ID grown by this Growtopia tree (e.g. 1 = Dirt, 32 = Gem Sapling, 76 = Laser Grid) */
  blockId: number;
  plantedAtMs: number;
  growDurationMs: number;
  /** True when produced via live in-world Seed A + Seed B splicing */
  spliced?: boolean;
  /** Deterministic fruit count (2..5) rendered as glowing squares on the mature canopy */
  fruitCount?: number;
}

export const DEFAULT_SAPLING_GROW_MS = 18_000; // 18s crisp interactive growth loop

export function makeTileKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

/**
 * Playable Growtopia-inspired growth timer scaled by block rarity (8s for Dirt R1 -> 44s for R100).
 * Gem Sapling (#32) keeps the signature 18s timer.
 */
export function computeTreeGrowDurationMs(blockId: number): number {
  if (blockId === 32) return DEFAULT_SAPLING_GROW_MS;
  const def = getBlock(blockId);
  const rarity = Math.max(1, Math.min(100, def?.rarity ?? 5));
  return Math.round(7_500 + rarity * 365);
}

/**
 * Deterministic fruit yield count on the canopy (classic Growtopia: 1-4 fruits, 2-5 for farmables).
 */
export function computeFruitCount(tx: number, ty: number, blockId: number): number {
  const def = getBlock(blockId);
  const hash = Math.abs((tx * 31 + ty * 17 + blockId * 13) % 4);
  if (def?.isFarmable) return 3 + (hash % 3); // 3..5 blocks!
  return 2 + (hash % 3); // 2..4 blocks!
}

/**
 * Live in-world Growtopia seed splicing: planting incomingSeedBlockId onto an existing growing tree.
 * Returns the resulting target block ID, or null if not spliceable.
 */
export function trySpliceTree(
  existingTreeBlockId: number,
  incomingSeedBlockId: number
): number | null {
  return findSeedSpliceOutput(existingTreeBlockId, incomingSeedBlockId);
}

export function getTreeProgress(tree: PlantedTree, nowMs: number): number {
  const elapsed = Math.max(0, nowMs - tree.plantedAtMs);
  return Math.min(1, elapsed / Math.max(1000, tree.growDurationMs));
}

export function getTreeStage(tree: PlantedTree, nowMs: number): GrowthStage {
  const progress = getTreeProgress(tree, nowMs);
  if (progress >= 1) return 'mature';
  if (progress >= 0.45) return 'sprout';
  return 'seed';
}

export function formatRemainingGrowTime(tree: PlantedTree, nowMs: number): string {
  const remMs = Math.max(0, tree.plantedAtMs + tree.growDurationMs - nowMs);
  if (remMs <= 0) return 'READY!';
  const sec = Math.ceil(remMs / 1000);
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

export interface HarvestYield {
  stage: GrowthStage;
  bonusGems: number;
  extraSaplings: number;
  /** Number of parent blocks yielded when harvesting a real Growtopia seed tree */
  blocksDropped: number;
  /** Number of parent seeds returned on harvest */
  seedsDropped: number;
}

export function computeHarvestYield(tree: PlantedTree | undefined, nowMs: number): HarvestYield {
  if (!tree) {
    // Pre-existing world Gem Saplings start mature & ready to harvest!
    return { stage: 'mature', bonusGems: 14, extraSaplings: 1, blocksDropped: 1, seedsDropped: 1 };
  }
  const def = getBlock(tree.blockId);
  const isLock = def?.isLock === true;
  const stage = getTreeStage(tree, nowMs);
  if (stage === 'mature') {
    const fruits = tree.fruitCount ?? computeFruitCount(tree.tx, tree.ty, tree.blockId);
    const rarityBonus = Math.min(20, Math.floor((def?.rarity ?? 10) / 5));
    const bonusGems = isLock
      ? 0
      : tree.blockId === 32
      ? 18
      : Math.max(2, rarityBonus + (def?.isFarmable ? 8 : 2));
    return {
      stage: 'mature',
      bonusGems,
      extraSaplings: tree.blockId === 32 ? 1 : 0,
      blocksDropped: fruits,
      seedsDropped: def?.isFarmable ? 2 : 1,
    };
  }
  if (stage === 'sprout') {
    return {
      stage: 'sprout',
      bonusGems: isLock ? 0 : tree.blockId === 32 ? 4 : 1,
      extraSaplings: 0,
      blocksDropped: 0,
      seedsDropped: 1,
    };
  }
  return {
    stage: 'seed',
    bonusGems: 0,
    extraSaplings: 0,
    blocksDropped: 0,
    seedsDropped: 1,
  };
}

export interface ComboState {
  count: number;
  lastBreakAtMs: number;
}

export const COMBO_WINDOW_MS = 3200;

export function advanceComboStreak(prev: ComboState, nowMs: number): {
  next: ComboState;
  multiplier: number;
  bonusGems: number;
} {
  const isActive = prev.count > 0 && nowMs - prev.lastBreakAtMs <= COMBO_WINDOW_MS;
  const count = isActive ? prev.count + 1 : 1;
  const multiplier = count >= 10 ? 3 : count >= 5 ? 2 : 1;
  const bonusGems = count >= 10 ? 4 : count >= 5 ? 2 : 0;
  return {
    next: { count, lastBreakAtMs: nowMs },
    multiplier,
    bonusGems,
  };
}
