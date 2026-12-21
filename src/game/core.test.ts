import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  hashPassword,
  signSessionToken,
  validatePasswordStrength,
  verifyPassword,
  verifySessionToken,
} from '../server/security/crypto';
import { BruteForceGuard } from '../server/security/bruteForce';
import { SlidingWindowLimiter } from '../server/security/rateLimiter';
import {
  decodeRle,
  encodeRle,
  generateWorld,
  MAX_RLE_RUNS,
  measureWorldStorage,
  packWorldForFirestore,
  sanitizeWorldName,
  unpackWorldFromFirestore,
} from './worldGen';
import {
  addToBackpack,
  craftSpliceRecipe,
  createStarterBackpack,
  createStarterVaultStorage,
  depositToVault,
  getItemCount,
  packBackpackForFirestore,
  removeFromBackpack,
  unpackBackpackFromFirestore,
  withdrawFromVault,
} from './inventory';
import { canBreakBedrockOrExit, canEditWorld, canGiveItems, canModerate, hasMinRole } from './roles';
import { EMOTE_CATALOG, findEmoteCommand, parseAndExecuteCommand } from './commands';
import {
  absorbDropIntoCollector,
  canCollectorAttractDrop,
  clearCollectorFilter,
  consumeOneFromCollectorRemote,
  createDefaultCollector,
  depositToCollector,
  getCollectorKind,
  getCollectorMaxCapacity,
  isItemCompatibleWithCollector,
  withdrawFromCollector,
} from './collectors';
import { isDisplayBoxBlock, makeDisplayBoxKey } from './displayBox';
import { FISH_CATALOG, getFishCatchEffect, rollFishCatch } from './fishing';
import {
  COYOTE_DURATION,
  doesPlayerTouchDrop,
  findClearSpawnTile,
  isPlayerTrappedInSolid,
  JUMP_BUFFER_DURATION,
  stepPlayerPhysics,
  TILE_SIZE,
} from './physics';
import {
  buyGearSeed,
  buyShopOffer,
  computeTrashGemRefund,
  convertLockCurrency,
  evaluatePasswordStrength,
  getGearSeedPrice,
  getSupporterUpgradeCost,
  SUPPORTER_TIERS,
} from './shop';
import {
  buyWearable,
  computeGearBonuses,
  getActiveRodVisual,
  getEquipDramaticEffect,
  getStarterOwnedWearables,
  sanitizeStoredWearables,
  WEARABLE_CATALOG,
  WEARABLE_SLOT_META,
} from './wearables';
import {
  advanceComboStreak,
  computeHarvestYield,
  DEFAULT_SAPLING_GROW_MS,
  getTreeStage,
  type PlantedTree,
} from './farming';
import { MAX_BACKUP_FILE_BYTES, parseWorldBackup, serializeWorldBackup } from './backup';
import { getItemRarityStyle } from './rarity';
import {
  ALL_BLOCK_SEEDS,
  ALL_BLOCKS,
  ALL_GEAR_SEEDS,
  ALL_ITEMS,
  ALL_SEEDS,
  BLOCK_BY_ID,
  BLOCK_FOLDERS,
  GEAR_SEED_ID_OFFSET,
  LOCK_BLOCKS,
  SPLICE_RECIPES,
  canBlockHaveSeed,
  computeCanonicalSeedId,
  findSeedSpliceOutput,
  getBlock,
  getSeedIdForWearable,
  getWearableIdForSeed,
  isGaiaBeaconBlock,
  isGearSeedId,
  isMagplantBlock,
  isSeedId,
  isUnstableTesseractBlock,
} from '../assets/blocks/index';
import {
  canActorEditTile,
  computeAreaLockTiles,
  lockTileKey,
  type PlacedLock,
} from './locks';
import { parseDoorDestination } from './doors';
import { computeTreeGrowDurationMs, trySpliceTree } from './farming';
import type { PlayerActor } from './types';

test('block asset folders have unique IDs and O(1) lookup integrity (V5.1 = 3,591 blocks + 3,618 seeds = 7,209 items)', () => {
  const allowedFolders = new Set(['terrain', 'buildings', 'locks', 'nature', 'backgrounds']);
  assert.equal(BLOCK_FOLDERS.length, 5);
  assert.equal(ALL_BLOCKS.length, 3591);
  assert.equal(ALL_BLOCK_SEEDS.length, 3576);
  assert.equal(ALL_GEAR_SEEDS.length, 41);
  assert.equal(ALL_SEEDS.length, 3618);
  assert.equal(ALL_ITEMS.length, 7209);
  assert.equal(BLOCK_BY_ID.size, ALL_ITEMS.length);
  for (const item of ALL_ITEMS) {
    assert.ok(item.id >= 1 && item.id <= 9999, `Item ID out of Firestore bounds: ${item.id}`);
    assert.ok(allowedFolders.has(item.folder), `Unexpected folder for #${item.id}: ${item.folder}`);
  }
  for (const id of [
    50, 51, 52, 53, 54, 56, 57, 60, 61, 62, 63, 76, 77, 78, 85, 86, 90, 115,
    137, 142, 144, 146, 149, 150, 151, 152, 154, 155, 156, 163, 164,
    165, 172, 177, 182, 187, 191, 192, 193, 196, 197, 198, 201, 205, 206, 207, 208, 224,
    225, 245, 247, 254, 263, 276, 289, 295, 308, 316, 325, 326, 327, 351, 364, 386, 404,
    1001, 1004, 1010, 1017, 1034, 1076, 1077, 1146, 1165, 1196, 1205, 1208, 1224, 1245, 1351, 1404,
    2001, 2041,
    3000, 3001, 4600, 4601, 5638, 5639, 6610, 6611, 7188, 7189, 8060, 8061, 9418, 9419,
  ]) {
    assert.ok(BLOCK_BY_ID.has(id), `Expected V5.1 item #${id}`);
  }
  // Authentic Growtopia even/odd items.dat rule for IDs >= 3000 (Block = even, Seed = block + 1 odd)
  const extBlock = BLOCK_BY_ID.get(3000);
  const extSeed = BLOCK_BY_ID.get(3001);
  assert.ok(extBlock && !extBlock.isSeed);
  assert.ok(extSeed && extSeed.isSeed && extSeed.seedOf === 3000);
  // Locks (#197, #198, #325, #326, #327) must NEVER generate seeds or drop gems
  for (const lockId of [197, 198, 325, 326, 327]) {
    assert.equal(BLOCK_BY_ID.has(1000 + lockId), false);
    assert.deepEqual(BLOCK_BY_ID.get(lockId)?.gemRange, [0, 0]);
  }
});

test('scrypt password hashing & constant-time verification', () => {
  const hashA = hashPassword('StrongPass123!');
  const hashB = hashPassword('StrongPass123!');
  assert.notEqual(hashA.salt, hashB.salt);
  assert.notEqual(hashA.hash, hashB.hash);
  assert.equal(verifyPassword('StrongPass123!', hashA), true);
  assert.equal(verifyPassword('WrongPass123!', hashA), false);

  assert.equal(validatePasswordStrength('short1').valid, false);
  assert.equal(validatePasswordStrength('onlyletters').valid, false);
  assert.equal(validatePasswordStrength('123456789').valid, false);
  assert.equal(validatePasswordStrength('GrowVault99').valid, true);
});

test('HMAC-SHA256 session token signing, tamper detection, and expiry', () => {
  const secret = crypto.randomBytes(32);
  const { token } = signSessionToken(
    { sub: 'u1', username: 'raihanvgt', role: 'owner', tv: 2 },
    secret,
    5000
  );
  const verified = verifySessionToken(token, secret, Date.now());
  assert.ok(verified);
  assert.equal(verified.username, 'raihanvgt');
  assert.equal(verified.role, 'owner');
  assert.equal(verified.tv, 2);

  // Tampered payload rejected
  const parts = token.split('.');
  const fakePayload = Buffer.from(JSON.stringify({ ...verified, role: 'admin' })).toString('base64url');
  assert.equal(verifySessionToken(`${parts[0]}.${fakePayload}.${parts[2]}`, secret), null);

  // Wrong secret rejected
  assert.equal(verifySessionToken(token, crypto.randomBytes(32)), null);

  // Expired token rejected
  assert.equal(verifySessionToken(token, secret, Date.now() + 10_000), null);
});

test('BruteForceGuard locks account after 5 failures and resets on success', () => {
  const guard = new BruteForceGuard({
    maxAttempts: 5,
    baseLockoutMs: 60_000,
    maxLockoutMs: 600_000,
    windowMs: 300_000,
    ipMaxAttempts: 20,
  });
  const t0 = 1_000_000;
  for (let i = 1; i <= 4; i++) {
    const res = guard.recordFailure('10.0.0.1', 'raihanvgt', t0 + i * 100);
    assert.equal(res.allowed, true);
    assert.equal(res.remainingAttempts, 5 - i);
  }
  const locked = guard.recordFailure('10.0.0.1', 'raihanvgt', t0 + 500);
  assert.equal(locked.allowed, false);
  assert.ok(locked.retryAfterSeconds >= 59);

  // Subsequent check stays locked during cooldown
  const during = guard.check('10.0.0.1', 'raihanvgt', t0 + 10_000);
  assert.equal(during.allowed, false);

  // Unlocks after cooldown expires
  const after = guard.check('10.0.0.1', 'raihanvgt', t0 + 62_000);
  assert.equal(after.allowed, true);

  // Escalates 3x on second burst lockout
  for (let i = 0; i < 5; i++) {
    guard.recordFailure('10.0.0.1', 'raihanvgt', t0 + 63_000 + i * 10);
  }
  const secondLock = guard.check('10.0.0.1', 'raihanvgt', t0 + 64_000);
  assert.equal(secondLock.allowed, false);
  assert.ok(secondLock.retryAfterSeconds >= 170);

  // Manual unlock clears all lockouts
  assert.ok(guard.unlockAllForIp() >= 1);
  assert.equal(guard.check('10.0.0.1', 'raihanvgt', t0 + 64_000).allowed, true);
});

