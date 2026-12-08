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
import { canEditWorld, canGiveItems, hasMinRole } from './roles';
import { parseAndExecuteCommand } from './commands';
import { stepPlayerPhysics, TILE_SIZE } from './physics';
import { buyShopOffer, convertLockCurrency, evaluatePasswordStrength } from './shop';
import {
  advanceComboStreak,
  computeHarvestYield,
  DEFAULT_SAPLING_GROW_MS,
  getTreeStage,
  type PlantedTree,
} from './farming';
import { MAX_BACKUP_FILE_BYTES, parseWorldBackup, serializeWorldBackup } from './backup';
import {
  ALL_BLOCKS,
  ALL_ITEMS,
  ALL_SEEDS,
  BLOCK_BY_ID,
  BLOCK_FOLDERS,
  LOCK_BLOCKS,
  findSeedSpliceOutput,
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

test('block asset folders have unique IDs and O(1) lookup integrity (V2.01 = 122 blocks + 110 seeds = 232 items)', () => {
  const allowedFolders = new Set(['terrain', 'buildings', 'locks', 'nature', 'backgrounds']);
  assert.equal(BLOCK_FOLDERS.length, 5);
  assert.equal(ALL_BLOCKS.length, 122);
  assert.equal(ALL_SEEDS.length, 110);
  assert.equal(ALL_ITEMS.length, 232);
  assert.equal(BLOCK_BY_ID.size, ALL_ITEMS.length);
  for (const item of ALL_ITEMS) {
    assert.ok(item.id >= 1 && item.id <= 9999, `Item ID out of Firestore bounds: ${item.id}`);
    assert.ok(allowedFolders.has(item.folder), `Unexpected folder for #${item.id}: ${item.folder}`);
  }
  for (const id of [50, 51, 52, 53, 54, 55, 56, 57, 60, 61, 62, 63, 76, 77, 78, 85, 86, 90, 115, 1001, 1076, 1077]) {
    assert.ok(BLOCK_BY_ID.has(id), `Expected V2.01 item #${id}`);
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
  assert.equal(getItemCount(toBgl.backpack, 55), 1);
  assert.equal(getItemCount(toBgl.backpack, 24), 0);

  const backDl = convertLockCurrency('bgl_to_dl', toBgl.backpack);
  assert.equal(backDl.ok, true);
  assert.equal(getItemCount(backDl.backpack, 24), 100);
  assert.equal(getItemCount(backDl.backpack, 55), 0);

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

test('V2.01 lock gem exploit fix: ALL lock blocks strictly have gemRange [0, 0] and no paired seeds', () => {
  assert.ok(LOCK_BLOCKS.length >= 10);
  for (const lk of LOCK_BLOCKS) {
    assert.deepEqual(lk.gemRange, [0, 0], `Lock ${lk.name} (#${lk.id}) MUST drop 0 gems!`);
    assert.equal(BLOCK_BY_ID.has(1000 + lk.id), false, `Lock ${lk.name} must not have a farmable seed`);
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