test('SlidingWindowLimiter caps requests per window and recovers after expiry', () => {
  const limiter = new SlidingWindowLimiter({
    name: 'test-auth',
    windowMs: 10_000,
    maxRequests: 3,
  });
  const t0 = 500_000;
  assert.equal(limiter.consume('1.2.3.4', t0).allowed, true);
  assert.equal(limiter.consume('1.2.3.4', t0 + 1000).allowed, true);
  assert.equal(limiter.consume('1.2.3.4', t0 + 2000).allowed, true);

  const blocked = limiter.consume('1.2.3.4', t0 + 3000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSeconds >= 7);

  // Different IP is unaffected
  assert.equal(limiter.consume('5.6.7.8', t0 + 3000).allowed, true);

  // Oldest timestamp expires at t0 + 10_001
  assert.equal(limiter.consume('1.2.3.4', t0 + 10_001).allowed, true);
});

test('RLE world compression is lossless, bounded, and saves storage', () => {
  assert.equal(sanitizeWorldName('my-world! 123'), 'MYWORLD123');
  for (const name of ['START', 'BUYWL', 'FARM', 'CAVE', 'TRADE', 'SKY', 'CUSTOM99']) {
    const world = generateWorld(name, 'uid_owner', 'raihanvgt');
    const packed = packWorldForFirestore(world);
    assert.ok(packed.fgIds.length <= MAX_RLE_RUNS);
    assert.ok(packed.bgIds.length <= MAX_RLE_RUNS);
    assert.equal(packed.fgIds.length, packed.fgLens.length);

    const unpacked = unpackWorldFromFirestore(packed);
    assert.deepEqual(Array.from(unpacked.fg), Array.from(world.fg));
    assert.deepEqual(Array.from(unpacked.bg), Array.from(world.bg));

    const stats = measureWorldStorage(world);
    assert.ok(stats.ratioPercent > 50, `Expected >50% compression on ${name}, got ${stats.ratioPercent}%`);
  }

  const tiny = new Uint16Array([1, 1, 1, 2, 2, 0, 5]);
  const rle = encodeRle(tiny);
  assert.deepEqual(rle.ids, [1, 2, 0, 5]);
  assert.deepEqual(rle.lens, [3, 2, 1, 1]);
  assert.deepEqual(Array.from(decodeRle(rle.ids, rle.lens, tiny.length)), Array.from(tiny));
});

test('inventory stack clamping, vault transfer, splice crafting, and Firestore packing', () => {
  const bag = createStarterBackpack();
  const vault = createStarterVaultStorage();

  // Add past 200 stack limit produces overflow
  const added = addToBackpack(bag, 1, 500);
  assert.equal(getItemCount(added.slots, 1), 200);
  assert.ok(added.overflow > 0);

  // Deposit to vault & withdraw back
  const dep = depositToVault(added.slots, vault, 1, 150);
  assert.equal(dep.moved, 150);
  assert.equal(getItemCount(dep.backpack, 1), 50);
  assert.equal(dep.vault.find((v) => v.blockId === 1)?.count, 150);

  const wit = withdrawFromVault(dep.backpack, dep.vault, 1, 100);
  assert.equal(wit.moved, 100);
  assert.equal(getItemCount(wit.backpack, 1), 150);
  assert.equal(wit.vault.find((v) => v.blockId === 1)?.count, 50);

  // Remove exact count drops slot
  const removed = removeFromBackpack([{ blockId: 23, count: 3 }], 23, 3);
  assert.equal(removed.removed, 3);
  assert.equal(removed.slots.length, 0);

  // Splice crafting checks ingredients
  const failSplice = craftSpliceRecipe([{ blockId: 1, count: 1 }], 'brick_craft');
  assert.equal(failSplice.ok, false);

  const okSplice = craftSpliceRecipe(
    [
      { blockId: 1, count: 2 },
      { blockId: 3, count: 2 },
    ],
    'brick_craft'
  );
  assert.equal(okSplice.ok, true);
  assert.equal(getItemCount(okSplice.slots, 11), 2);

  // Firestore parallel array round-trip
  const packed = packBackpackForFirestore(bag);
  assert.equal(packed.backpackIds.length, packed.backpackCounts.length);
  const unpacked = unpackBackpackFromFirestore(packed.backpackIds, packed.backpackCounts);
  assert.deepEqual(unpacked, bag);
});

test('RBAC roles and slash command permissions enforce strict boundaries', () => {
  assert.equal(hasMinRole('owner', 'admin'), true);
  assert.equal(hasMinRole('player', 'vip'), false);
  assert.equal(canGiveItems('moderator'), false);
  assert.equal(canGiveItems('admin'), true);

  assert.equal(canEditWorld('player', 'u2', { isLocked: true, ownerId: 'u1' }), false);
  assert.equal(canEditWorld('player', 'u1', { isLocked: true, ownerId: 'u1' }), true);
  assert.equal(canEditWorld('admin', 'u2', { isLocked: true, ownerId: 'u1' }), true);

  const baseCtx = {
    actorName: 'raihanvgt',
    actorId: 'u1',
    worldName: 'START',
    worldOwnerId: 'u1',
    worldWidth: 64,
    worldHeight: 36,
    gems: 500,
  };

  // Player cannot /give or /setrole
  assert.equal(parseAndExecuteCommand('/give world_lock 5', { ...baseCtx, role: 'player' }).ok, false);
  assert.equal(parseAndExecuteCommand('/setrole bob admin', { ...baseCtx, role: 'player' }).ok, false);
  assert.equal(parseAndExecuteCommand('/tp 10 10', { ...baseCtx, role: 'player' }).ok, false);

  // VIP can /tp
  const vipTp = parseAndExecuteCommand('/tp 20 12', { ...baseCtx, role: 'vip' });
  assert.equal(vipTp.ok, true);
  assert.deepEqual(vipTp.effect, { type: 'tp', tileX: 20, tileY: 12 });

  // Admin can /give but cannot promote someone to owner
  const adminGive = parseAndExecuteCommand('/give world_lock 10', { ...baseCtx, role: 'admin' });
  assert.equal(adminGive.ok, true);
  assert.deepEqual(adminGive.effect, {
    type: 'give',
    blockId: 23,
    blockName: 'World Lock',
    amount: 10,
  });
  assert.equal(parseAndExecuteCommand('/setrole bob owner', { ...baseCtx, role: 'admin' }).ok, false);

  // Owner can promote to owner
  assert.equal(parseAndExecuteCommand('/setrole bob owner', { ...baseCtx, role: 'owner' }).ok, true);
});

test('2D platformer physics handles landing, jump, and bounce pads without tunneling', () => {
  const world = generateWorld('START', 'u1', 'Tester');
  const player: PlayerActor = {
    x: world.spawnX * TILE_SIZE + 5,
    y: (world.spawnY - 2) * TILE_SIZE,
    vx: 0,
    vy: 0,
    w: 22,
    h: 28,
    facing: 1,
    grounded: false,
    inWater: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    walkDist: 0,
    scaleX: 1,
    scaleY: 1,
    punchTimer: 0,
    punchAngle: 0,
    hurtTimer: 0,
    displayName: 'Tester',
    role: 'player',
    avatarColor: '#2563EB',
  };

  const idle = { left: false, right: false, down: false, jumpHeld: false, jumpJustPressed: false, jumpJustReleased: false };
  for (let i = 0; i < 60; i++) {
    stepPlayerPhysics(player, world, idle, 1 / 60);
  }
  assert.equal(player.grounded, true);
  const groundBottom = player.y + player.h;
  assert.equal(Math.round(groundBottom), 18 * TILE_SIZE);

  // Jump takeoff
  const ev = stepPlayerPhysics(
    player,
    world,
    { ...idle, jumpHeld: true, jumpJustPressed: true },
    1 / 60
  );
  assert.equal(ev.jumped, true);
  assert.ok(player.vy < -400);
});

test('V2 Gem Store purchases and WL/DL/BGL lock conversions update currency cleanly', () => {
  const starter = createStarterBackpack();
  const baseSaplings = getItemCount(starter, 32);

  // Farmer pack costs 120 gems and grants +10 Gem Sapling (#32)
  const bought = buyShopOffer('farmer_pack', 350, starter);
  assert.equal(bought.ok, true);
  assert.equal(bought.gems, 230);
  assert.equal(getItemCount(bought.backpack, 32), baseSaplings + 10);

  // Insufficient gems rejected without mutating balance or bag
  const broke = buyShopOffer('luxury_pack', 100, starter);
  assert.equal(broke.ok, false);
  assert.equal(broke.gems, 100);

  // Lock conversion round-trips
  const toDl = convertLockCurrency('wl_to_dl', [{ blockId: 23, count: 120 }]);
  assert.equal(toDl.ok, true);
  assert.equal(getItemCount(toDl.backpack, 23), 20);
  assert.equal(getItemCount(toDl.backpack, 24), 1);

  const backWl = convertLockCurrency('dl_to_wl', toDl.backpack);
  assert.equal(backWl.ok, true);
  assert.equal(getItemCount(backWl.backpack, 23), 120);
  assert.equal(getItemCount(backWl.backpack, 24), 0);

  const toBgl = convertLockCurrency('dl_to_bgl', [{ blockId: 24, count: 100 }]);
  assert.equal(toBgl.ok, true);
  assert.equal(getItemCount(toBgl.backpack, 7188), 1);
  assert.equal(getItemCount(toBgl.backpack, 24), 0);

  const backDl = convertLockCurrency('bgl_to_dl', toBgl.backpack);
  assert.equal(backDl.ok, true);
  assert.equal(getItemCount(backDl.backpack, 24), 100);
  assert.equal(getItemCount(backDl.backpack, 7188), 0);

  assert.equal(convertLockCurrency('wl_to_dl', [{ blockId: 23, count: 50 }]).ok, false);
});

test('V2 farming growth stages, harvest yields, and combo streak multipliers', () => {
  const t0 = 10_000;
  const tree: PlantedTree = {
    tileKey: '5,17',
    tx: 5,
    ty: 17,
    blockId: 32,
    plantedAtMs: t0,
    growDurationMs: DEFAULT_SAPLING_GROW_MS,
  };
  assert.equal(getTreeStage(tree, t0 + 1000), 'seed');
  assert.equal(computeHarvestYield(tree, t0 + 1000).bonusGems, 0);

  assert.equal(getTreeStage(tree, t0 + 9000), 'sprout');
  assert.equal(computeHarvestYield(tree, t0 + 9000).bonusGems, 4);

  assert.equal(getTreeStage(tree, t0 + DEFAULT_SAPLING_GROW_MS), 'mature');
  const matureYield = computeHarvestYield(tree, t0 + DEFAULT_SAPLING_GROW_MS);
  assert.equal(matureYield.bonusGems, 18);
  assert.equal(matureYield.extraSaplings, 1);

  // Combo streak tiers: 1x -> 2x at 5 -> 3x at 10
  let combo = { count: 0, lastBreakAtMs: 0 };
  let mult = 1;
  for (let i = 1; i <= 10; i++) {
    const res = advanceComboStreak(combo, t0 + i * 500);
    combo = res.next;
    mult = res.multiplier;
    if (i === 4) assert.equal(res.multiplier, 1);
    if (i === 5) assert.equal(res.multiplier, 2);
  }
  assert.equal(mult, 3);
  // Reset after window expires
  const reset = advanceComboStreak(combo, t0 + 20_000);
  assert.equal(reset.next.count, 1);
  assert.equal(reset.multiplier, 1);
});

test('V2 RLE world backup export/import round-trips losslessly and rejects malformed inputs', () => {
  const world = generateWorld('BUYWL', 'uid_owner', 'raihanvgt');
  const json = serializeWorldBackup(world, { '14,17': '<b>Vending</b> WL/DL' });
  const parsed = parseWorldBackup(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.world.name, 'BUYWL');
    assert.equal(parsed.world.theme, 'sunset');
    assert.deepEqual(Array.from(parsed.world.fg), Array.from(world.fg));
    assert.deepEqual(Array.from(parsed.world.bg), Array.from(world.bg));
    // HTML angle brackets stripped
    assert.equal(parsed.signs['14,17'], 'bVending/b WL/DL');
  }

  assert.equal(parseWorldBackup('').ok, false);
  assert.equal(parseWorldBackup('{not json').ok, false);
  assert.equal(parseWorldBackup('x'.repeat(MAX_BACKUP_FILE_BYTES + 10)).ok, false);
  assert.equal(parseWorldBackup(JSON.stringify({ format: 'wrong' })).ok, false);

  // Invalid block ID rejected
  const env = JSON.parse(json);
  env.payload.fgIds[0] = 9998;
  assert.equal(parseWorldBackup(JSON.stringify(env)).ok, false);

  // Run sum mismatch rejected
  const envBadSum = JSON.parse(json);
  envBadSum.payload.fgLens[0] = envBadSum.payload.fgLens[0] + 1;
  assert.equal(parseWorldBackup(JSON.stringify(envBadSum)).ok, false);
});

test('V2 password strength evaluator and new slash commands', () => {
  assert.equal(evaluatePasswordStrength('').score, 0);
  assert.equal(evaluatePasswordStrength('abc').score, 1);
  assert.equal(evaluatePasswordStrength('password1').score, 2);
  assert.equal(evaluatePasswordStrength('GrowVault99').score, 3);
  assert.equal(evaluatePasswordStrength('GrowVault99!#Strong').score, 4);

  const ctx = {
    actorName: 'raihanvgt',
    actorId: 'u1',
    role: 'player' as const,
    worldName: 'START',
    worldOwnerId: 'u1',
    worldWidth: 64,
    worldHeight: 36,
    gems: 350,
  };
  assert.deepEqual(parseAndExecuteCommand('/shop', ctx).effect, { type: 'open_modal', modal: 'shop' });
  assert.deepEqual(parseAndExecuteCommand('/map', ctx).effect, { type: 'toggle_minimap' });
  assert.deepEqual(parseAndExecuteCommand('/export', ctx).effect, { type: 'export_world' });
  assert.deepEqual(parseAndExecuteCommand('/dl', ctx).effect, { type: 'convert_lock', kind: 'wl_to_dl' });
  assert.deepEqual(parseAndExecuteCommand('/bgl', ctx).effect, { type: 'convert_lock', kind: 'dl_to_bgl' });
  const skinRes = parseAndExecuteCommand('/skin emerald', ctx);
  assert.equal(skinRes.ok, true);
  assert.equal(skinRes.effect.type, 'skin');

  // /kickall is strictly owner-only
  assert.equal(parseAndExecuteCommand('/kickall', ctx).ok, false);
  assert.equal(parseAndExecuteCommand('/kickall', { ...ctx, role: 'admin' }).ok, false);
  assert.deepEqual(parseAndExecuteCommand('/kickall', { ...ctx, role: 'owner' }).effect, { type: 'kickall' });
});

test('V2.01 lock gem exploit fix: ALL lock blocks strictly have gemRange [0, 0] and no farmable gem-exploit seeds', () => {
  assert.ok(LOCK_BLOCKS.length >= 10);
  for (const lk of LOCK_BLOCKS) {
    assert.deepEqual(lk.gemRange, [0, 0], `Lock ${lk.name} (#${lk.id}) MUST drop 0 gems!`);
    if (lk.id < 3000) {
      assert.equal(BLOCK_BY_ID.has(1000 + lk.id), false, `Lock ${lk.name} must not have a farmable seed`);
    } else {
      const canonicalSeed = BLOCK_BY_ID.get(lk.id + 1);
      if (canonicalSeed) {
        assert.deepEqual(canonicalSeed.gemRange, [0, 0]);
        assert.ok(!canonicalSeed.isFarmable, `Lock seed #${canonicalSeed.id} must not be farmable`);
      }
    }
  }
});

test('V2.01 BFS area locks, access list, public toggle, and stranger isolation', () => {
  const world = generateWorld('START', 'owner_1', 'OwnerGuy');
  world.isLocked = false;
  const locks = new Map<string, PlacedLock>();

  // Small Lock (#20) caps at 10 tiles and never locks Bedrock (#4) or Main Door (#17)
  const smallTiles = computeAreaLockTiles(world, 32, 16, 10, false, locks.values());
  assert.equal(smallTiles.length, 10);
  assert.equal(smallTiles.includes(lockTileKey(32, 17)), false); // Main door excluded
  assert.equal(smallTiles.includes(lockTileKey(32, 18)), false); // Bedrock excluded

  const bigTiles = computeAreaLockTiles(world, 10, 15, 48, false, locks.values());
  assert.equal(bigTiles.length, 48);

  const hugeTiles = computeAreaLockTiles(world, 50, 15, 200, false, locks.values());
  assert.equal(hugeTiles.length, 200);

  const sl: PlacedLock = {
    tileKey: lockTileKey(32, 16),
    tx: 32,
    ty: 16,
    blockId: 20,
    ownerId: 'u_alice',
    ownerName: 'Alice',
    isPublic: false,
    ignoreEmptyAir: false,
    accessList: ['BobBuilder'],
    tiles: smallTiles,
  };
  locks.set(sl.tileKey, sl);

  // Adjacent lock must never steal tiles already claimed by Alice's Small Lock
  const neighborTiles = computeAreaLockTiles(world, 33, 16, 10, false, locks.values());
  const aliceSet = new Set(smallTiles);
  for (const tk of neighborTiles) {
    if (tk !== lockTileKey(33, 16)) {
      assert.equal(aliceSet.has(tk), false, `Neighbor lock overlapped Alice tile ${tk}`);
    }
  }

  const protectedTile = smallTiles.find((k) => k !== sl.tileKey)!;
  const [ptx, pty] = protectedTile.split(',').map(Number);

  // Owner & access-list friend allowed; stranger blocked
  assert.equal(canActorEditTile(world, ptx, pty, 'u_alice', 'Alice', 'player', locks).allowed, true);
  assert.equal(canActorEditTile(world, ptx, pty, 'u_bob', 'bobbuilder', 'player', locks).allowed, true);
  assert.equal(canActorEditTile(world, ptx, pty, 'u_eve', 'Eve', 'player', locks).allowed, false);

  // Even trusted friend cannot break the lock block itself!
  assert.equal(canActorEditTile(world, 32, 16, 'u_bob', 'BobBuilder', 'player', locks, true).allowed, false);

  // Admin overrides, and public toggle allows stranger on area tile
  assert.equal(canActorEditTile(world, ptx, pty, 'u_adm', 'Admin', 'admin', locks).allowed, true);
  sl.isPublic = true;
  assert.equal(canActorEditTile(world, ptx, pty, 'u_eve', 'Eve', 'player', locks).allowed, true);
});

test('V2.01 Growtopia tree splicing, universal harvest yields, and door destination parser', () => {
  // Order-independent live Seed A + Seed B splicing
  const g1 = trySpliceTree(1, 3);
  const g2 = findSeedSpliceOutput(3, 1);
  assert.ok(g1 !== null && g1 === g2);
  const w1 = trySpliceTree(1, 34);
  const w2 = trySpliceTree(34, 1);
  assert.ok(w1 !== null && w1 === w2);
  assert.equal(trySpliceTree(999, 998), null);

  // Universal farmable tree yield (Laser Grid #76)
  const dur = computeTreeGrowDurationMs(76);
  assert.ok(dur >= 8000 && dur <= 50_000);
  const t0 = 50_000;
  const lgTree: PlantedTree = {
    tileKey: '47,17',
    tx: 47,
    ty: 17,
    blockId: 76,
    plantedAtMs: t0,
    growDurationMs: dur,
    fruitCount: 4,
  };
  const early = computeHarvestYield(lgTree, t0 + 1000);
  assert.equal(early.stage, 'seed');
  assert.equal(early.blocksDropped, 0);
  assert.equal(early.seedsDropped, 1);

  const ripe = computeHarvestYield(lgTree, t0 + dur + 500);
  assert.equal(ripe.stage, 'mature');
  assert.equal(ripe.blocksDropped, 4);
  assert.equal(ripe.seedsDropped, 2); // Farmables return 2 seeds!
  assert.ok(ripe.bonusGems > 0);

  // Door destination parser
  assert.deepEqual(parseDoorDestination(''), { kind: 'none' });
  assert.deepEqual(parseDoorDestination(':room2'), { kind: 'same_world', targetId: 'ROOM2' });
  assert.deepEqual(parseDoorDestination('buywl'), { kind: 'world', worldName: 'BUYWL' });
  assert.deepEqual(parseDoorDestination('farm:top'), { kind: 'world', worldName: 'FARM', targetId: 'TOP' });
});

test('V2.02 physics: hold-to-jump, buffered tap jump, coyote window, and mod fly/ghost/frozen/speedMult', () => {
  assert.ok(COYOTE_DURATION >= 0.14);
  assert.ok(JUMP_BUFFER_DURATION >= 0.17);

  const world = generateWorld('START', 'u1', 'Tester');
  const makePlayer = (): PlayerActor => ({
    x: world.spawnX * TILE_SIZE + 5,
    y: (world.spawnY - 1) * TILE_SIZE,
    vx: 0,
    vy: 0,
    w: 22,
    h: 28,
    facing: 1,
    grounded: false,
    inWater: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    walkDist: 0,
    scaleX: 1,
    scaleY: 1,
    punchTimer: 0,
    punchAngle: 0,
    hurtTimer: 0,
    displayName: 'Tester',
    role: 'moderator',
    avatarColor: '#2563EB',
  });
  const idle = { left: false, right: false, down: false, jumpHeld: false, jumpJustPressed: false, jumpJustReleased: false };

  // Settle on ground, then hold-to-jump (jumpHeld=true WITHOUT jumpJustPressed) auto-hops!
  const p = makePlayer();
  for (let i = 0; i < 60; i++) stepPlayerPhysics(p, world, idle, 1 / 60);
  assert.equal(p.grounded, true);
  const autoHop = stepPlayerPhysics(p, world, { ...idle, jumpHeld: true }, 1 / 60);
  assert.equal(autoHop.jumped, true);
  assert.ok(p.vy < -400);

  // Frozen halts horizontal movement and blocks jump
  const pf = makePlayer();
  for (let i = 0; i < 60; i++) stepPlayerPhysics(pf, world, idle, 1 / 60);
  const startX = pf.x;
  const fEv = stepPlayerPhysics(pf, world, { ...idle, right: true, jumpHeld: true, jumpJustPressed: true, frozen: true }, 1 / 60);
  assert.equal(fEv.jumped, false);
  assert.equal(pf.x, startX);

  // Fly moves upwards while holding jump
  const pfly = makePlayer();
  const flyY0 = pfly.y;
  for (let i = 0; i < 15; i++) {
    stepPlayerPhysics(pfly, world, { ...idle, jumpHeld: true, fly: true }, 1 / 60);
  }
  assert.ok(pfly.y < flyY0 - 40, 'Fly mode should climb upward smoothly');

  // Ghost noclips directly through a solid wall column
  const pghost = makePlayer();
  const wallTx = world.spawnX + 1;
  world.fg[(world.spawnY - 1) * world.width + wallTx] = 11; // Solid Brick
  const gx0 = pghost.x;
  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(pghost, world, { ...idle, right: true, ghost: true }, 1 / 60);
  }
  assert.ok(pghost.x > gx0 + TILE_SIZE * 1.5, 'Ghost mode should noclip through solid blocks');

  // speedMult accelerates player faster than baseline
  const pNorm = makePlayer();
  const pFast = makePlayer();
  for (let i = 0; i < 60; i++) {
    stepPlayerPhysics(pNorm, world, idle, 1 / 60);
    stepPlayerPhysics(pFast, world, idle, 1 / 60);
  }
  for (let i = 0; i < 10; i++) {
    stepPlayerPhysics(pNorm, world, { ...idle, left: true, speedMult: 1 }, 1 / 60);
    stepPlayerPhysics(pFast, world, { ...idle, left: true, speedMult: 2.2 }, 1 / 60);
  }
  assert.ok(Math.abs(pFast.vx) > Math.abs(pNorm.vx) * 1.4, 'speedMult should raise walk velocity');
});

test('V2.02 21 animated Growtopia emotes and command aliases', () => {
  assert.equal(EMOTE_CATALOG.length, 21);
  const ctx = {
    actorName: 'raihanvgt',
    actorId: 'u1',
    role: 'player' as const,
    worldName: 'START',
    worldOwnerId: 'u1',
    worldWidth: 64,
    worldHeight: 36,
    gems: 500,
  };

  for (const em of EMOTE_CATALOG) {
    assert.equal(findEmoteCommand(em.cmd)?.id, em.id);
    const res = parseAndExecuteCommand(`/${em.cmd}`, ctx);
    assert.equal(res.ok, true, `Emote /${em.cmd} should succeed`);
    assert.equal(res.effect.type, 'emote');
    if (res.effect.type === 'emote') {
      assert.equal(res.effect.emote, em.id);
    }
  }

  // Aliases & optional inline speech text
  const lol = parseAndExecuteCommand('/lol wkwk mantap', ctx);
  assert.equal(lol.ok, true);
  assert.deepEqual(lol.effect, { type: 'emote', emote: 'laugh', speech: 'wkwk mantap' });

  const sad = parseAndExecuteCommand('/sad', ctx);
  assert.equal(sad.ok, true);
  assert.equal(sad.effect.type, 'emote');
  if (sad.effect.type === 'emote') assert.equal(sad.effect.emote, 'cry');

  const list = parseAndExecuteCommand('/emotes', ctx);
  assert.equal(list.ok, true);
  assert.ok(list.lines.some((l) => l.includes('/dance') || l.includes('21')));
});

test('V2.02 expanded player utility, VIP, moderator, admin, and owner commands + RBAC', () => {
  assert.equal(canModerate('player'), false);
  assert.equal(canModerate('vip'), false);
  assert.equal(canModerate('moderator'), true);
  assert.equal(canModerate('admin'), true);
  assert.equal(canModerate('owner'), true);

  const base = {
    actorName: 'raihanvgt',
    actorId: 'u1',
    worldName: 'START',
    worldOwnerId: 'u1',
    worldWidth: 64,
    worldHeight: 36,
    gems: 500,
  };
  const asPlayer = { ...base, role: 'player' as const };
  const asVip = { ...base, role: 'vip' as const };
  const asMod = { ...base, role: 'moderator' as const };
  const asAdmin = { ...base, role: 'admin' as const };
  const asOwner = { ...base, role: 'owner' as const };

  // Player utilities
  const findRes = parseAndExecuteCommand('/find magplant', asPlayer);
  assert.equal(findRes.ok, true);
  assert.ok(findRes.lines.some((l) => l.includes('146') && l.toLowerCase().includes('magplant')));

  const recipeRes = parseAndExecuteCommand('/recipe magplant', asPlayer);
  assert.equal(recipeRes.ok, true);

  const rollRes = parseAndExecuteCommand('/roll 20', asPlayer);
  assert.equal(rollRes.ok, true);

  const sbRes = parseAndExecuteCommand('/sb Halo dunia!', asPlayer);
  assert.equal(sbRes.ok, true);
  assert.deepEqual(sbRes.effect, { type: 'broadcast', scope: 'sb', text: 'Halo dunia!' });

  // VIP commands blocked for player
  assert.equal(parseAndExecuteCommand('/nick ProFarmer', asPlayer).ok, false);
  assert.equal(parseAndExecuteCommand('/nick ProFarmer', asVip).ok, true);

  // Moderator commands blocked for VIP, allowed for Moderator
  for (const cmd of ['/fly', '/ghost', '/invis', '/mute bob 5 spam', '/freeze bob', '/ipban 10.0.0.9']) {
    assert.equal(parseAndExecuteCommand(cmd, asVip).ok, false, `VIP must not run ${cmd}`);
    assert.equal(parseAndExecuteCommand(cmd, asMod).ok, true, `Moderator should run ${cmd}`);
  }
  assert.deepEqual(parseAndExecuteCommand('/fly', asMod).effect, { type: 'toggle_mod_flag', flag: 'fly' });
  assert.deepEqual(parseAndExecuteCommand('/ghost', asMod).effect, { type: 'toggle_mod_flag', flag: 'ghost' });
  assert.deepEqual(parseAndExecuteCommand('/ipban 10.0.0.9', asMod).effect, { type: 'ipban', ip: '10.0.0.9', banned: true });

  // Admin commands blocked for Moderator, allowed for Admin
  for (const cmd of ['/growall', '/speed 2', '/cleardrops']) {
    assert.equal(parseAndExecuteCommand(cmd, asMod).ok, false, `Mod must not run ${cmd}`);
    assert.equal(parseAndExecuteCommand(cmd, asAdmin).ok, true, `Admin should run ${cmd}`);
  }
  assert.deepEqual(parseAndExecuteCommand('/speed 2', asAdmin).effect, { type: 'set_speed', multiplier: 2 });

  // Owner commands blocked for Admin, allowed for Owner
  assert.equal(parseAndExecuteCommand('/servermsg Maintenance', asAdmin).ok, false);
  assert.deepEqual(parseAndExecuteCommand('/servermsg Maintenance', asOwner).effect, {
    type: 'broadcast',
    scope: 'server',
    text: 'Maintenance',
  });
  assert.equal(parseAndExecuteCommand('/unlockall', asAdmin).ok, false);
  assert.deepEqual(parseAndExecuteCommand('/unlockall', asOwner).effect, { type: 'unlockall' });
});

test('4-way lava/acid hazard blocks pass-through from left, right, top, and bottom', () => {
  const world = generateWorld('START', 'u1', 'Tester');
  const makeP = (x: number, y: number): PlayerActor => ({
    x,
    y,
    vx: 0,
    vy: 0,
    w: 22,
    h: 28,
    facing: 1,
    grounded: true,
    inWater: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    walkDist: 0,
    scaleX: 1,
    scaleY: 1,
    punchTimer: 0,
    punchAngle: 0,
    hurtTimer: 0,
    displayName: 'Tester',
    role: 'player',
    avatarColor: '#2563EB',
  });
  const idle = { left: false, right: false, down: false, jumpHeld: false, jumpJustPressed: false, jumpJustReleased: false };

  // Place Magma Lava (#34) on ground level to the right of spawn
  const lavaTx = 33;
  const lavaTy = 17;
  world.fg[lavaTy * world.width + lavaTx] = 34;

  // Walking RIGHT into lava must bounce back and NEVER enter lava tile
  const pRight = makeP(lavaTx * TILE_SIZE - 24, lavaTy * TILE_SIZE + 4);
  pRight.vx = 200;
  const evR = stepPlayerPhysics(pRight, world, { ...idle, right: true }, 1 / 60);
  assert.equal(evR.lavaHit, true);
  assert.ok(pRight.x + pRight.w <= lavaTx * TILE_SIZE, 'Player must not clip right into lava');
  assert.ok(pRight.vx < 0, 'Player must be knocked back left from lava');

  // Walking LEFT into Acid Pool (#117) must bounce back right
  world.fg[lavaTy * world.width + lavaTx] = 117;
  const pLeft = makeP((lavaTx + 1) * TILE_SIZE + 1, lavaTy * TILE_SIZE + 4);
  pLeft.vx = -200;
  const evL = stepPlayerPhysics(pLeft, world, { ...idle, left: true }, 1 / 60);
  assert.equal(evL.lavaHit, true);
  assert.ok(pLeft.x >= (lavaTx + 1) * TILE_SIZE, 'Player must not clip left into acid');
  assert.ok(pLeft.vx > 0, 'Player must be knocked back right from acid');

  // Jumping UP into overhead lava must push downward & trigger lavaHit
  world.fg[15 * world.width + 31] = 34;
  const pUp = makeP(31 * TILE_SIZE + 4, 16 * TILE_SIZE + 1);
  pUp.grounded = false;
  pUp.vy = -420;
  const evU = stepPlayerPhysics(pUp, world, idle, 1 / 60);
  assert.equal(evU.lavaHit, true);
  assert.ok(pUp.vy > 0, 'Overhead lava must push player downward');
});

test('water full-body detection triggers splash drag, buoyancy cap, and ghost moves downward through ground', () => {
  const world = generateWorld('START', 'u1', 'Tester');
  // Pond at x=3..6, y=18 in START
  const p: PlayerActor = {
    x: 4 * TILE_SIZE + 5,
    y: 17 * TILE_SIZE + 6,
    vx: 0,
    vy: 500,
    w: 22,
    h: 28,
    facing: 1,
    grounded: false,
    inWater: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    walkDist: 0,
    scaleX: 1,
    scaleY: 1,
    punchTimer: 0,
    punchAngle: 0,
    hurtTimer: 0,
    displayName: 'Tester',
    role: 'moderator',
    avatarColor: '#2563EB',
  };
  const idle = { left: false, right: false, down: false, jumpHeld: false, jumpJustPressed: false, jumpJustReleased: false };

  const ev = stepPlayerPhysics(p, world, idle, 1 / 60);
  assert.equal(p.inWater, true);
  assert.equal(ev.waterSplash, true);
  assert.ok(p.vy <= 120, `Water entry drag should cushion fall speed, got ${p.vy}`);

  // Ghost mode moves DOWN cleanly through solid dirt & bedrock
  const pg: PlayerActor = { ...p, x: 32 * TILE_SIZE + 4, y: 17 * TILE_SIZE, vx: 0, vy: 0, inWater: false };
  const startY = pg.y;
  for (let i = 0; i < 30; i++) {
    stepPlayerPhysics(pg, world, { ...idle, down: true, ghost: true }, 1 / 60);
  }
  assert.ok(pg.y > startY + TILE_SIZE * 3, `Ghost with down=true must descend through solid ground, delta=${pg.y - startY}`);

  // Locked private door callback blocks horizontal walk, while unlocked passes cleanly
  const pd: PlayerActor = { ...p, x: 27 * TILE_SIZE + 9, y: 17 * TILE_SIZE + 4, vx: 180, vy: 0, grounded: true, inWater: false };
  stepPlayerPhysics(pd, world, { ...idle, right: true, isTileBlocked: (tx, ty) => tx === 28 && ty === 17 }, 1 / 60);
  assert.ok(pd.x + pd.w <= 28 * TILE_SIZE, 'Locked private door must block unauthorized player');

  const pdOpen: PlayerActor = { ...p, x: 27 * TILE_SIZE + 9, y: 17 * TILE_SIZE + 4, vx: 180, vy: 0, grounded: true, inWater: false };
  stepPlayerPhysics(pdOpen, world, { ...idle, right: true, isTileBlocked: () => false }, 1 / 60);
  assert.ok(pdOpen.x + pdOpen.w > 28 * TILE_SIZE, 'Open/authorized door must allow player through');
});

test('direct hitbox drop collection: never collects before character physically touches item', () => {
  const player = { x: 100, y: 100, w: 22, h: 28 }; // x: 100..122, y: 100..128
  // Drop 1 tile away (32px to the right of player right edge) -> NOT touching!
  assert.equal(doesPlayerTouchDrop(player, 154, 114, 'block'), false);
  assert.equal(doesPlayerTouchDrop(player, 154, 114, 'gem'), false);
  // Drop nearby (12px gap from player edge — old magnet would have vacuumed this!) -> NOT touching!
  assert.equal(doesPlayerTouchDrop(player, 134, 114, 'block'), false);
  assert.equal(doesPlayerTouchDrop(player, 134, 114, 'gem'), false);
  // Drop touching right edge of player hitbox -> COLLECTS!
  assert.equal(doesPlayerTouchDrop(player, 127, 114, 'block'), true);
  assert.equal(doesPlayerTouchDrop(player, 126, 114, 'gem'), true);
  // Drop centered inside player hitbox -> COLLECTS!
  assert.equal(doesPlayerTouchDrop(player, 111, 114, 'block'), true);
});

test('V3.5 all blocks have seeds (except locks) and dev/mod bedrock & door exit break rights', () => {
  const commonRarity = getItemRarityStyle(5);
  assert.equal(commonRarity.tier, 'common');
  assert.equal(commonRarity.borderColor, '#64748B');

  const mythicRarity = getItemRarityStyle(99);
  assert.equal(mythicRarity.tier, 'mythic');

  // Magplant 5000 (#146), Bedrock (#4), and Main Door (#17) have their own paired seeds
  const magplant = BLOCK_BY_ID.get(146);
  assert.ok(magplant);
  assert.equal(canBlockHaveSeed(magplant), true);
  assert.ok(ALL_SEEDS.some((s) => s.seedOf === 146));
  assert.ok(BLOCK_BY_ID.has(1146)); // Magplant Seed

  const bedrock = BLOCK_BY_ID.get(4);
  assert.ok(bedrock);
  assert.equal(canBlockHaveSeed(bedrock), true);
  assert.ok(BLOCK_BY_ID.has(1004)); // Bedrock Seed

  const mainDoor = BLOCK_BY_ID.get(17);
  assert.ok(mainDoor);
  assert.equal(canBlockHaveSeed(mainDoor), true);
  assert.ok(BLOCK_BY_ID.has(1017)); // Main Door Seed

  // Dev (owner, admin) & Mod (moderator) can break bedrock and door exit, players cannot
  assert.equal(canBreakBedrockOrExit('owner'), true);
  assert.equal(canBreakBedrockOrExit('admin'), true);
  assert.equal(canBreakBedrockOrExit('moderator'), true);
  assert.equal(canBreakBedrockOrExit('vip'), false);
  assert.equal(canBreakBedrockOrExit('player'), false);

  const world = generateWorld('TEST', 'u1', 'Owner');
  world.fg[0] = 4; // Bedrock
  assert.equal(canActorEditTile(world, 0, 0, 'u_mod', 'ModUser', 'moderator', new Map()).allowed, true);
  assert.equal(canActorEditTile(world, 0, 0, 'u_dev', 'DevAdmin', 'admin', new Map()).allowed, true);
  world.fg[0] = 17; // Main Door
  assert.equal(canActorEditTile(world, 0, 0, 'u_mod', 'ModUser', 'moderator', new Map()).allowed, true);
  assert.equal(canActorEditTile(world, 0, 0, 'u_dev', 'DevAdmin', 'admin', new Map()).allowed, true);
});

test('V3.6 Display Box IDs, Fishing catalog rewards, dramatic rarity effect scaling, and /kill + /fish commands', () => {
  // Exact Display Box (#19) & Mannequin (#96, #145) IDs only (NOT terrain #138-140)
  assert.equal(isDisplayBoxBlock(19), true);
  assert.equal(isDisplayBoxBlock(96), true);
  assert.equal(isDisplayBoxBlock(145), true);
  assert.equal(isDisplayBoxBlock(1), false);
  assert.equal(isDisplayBoxBlock(138), false);
  assert.equal(isDisplayBoxBlock(139), false);
  assert.equal(makeDisplayBoxKey(12, 17), '12,17');

  // Every fishing bonus block exists in BLOCK_BY_ID and Coral Block (#71) replaced Red Sand (#70)
  for (const fish of FISH_CATALOG) {
    assert.ok(fish.gemsReward > 0);
    assert.ok(fish.weightMax >= fish.weightMin);
    if (fish.bonusBlockId !== undefined) {
      assert.ok(BLOCK_BY_ID.has(fish.bonusBlockId), `Missing bonus block #${fish.bonusBlockId}`);
      assert.notEqual(fish.bonusBlockId, 70, 'Bonus block should not be Red Sand #70');
    }
  }
  const rolled = rollFishCatch();
  assert.ok(rolled.weight >= rolled.fish.weightMin && rolled.weight <= rolled.fish.weightMax);

  // Dramatic catch effects scale monotonically from Common -> Mythic
  const tiers = [5, 18, 40, 65, 88, 99].map((r) => getFishCatchEffect(r));
  for (let i = 1; i < tiers.length; i++) {
    assert.ok(tiers[i].trauma > tiers[i - 1].trauma, `trauma should increase at tier ${tiers[i].tier}`);
    assert.ok(
      tiers[i].particleCount > tiers[i - 1].particleCount,
      `particleCount should increase at tier ${tiers[i].tier}`
    );
    assert.ok(
      tiers[i].flashAlpha > tiers[i - 1].flashAlpha,
      `flashAlpha should increase at tier ${tiers[i].tier}`
    );
    assert.ok(
      tiers[i].bannerDurationMs > tiers[i - 1].bannerDurationMs,
      `bannerDurationMs should increase at tier ${tiers[i].tier}`
    );
  }
  assert.equal(tiers[0].dramaticRays, false);
  assert.equal(tiers[5].dramaticRays, true);
  assert.equal(tiers[5].soundName, 'catch_mythic');

  // /kill and /fish commands work for regular players
  const ctx = {
    actorName: 'Fisher',
    actorId: 'u9',
    role: 'player' as const,
    worldName: 'START',
    worldOwnerId: 'u1',
    worldWidth: 64,
    worldHeight: 36,
    gems: 100,
  };
  assert.deepEqual(parseAndExecuteCommand('/kill', ctx).effect, { type: 'kill_self' });
  assert.deepEqual(parseAndExecuteCommand('/die', ctx).effect, { type: 'kill_self' });
  assert.deepEqual(parseAndExecuteCommand('/fish', ctx).effect, { type: 'equip_rod' });
  assert.deepEqual(parseAndExecuteCommand('/mancing', ctx).effect, { type: 'equip_rod' });

  // Starter backpack ships with Display Box (#19) and Water (#36)
  const bag = createStarterBackpack();
  assert.ok(getItemCount(bag, 19) >= 1);
  assert.ok(getItemCount(bag, 36) >= 8);
});

test('V3.7 wearables catalog, starter slots, bonuses, purchases, dramatic equip VFX & commands', () => {
  // Unique IDs across all 41 wearables covering every slot (hand/shirt/shoes/hat/hair/back/ances)
  assert.equal(WEARABLE_CATALOG.length, 41);
  const idSet = new Set(WEARABLE_CATALOG.map((w) => w.id));
  assert.equal(idSet.size, WEARABLE_CATALOG.length);

  const starterOwned = getStarterOwnedWearables();
  for (const meta of WEARABLE_SLOT_META) {
    const inSlot = WEARABLE_CATALOG.filter((w) => w.slot === meta.slot);
    assert.ok(inSlot.length >= 4, `slot ${meta.slot} should have >= 4 items`);
    assert.ok(
      inSlot.some((w) => starterOwned.includes(w.id)),
      `slot ${meta.slot} should include at least 1 starter-owned item`
    );
  }

  // Must include rods AND weapons inside hand slot
  assert.ok(WEARABLE_CATALOG.filter((w) => w.slot === 'hand' && w.subtype === 'rod').length >= 3);
  assert.ok(WEARABLE_CATALOG.filter((w) => w.slot === 'hand' && w.subtype === 'weapon').length >= 4);

  // Passive stat stacking & safety caps
  const mythicLoadout = {
    hand: 'rod_mythic',
    shirt: 'shirt_nebula',
    shoes: 'shoes_angel',
    hat: 'hat_crown',
    hair: 'hair_inferno',
    back: 'wing_rainbow',
    ances: 'ances_tesseract',
  };
  const bonuses = computeGearBonuses(mythicLoadout);
  assert.ok(bonuses.fishingLuck >= 30 && bonuses.fishingLuck <= 40);
  assert.ok(bonuses.gemBonusPct > 0.5 && bonuses.gemBonusPct <= 0.85);
  assert.ok(bonuses.jumpBonus > 0.2 && bonuses.jumpBonus <= 0.32);
  assert.ok(bonuses.hpRegenBonus > 5);

  const rodVis = getActiveRodVisual({ hand: 'rod_mythic' });
  assert.equal(rodVis.id, 'rod_mythic');
  assert.equal(rodVis.isShimmer, true);
  assert.ok(rodVis.luckBonus >= 20);

  // rollFishCatch handles positive/extreme/NaN luck safely
  for (const luck of [0, 15, 40, 999, -5, Number.NaN]) {
    const r = rollFishCatch(luck);
    assert.ok(r.fish && r.weight >= r.fish.weightMin && r.weight <= r.fish.weightMax);
  }

  // Buy validation rejects insufficient gems and duplicate ownership
  const failPoor = buyWearable('rod_mythic', 100, starterOwned);
  assert.equal(failPoor.ok, false);
  assert.equal(failPoor.gems, 100);

  const okBuy = buyWearable('rod_gold', 1000, starterOwned);
  assert.equal(okBuy.ok, true);
  assert.equal(okBuy.gems, 1000 - 420);
  assert.ok(okBuy.ownedIds.includes('rod_gold'));

  const failDup = buyWearable('rod_gold', 1000, okBuy.ownedIds);
  assert.equal(failDup.ok, false);

  // Stored wearable sanitizer strips unknown IDs and mismatched slots
  const sanitized = sanitizeStoredWearables({
    owned: ['bad_id', 'hat_crown'],
    equipped: { hat: 'hat_crown', back: 'hat_crown', ances: 'unowned_id' },
  });
  assert.ok(sanitized.owned.includes('hat_crown'));
  assert.equal(sanitized.owned.includes('bad_id'), false);
  assert.equal(sanitized.equipped.hat, 'hat_crown');
  assert.equal(sanitized.equipped.back, undefined);
  assert.equal(sanitized.equipped.ances, undefined);

  // Equip transformation effects scale monotonically from Common -> Mythic
  const eqTiers = [5, 18, 40, 65, 88, 99].map((r) => getEquipDramaticEffect(r));
  for (let i = 1; i < eqTiers.length; i++) {
    assert.ok(eqTiers[i].particleCount > eqTiers[i - 1].particleCount);
    assert.ok(eqTiers[i].flashAlpha > eqTiers[i - 1].flashAlpha);
    assert.ok(eqTiers[i].beamDuration > eqTiers[i - 1].beamDuration);
  }
  assert.equal(eqTiers[5].soundName, 'equip_mythic');
  assert.equal(eqTiers[5].announceInChat, true);

  // /gear opens Wardrobe for everyone; /givegear requires admin/owner
  const playerCtx = {
    actorName: 'Guest1',
    actorId: 'u10',
    role: 'player' as const,
    worldName: 'START',
    worldOwnerId: 'u1',
    worldWidth: 64,
    worldHeight: 36,
    gems: 200,
  };
  assert.deepEqual(parseAndExecuteCommand('/gear', playerCtx).effect, {
    type: 'open_modal',
    modal: 'avatar',
  });
  assert.equal(parseAndExecuteCommand('/givegear all', playerCtx).ok, false);
  assert.deepEqual(
    parseAndExecuteCommand('/givegear all', { ...playerCtx, role: 'admin' }).effect,
    { type: 'give_gear', targetId: 'all' }
  );
});

test('V3.8 fishing catalog has zero Unicode emojis, globalAnnounce on legendary/mythic, and monotonic aura VFX scaling', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}✨✦★♪⚡💀🎣👕🎉🎲🎡🪙❄️🔥😈☢️👑💓]/u;
  for (const fish of FISH_CATALOG) {
    assert.equal('emoji' in fish, false, `fish ${fish.id} must not have emoji field`);
    assert.equal(emojiRe.test(fish.name), false, `fish name ${fish.name} must not contain emoji`);
    assert.equal(emojiRe.test(fish.description), false, `fish description for ${fish.id} must not contain emoji`);
  }

  const rarities = [8, 22, 45, 70, 88, 99];
  const fxList = rarities.map((r) => getFishCatchEffect(r));
  for (const fx of fxList) {
    assert.equal(emojiRe.test(fx.headline), false, `headline "${fx.headline}" must not contain emoji`);
  }

  // globalAnnounce strictly true for Legendary & Mythic only
  assert.equal(getFishCatchEffect(8).globalAnnounce, false);
  assert.equal(getFishCatchEffect(22).globalAnnounce, false);
  assert.equal(getFishCatchEffect(45).globalAnnounce, false);
  assert.equal(getFishCatchEffect(70).globalAnnounce, false);
  assert.equal(getFishCatchEffect(84).globalAnnounce, true);
  assert.equal(getFishCatchEffect(92).globalAnnounce, true);
  assert.equal(getFishCatchEffect(98).globalAnnounce, true);
  assert.equal(getFishCatchEffect(99).globalAnnounce, true);

  // Monotonic scaling of auraDurationSec, fishScale, hoverDurationSec, vignetteAlpha & lightningBolts
  for (let i = 1; i < fxList.length; i++) {
    assert.ok(fxList[i].auraDurationSec >= fxList[i - 1].auraDurationSec);
    assert.ok(fxList[i].fishScale > fxList[i - 1].fishScale);
    assert.ok(fxList[i].hoverDurationSec > fxList[i - 1].hoverDurationSec);
    assert.ok(fxList[i].vignetteAlpha >= fxList[i - 1].vignetteAlpha);
    assert.ok(fxList[i].lightningBolts >= fxList[i - 1].lightningBolts);
  }
  assert.ok(getFishCatchEffect(88).auraDurationSec >= 8);
  assert.ok(getFishCatchEffect(99).auraDurationSec >= 12);
  assert.ok(getFishCatchEffect(99).lightningBolts >= 6);
});

test('V3.9 pure-gem fishing (zero locks), Gear Seeds for all 41 wearables, Supporter trash-to-gems & /setsupporter', () => {
  // 1. Fishing rewards are PURE GEMS only — zero Diamond Locks or bonus block drops
  for (const fish of FISH_CATALOG) {
    assert.equal(
      fish.bonusBlockId,
      undefined,
      `Fish ${fish.id} must NOT drop locks or blocks (pure gems only)`
    );
    assert.equal(fish.bonusBlockCount, undefined);
    assert.ok(fish.gemsReward > 0, `Fish ${fish.id} must award positive gems`);
  }

  // 2. Every wearable (41 total) has a unique plantable Gear Seed (ID 2001..2041 <= 9999)
  assert.equal(ALL_GEAR_SEEDS.length, WEARABLE_CATALOG.length);
  const seenSeedIds = new Set<number>();
  for (const w of WEARABLE_CATALOG) {
    const seedId = getSeedIdForWearable(w.id);
    assert.ok(seedId !== null, `Missing seed for wearable ${w.id}`);
    assert.ok(seedId > GEAR_SEED_ID_OFFSET && seedId <= 9999);
    assert.equal(seenSeedIds.has(seedId), false, `Duplicate seed ID ${seedId}`);
    seenSeedIds.add(seedId);
    assert.equal(isSeedId(seedId), true);
    assert.equal(isGearSeedId(seedId), true);
    assert.equal(getWearableIdForSeed(seedId), w.id);
    const seedDef = getBlock(seedId);
    assert.ok(seedDef && seedDef.folder === 'nature' && seedDef.isSeed && seedDef.seedOfWearable === w.id);
    assert.ok(getGearSeedPrice(w) >= 45);
  }
  assert.equal(isGearSeedId(1001), false);
  assert.equal(isGearSeedId(23), false);

  // 3. Supporter & Super Supporter upgrade costs
  assert.equal(SUPPORTER_TIERS.length, 2);
  assert.equal(getSupporterUpgradeCost('none', 'supporter'), 1500);
  assert.equal(getSupporterUpgradeCost('none', 'super_supporter'), 4000);
  assert.equal(getSupporterUpgradeCost('supporter', 'supporter'), null);
  assert.equal(getSupporterUpgradeCost('supporter', 'super_supporter'), 2500);
  assert.equal(getSupporterUpgradeCost('super_supporter', 'supporter'), null);
  assert.equal(getSupporterUpgradeCost('super_supporter', 'super_supporter'), null);

  // 4. Trash-to-Gems refund rules: regular = 0, locks ALWAYS 0, supporter < super_supporter
  const chandelier = getBlock(51); // high rarity non-lock
  const dirt = getBlock(1); // low rarity non-lock
  assert.equal(computeTrashGemRefund(chandelier, 10, 'none'), 0);
  assert.equal(computeTrashGemRefund(dirt, 50, 'none'), 0);
  const supRefund = computeTrashGemRefund(chandelier, 10, 'supporter');
  const superRefund = computeTrashGemRefund(chandelier, 10, 'super_supporter');
  assert.ok(supRefund > 0, 'Supporter must get gems when trashing non-lock item');
  assert.ok(superRefund > supRefund, 'Super Supporter must get strictly more gems than Supporter');
  assert.equal(computeTrashGemRefund(dirt, 1, 'supporter'), 1);
  assert.equal(computeTrashGemRefund(dirt, 1, 'super_supporter'), 2);
  for (const lk of LOCK_BLOCKS) {
    assert.equal(computeTrashGemRefund(lk, 5, 'none'), 0);
    assert.equal(computeTrashGemRefund(lk, 5, 'supporter'), 0);
    assert.equal(
      computeTrashGemRefund(lk, 5, 'super_supporter'),
      0,
      `Lock block #${lk.id} must yield 0 gems even for Super Supporter`
    );
  }

  // 5. Buying a Gear Seed validates gem balance and adds the exact seed ID to backpack
  const startBag = createStarterBackpack();
  const poorBuy = buyGearSeed('rod_mythic', 10, startBag);
  assert.equal(poorBuy.ok, false);
  const richBuy = buyGearSeed('rod_gold', 5000, startBag);
  assert.equal(richBuy.ok, true);
  assert.ok(richBuy.seedId && isGearSeedId(richBuy.seedId));
  assert.equal(getItemCount(richBuy.backpack, richBuy.seedId!), 1);
  assert.equal(richBuy.gems, 5000 - (richBuy.costGems ?? 0));

  // 6. /setsupporter requires Admin or Owner
  const baseCtx = {
    actorName: 'Tester',
    actorId: 'u_test',
    role: 'player' as const,
    worldName: 'START',
    worldOwnerId: 'u1',
    worldWidth: 64,
    worldHeight: 36,
    gems: 500,
  };
  assert.equal(parseAndExecuteCommand('/setsupporter super', baseCtx).ok, false);
  assert.deepEqual(
    parseAndExecuteCommand('/setsupporter super', { ...baseCtx, role: 'admin' }).effect,
    { type: 'set_supporter', tier: 'super_supporter' }
  );
  assert.deepEqual(
    parseAndExecuteCommand('/setsupporter sup', { ...baseCtx, role: 'owner' }).effect,
    { type: 'set_supporter', tier: 'supporter' }
  );
  assert.deepEqual(
    parseAndExecuteCommand('/setsupporter none', { ...baseCtx, role: 'owner' }).effect,
    { type: 'set_supporter', tier: 'none' }
  );
});

test('V5.1 Growtopia canonical items.dat IDs: Blue Gem Lock #7188/#7189 & Magplant 5000 #5638/#5639 + /find integration', () => {
  const bgl = BLOCK_BY_ID.get(7188);
  assert.ok(bgl, 'Block #7188 missing from BLOCK_BY_ID');
  assert.equal(bgl.name, 'Blue Gem Lock');
  assert.equal(bgl.code, 'blue_gem_lock');
  assert.equal(bgl.isLock, true);
  assert.deepEqual(bgl.gemRange, [0, 0]);

  const bglSeed = BLOCK_BY_ID.get(7189);
  assert.ok(bglSeed, 'Seed #7189 missing from BLOCK_BY_ID');
  assert.equal(bglSeed.name, 'Blue Gem Lock Seed');
  assert.equal(bglSeed.isSeed, true);
  assert.equal(bglSeed.seedOf, 7188);

  const mag = BLOCK_BY_ID.get(5638);
  assert.ok(mag, 'Block #5638 missing from BLOCK_BY_ID');
  assert.equal(mag.name, 'Magplant 5000');

  const magSeed = BLOCK_BY_ID.get(5639);
  assert.ok(magSeed, 'Seed #5639 missing from BLOCK_BY_ID');
  assert.equal(magSeed.name, 'Magplant 5000 Seed');
  assert.equal(magSeed.isSeed, true);
  assert.equal(magSeed.seedOf, 5638);

  const ctx = {
    actorName: 'Player1',
    actorId: 'u1',
    role: 'player' as const,
    worldName: 'START',
    worldOwnerId: 'u1',
    worldWidth: 64,
    worldHeight: 36,
    gems: 0,
  };

  const res7188 = parseAndExecuteCommand('/find 7188', ctx);
  assert.equal(res7188.ok, true);
  assert.ok(res7188.lines.some((l) => l.includes('#7188 Blue Gem Lock')));

  const res7189 = parseAndExecuteCommand('/find 7189', ctx);
  assert.equal(res7189.ok, true);
  assert.ok(res7189.lines.some((l) => l.includes('#7189 Blue Gem Lock Seed')));

  const resBgl = parseAndExecuteCommand('/find bgl', ctx);
  assert.equal(resBgl.ok, true);
  assert.ok(resBgl.lines.some((l) => l.includes('#7188 Blue Gem Lock')));

  const res5638 = parseAndExecuteCommand('/find 5638', ctx);
  assert.equal(res5638.ok, true);
  assert.ok(res5638.lines.some((l) => l.includes('#5638 Magplant 5000')));

  const res5639 = parseAndExecuteCommand('/find 5639', ctx);
  assert.equal(res5639.ok, true);
  assert.ok(res5639.lines.some((l) => l.includes('#5639 Magplant 5000 Seed')));

  // Collector machines & dl_to_bgl splice recipe alignment
  assert.equal(isMagplantBlock(146), true);
  assert.equal(isMagplantBlock(5638), true);
  assert.equal(isMagplantBlock(147), false);
  assert.equal(isGaiaBeaconBlock(147), true);
  assert.equal(isGaiaBeaconBlock(148), false);
  assert.equal(isUnstableTesseractBlock(148), true);
  assert.equal(isUnstableTesseractBlock(5638), false);
  assert.equal(computeCanonicalSeedId(5638), 5639);
  assert.equal(computeCanonicalSeedId(146), 1146);

  const dlToBglRecipe = SPLICE_RECIPES.find((r) => r.id === 'dl_to_bgl');
  assert.ok(dlToBglRecipe);
  assert.equal(dlToBglRecipe.outputId, 7188);
});

test('All worlds guarantee unobstructed left/right spawn walking & findClearSpawnTile rescues trapped spawns', () => {
  const makePlayerAt = (tx: number, ty: number): PlayerActor => ({
    x: tx * TILE_SIZE + (TILE_SIZE - 22) * 0.5,
    y: ty * TILE_SIZE + (TILE_SIZE - 28) - 1,
    vx: 0,
    vy: 0,
    w: 22,
    h: 28,
    facing: 1,
    grounded: true,
    inWater: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    walkDist: 0,
    scaleX: 1,
    scaleY: 1,
    punchTimer: 0,
    punchAngle: 0,
    hurtTimer: 0,
    displayName: 'Walker',
    role: 'player',
    avatarColor: '#2563EB',
  });

  const baseInput = {
    left: false,
    right: false,
    down: false,
    jumpHeld: false,
    jumpJustPressed: false,
    jumpJustReleased: false,
  };

  for (const worldName of ['START', 'BUYWL', 'FARM', 'TRADE', 'SKY', 'CAVE', 'WALKTEST']) {
    const world = generateWorld(worldName, 'u1', 'Walker');

    const pLeft = makePlayerAt(world.spawnX, world.spawnY);
    assert.equal(isPlayerTrappedInSolid(pLeft, world), false, `${worldName} spawn must not overlap solid`);
    const startLeftX = pLeft.x;
    for (let f = 0; f < 45; f++) {
      stepPlayerPhysics(pLeft, world, { ...baseInput, left: true }, 1 / 60);
    }
    assert.ok(
      startLeftX - pLeft.x >= 90,
      `${worldName} must allow walking left freely from spawn (moved ${Math.round(startLeftX - pLeft.x)}px)`
    );

    const pRight = makePlayerAt(world.spawnX, world.spawnY);
    const startRightX = pRight.x;
    for (let f = 0; f < 45; f++) {
      stepPlayerPhysics(pRight, world, { ...baseInput, right: true }, 1 / 60);
    }
    assert.ok(
      pRight.x - startRightX >= 90,
      `${worldName} must allow walking right freely from spawn (moved ${Math.round(pRight.x - startRightX)}px)`
    );
  }

  // Simulate corrupted/edited world where solid blocks cover spawn tile & verify rescue
  const blockedWorld = generateWorld('WALKTEST', 'u1', 'Walker');
  const sx = blockedWorld.spawnX;
  const sy = blockedWorld.spawnY;
  blockedWorld.fg[sy * blockedWorld.width + sx] = 2;
  blockedWorld.fg[sy * blockedWorld.width + (sx - 1)] = 2;
  blockedWorld.fg[sy * blockedWorld.width + (sx + 1)] = 2;

  const trappedPlayer = makePlayerAt(sx, sy);
  assert.equal(isPlayerTrappedInSolid(trappedPlayer, blockedWorld), true);

  const safeTile = findClearSpawnTile(blockedWorld);
  const rescuedPlayer = makePlayerAt(safeTile.tx, safeTile.ty);
  assert.equal(isPlayerTrappedInSolid(rescuedPlayer, blockedWorld), false);

  const x0 = rescuedPlayer.x;
  for (let f = 0; f < 30; f++) {
    stepPlayerPhysics(rescuedPlayer, blockedWorld, { ...baseInput, right: true }, 1 / 60);
  }
  assert.ok(rescuedPlayer.x - x0 > 40, 'Rescued player must be able to walk horizontally');
});

test('Magplant 5000 filtered internal storage, BFG Remote placement, and Gaia/Tesseract GAUT separation', () => {
  assert.equal(getCollectorKind(5638), 'magplant');
  assert.equal(getCollectorKind(146), 'magplant');
  assert.equal(getCollectorKind(147), 'gaia');
  assert.equal(getCollectorKind(148), 'tesseract');
  assert.equal(getCollectorKind(1), null);

  assert.equal(getCollectorMaxCapacity('magplant'), 100_000);
  assert.equal(getCollectorMaxCapacity('gaia'), 5_000);
  assert.equal(getCollectorMaxCapacity('tesseract'), 5_000);

  // 1. Empty Magplant refuses ALL drops (never pulls gems or random blocks before an item is inserted)
  let mag = createDefaultCollector(10, 15, 5638, 'u_owner', 'Owner');
  assert.equal(mag.itemBlockId, null);
  assert.equal(canCollectorAttractDrop(mag, { kind: 'gem', amount: 15 }), false);
  assert.equal(canCollectorAttractDrop(mag, { kind: 'block', blockId: 76, amount: 2 }), false);
  assert.equal(canCollectorAttractDrop(mag, { kind: 'block', blockId: 1001, amount: 1 }), false);

  // 2. Insert Laser Grid (#76, x10): Magplant locks filter to #76 and ignores Dirt (#1), Seeds (#1001), & Gems
  const dep = depositToCollector(mag, 76, 10);
  assert.equal(dep.ok, true);
  assert.equal(dep.deposited, 10);
  mag = dep.machine;
  assert.equal(mag.itemBlockId, 76);
  assert.equal(mag.itemCount, 10);

  assert.equal(canCollectorAttractDrop(mag, { kind: 'block', blockId: 76, amount: 4 }), true);
  assert.equal(canCollectorAttractDrop(mag, { kind: 'block', blockId: 1, amount: 4 }), false);
  assert.equal(canCollectorAttractDrop(mag, { kind: 'block', blockId: 1001, amount: 1 }), false);
  assert.equal(canCollectorAttractDrop(mag, { kind: 'gem', amount: 20 }), false);

  // Mismatched deposit rejected while #76 is locked
  const badDep = depositToCollector(mag, 1, 5);
  assert.equal(badDep.ok, false);

  // Absorb matching drop directly into Magplant internal storage (never player bag)
  const abs = absorbDropIntoCollector(mag, 76, 5);
  assert.equal(abs.absorbed, 5);
  assert.equal(abs.remainder, 0);
  mag = abs.machine;
  assert.equal(mag.itemCount, 15);

  // 3. Partial withdraw preserves filter; full withdraw resets filter; Remote keeps filter at 0 for BFG
  const wPart = withdrawFromCollector(mag, 14);
  assert.equal(wPart.taken, 14);
  assert.equal(wPart.blockId, 76);
  mag = wPart.machine;
  assert.equal(mag.itemCount, 1);
  assert.equal(mag.itemBlockId, 76);

  // Cannot clear filter while itemCount > 0
  assert.equal(clearCollectorFilter(mag).ok, false);

  // Remote consumes last item (#76) -> count=0, filter remains #76 so breaking block sucks it right back!
  const remUse = consumeOneFromCollectorRemote(mag);
  assert.equal(remUse.ok, true);
  assert.equal(remUse.blockId, 76);
  mag = remUse.machine;
  assert.equal(mag.itemCount, 0);
  assert.equal(mag.itemBlockId, 76);
  assert.equal(canCollectorAttractDrop(mag, { kind: 'block', blockId: 76, amount: 1 }), true);

  // Clear filter succeeds when empty
  const cleared = clearCollectorFilter(mag);
  assert.equal(cleared.ok, true);
  assert.equal(cleared.machine.itemBlockId, null);

  // Full withdraw resets filter to null too
  const depFull = depositToCollector(cleared.machine, 1, 5).machine;
  const wFull = withdrawFromCollector(depFull, 100);
  assert.equal(wFull.taken, 5);
  assert.equal(wFull.machine.itemCount, 0);
  assert.equal(wFull.machine.itemBlockId, null);

  // 4. GAUT machines: Gaia (Seed ONLY) vs Unstable Tesseract (Block ONLY), distinct from Magplant
  assert.equal(isItemCompatibleWithCollector('gaia', 1001), true);
  assert.equal(isItemCompatibleWithCollector('gaia', 5639), true);
  assert.equal(isItemCompatibleWithCollector('gaia', 76), false);

  assert.equal(isItemCompatibleWithCollector('tesseract', 76), true);
  assert.equal(isItemCompatibleWithCollector('tesseract', 1), true);
  assert.equal(isItemCompatibleWithCollector('tesseract', 1001), false);

  let gaia = createDefaultCollector(14, 15, 147, 'u_owner', 'Owner');
  assert.equal(depositToCollector(gaia, 76, 5).ok, false);
  // Empty GAUT does not attract until item inserted OR autoLockFirst enabled
  assert.equal(canCollectorAttractDrop(gaia, { kind: 'block', blockId: 1001, amount: 1 }), false);
  gaia = { ...gaia, autoLockFirst: true };
  assert.equal(canCollectorAttractDrop(gaia, { kind: 'block', blockId: 1001, amount: 1 }), true);
  assert.equal(canCollectorAttractDrop(gaia, { kind: 'block', blockId: 76, amount: 1 }), false);
  // Remote cannot consume from GAUT
  gaia = depositToCollector(gaia, 1001, 2).machine;
  assert.equal(consumeOneFromCollectorRemote(gaia).ok, false);

  // Capacity clamping preserves drop remainder
  let tess = createDefaultCollector(16, 15, 148, 'u_owner', 'Owner');
  tess = depositToCollector(tess, 1, 4998).machine;
  const overflowAbs = absorbDropIntoCollector(tess, 1, 5);
  assert.equal(overflowAbs.absorbed, 2);
  assert.equal(overflowAbs.remainder, 3);
  assert.equal(overflowAbs.machine.itemCount, 5000);
});




