import { getBlock } from '../assets/blocks/index';
import type { PlayerActor, WorldData } from './types';

export const TILE_SIZE = 32;
export const GRAVITY = 1380;
export const WATER_GRAVITY = 210;
export const MOVE_SPEED = 248;
export const WATER_SPEED = 136;
export const JUMP_VELOCITY = -525;
export const WATER_JUMP_VELOCITY = -240;
export const WATER_SURFACE_JUMP_VELOCITY = -370;
export const BOUNCE_VELOCITY = -760;
export const LAVA_BOUNCE_VELOCITY = -560;
export const LAVA_KNOCKBACK_X = 250;
export const MAX_FALL_SPEED = 860;
export const COYOTE_DURATION = 0.14;
export const JUMP_BUFFER_DURATION = 0.17;

export interface MovementInput {
  left: boolean;
  right: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  jumpJustReleased: boolean;
  /** Optional Moderator/Admin physics modifiers (V2.02) */
  fly?: boolean;
  ghost?: boolean;
  frozen?: boolean;
  speedMult?: number;
  /** Optional dynamic blocker (e.g. private locked door/entrance for unauthorized visitors) */
  isTileBlocked?: (tx: number, ty: number) => boolean;
}

export interface PhysicsEvents {
  jumped: boolean;
  landed: boolean;
  bounced: boolean;
  lavaHit: boolean;
  waterSplash: boolean;
}

export function getTileCollision(world: WorldData, tx: number, ty: number) {
  if (tx < 0 || tx >= world.width || ty < 0 || ty >= world.height) {
    return 'solid' as const;
  }
  const id = world.fg[ty * world.width + tx];
  if (id === 0) return 'none' as const;
  return getBlock(id)?.collision ?? 'none';
}

export function stepPlayerPhysics(
  player: PlayerActor,
  world: WorldData,
  input: MovementInput,
  dt: number
): PhysicsEvents {
  const events: PhysicsEvents = {
    jumped: false,
    landed: false,
    bounced: false,
    lavaHit: false,
    waterSplash: false,
  };

  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  const wasGrounded = player.grounded;
  const wasInWater = player.inWater;
  const speedMult = Math.max(0.5, Math.min(3, input.speedMult ?? 1));
  const blockedAt = (tx: number, ty: number): boolean => Boolean(input.isTileBlocked?.(tx, ty));

  // Frozen by moderator: lock movement gently on place while keeping animations decaying
  if (input.frozen) {
    player.vx *= Math.exp(-16 * clampedDt);
    player.vy = player.grounded ? 0 : Math.min(MAX_FALL_SPEED, player.vy + GRAVITY * clampedDt);
    const damp = 1 - Math.exp(-14 * clampedDt);
    player.scaleX += (1 - player.scaleX) * damp;
    player.scaleY += (1 - player.scaleY) * damp;
    player.punchTimer = Math.max(0, player.punchTimer - clampedDt);
    player.hurtTimer = Math.max(0, player.hurtTimer - clampedDt);
    return events;
  }

  // Moderator Fly / Ghost mode: omnidirectional smooth jetpack flight
  if (input.fly || input.ghost) {
    const dirX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const dirY = (input.down ? 1 : 0) - (input.jumpHeld ? 1 : 0);
    const flySpeed = MOVE_SPEED * 1.35 * speedMult;
    const flyAccel = 3600;
    const txVx = dirX * flySpeed;
    const txVy = dirY * flySpeed;
    player.vx += Math.sign(txVx - player.vx) * Math.min(Math.abs(txVx - player.vx), flyAccel * clampedDt);
    player.vy += Math.sign(txVy - player.vy) * Math.min(Math.abs(txVy - player.vy), flyAccel * clampedDt);
    if (dirX !== 0) player.facing = dirX > 0 ? 1 : -1;
    player.inWater = false;
    player.grounded = false;

    const maxWorldX = world.width * TILE_SIZE - player.w;
    const maxWorldY = world.height * TILE_SIZE - player.h;

    if (input.ghost) {
      // Noclip: walk/fly straight through solid blocks (still clamped to world edges)
      player.x = Math.max(0, Math.min(maxWorldX, player.x + player.vx * clampedDt));
      player.y = Math.max(0, Math.min(maxWorldY, player.y + player.vy * clampedDt));
      const damp = 1 - Math.exp(-14 * clampedDt);
      player.scaleX += (1 - player.scaleX) * damp;
      player.scaleY += (1 - player.scaleY) * damp;
      player.punchTimer = Math.max(0, player.punchTimer - clampedDt);
      player.hurtTimer = Math.max(0, player.hurtTimer - clampedDt);
      return events;
    }
    // Fly mode (still collides with solid blocks below)
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
  } else {
    // Full-body water immersion check (catches 1-tile ponds and partial submersions cleanly)
    const wLeft = Math.floor((player.x + 3) / TILE_SIZE);
    const wRight = Math.floor((player.x + player.w - 3) / TILE_SIZE);
    const wTop = Math.floor((player.y + 4) / TILE_SIZE);
    const wBot = Math.floor((player.y + player.h - 2) / TILE_SIZE);
    let overlapsWater = false;
    let headInWater = false;
    for (let ty = wTop; ty <= wBot; ty++) {
      for (let tx = wLeft; tx <= wRight; tx++) {
        if (getTileCollision(world, tx, ty) === 'water') {
          overlapsWater = true;
          if (ty === wTop) headInWater = true;
        }
      }
    }
    player.inWater = overlapsWater;

    // Entry/exit splash cushioning so player feels water resistance instead of falling like air
    if (!wasInWater && player.inWater) {
      events.waterSplash = true;
      player.vy = Math.min(110, player.vy * 0.42);
      player.vx *= 0.72;
    } else if (wasInWater && !player.inWater) {
      events.waterSplash = true;
    }

    // Crisp Growtopia-style horizontal acceleration & reversal (snappy zero-sluggishness)
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const targetSpeed = dir * (player.inWater ? WATER_SPEED : MOVE_SPEED) * speedMult;
    const accel = (player.inWater ? 1400 : player.grounded ? 3900 : 2700) * Math.max(1, speedMult * 0.85);
    if (player.vx < targetSpeed) {
      player.vx = Math.min(targetSpeed, player.vx + accel * clampedDt);
    } else if (player.vx > targetSpeed) {
      player.vx = Math.max(targetSpeed, player.vx - accel * clampedDt);
    }
    if (dir !== 0) {
      player.facing = dir > 0 ? 1 : -1;
    }

    // Coyote time & jump buffer timers
    if (player.grounded) {
      player.coyoteTimer = COYOTE_DURATION;
    } else {
      player.coyoteTimer = Math.max(0, player.coyoteTimer - clampedDt);
    }

    if (input.jumpJustPressed) {
      player.jumpBufferTimer = JUMP_BUFFER_DURATION;
    } else {
      player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - clampedDt);
    }

    // Trigger jump immediately on edge, buffered press, coyote grace, OR Growtopia hold-to-hop when grounded!
    const wantsHoldHop = input.jumpHeld && player.grounded && !input.down;
    if (player.inWater && (input.jumpJustPressed || input.jumpHeld)) {
      // Stronger hop when breaching the water surface so getting onto land feels crisp
      player.vy = !headInWater && input.jumpJustPressed ? WATER_SURFACE_JUMP_VELOCITY : WATER_JUMP_VELOCITY;
      player.grounded = false;
      player.jumpBufferTimer = 0;
    } else if ((player.jumpBufferTimer > 0 && player.coyoteTimer > 0) || wantsHoldHop) {
      player.vy = JUMP_VELOCITY;
      player.grounded = false;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      player.scaleX = 0.84;
      player.scaleY = 1.18;
      events.jumped = true;
    }

    // Variable jump cut when releasing early while rising
    if (input.jumpJustReleased && player.vy < -160 && !player.inWater) {
      player.vy *= 0.48;
    }

    // Gravity (with gentle buoyancy in water; holding Down dives faster)
    if (player.inWater) {
      const diveGrav = input.down ? WATER_GRAVITY * 2.4 : WATER_GRAVITY;
      const maxSink = input.down ? 195 : 105;
      player.vy = Math.min(maxSink, player.vy + diveGrav * clampedDt);
    } else {
      player.vy = Math.min(MAX_FALL_SPEED, player.vy + GRAVITY * clampedDt);
    }
  }

  // --- Move X & resolve solid horizontal collisions ---
  const prevX = player.x;
  player.x += player.vx * clampedDt;
  const maxWorldX = world.width * TILE_SIZE - player.w;
  if (player.x < 0) {
    player.x = 0;
    player.vx = 0;
  } else if (player.x > maxWorldX) {
    player.x = maxWorldX;
    player.vx = 0;
  }

  const topTy = Math.floor((player.y + 2) / TILE_SIZE);
  const botTy = Math.floor((player.y + player.h - 2) / TILE_SIZE);

  if (player.vx > 0) {
    const rightTx = Math.floor((player.x + player.w) / TILE_SIZE);
    for (let ty = topTy; ty <= botTy; ty++) {
      const col = getTileCollision(world, rightTx, ty);
      if (col === 'solid' || col === 'bounce' || blockedAt(rightTx, ty)) {
        player.x = rightTx * TILE_SIZE - player.w - 0.01;
        player.vx = 0;
        break;
      }
      if (col === 'hazard') {
        player.x = rightTx * TILE_SIZE - player.w - 0.01;
        player.vx = -LAVA_KNOCKBACK_X;
        player.vy = Math.min(player.vy, -320);
        player.grounded = false;
        player.hurtTimer = 0.45;
        events.lavaHit = true;
        break;
      }
    }
  } else if (player.vx < 0) {
    const leftTx = Math.floor(player.x / TILE_SIZE);
    for (let ty = topTy; ty <= botTy; ty++) {
      const col = getTileCollision(world, leftTx, ty);
      if (col === 'solid' || col === 'bounce' || blockedAt(leftTx, ty)) {
        player.x = (leftTx + 1) * TILE_SIZE + 0.01;
        player.vx = 0;
        break;
      }
      if (col === 'hazard') {
        player.x = (leftTx + 1) * TILE_SIZE + 0.01;
        player.vx = LAVA_KNOCKBACK_X;
        player.vy = Math.min(player.vy, -320);
        player.grounded = false;
        player.hurtTimer = 0.45;
        events.lavaHit = true;
        break;
      }
    }
  }

  // Sync walk gait strictly to horizontal ground distance traveled
  if (player.grounded) {
    player.walkDist += Math.abs(player.x - prevX);
  }

  // --- Move Y & resolve vertical collisions (including one-way platforms, bounce, lava) ---
  const prevBottom = player.y + player.h;
  player.y += player.vy * clampedDt;
  player.grounded = false;

  if (player.y < 0) {
    player.y = 0;
    player.vy = 0;
  }
  const maxWorldY = world.height * TILE_SIZE - player.h;
  if (player.y > maxWorldY) {
    player.y = maxWorldY;
    player.vy = 0;
    player.grounded = true;
  }

  const leftTx = Math.floor((player.x + 2) / TILE_SIZE);
  const rightTx = Math.floor((player.x + player.w - 2) / TILE_SIZE);

  if (player.vy >= 0) {
    const footTy = Math.floor((player.y + player.h) / TILE_SIZE);
    for (let tx = leftTx; tx <= rightTx; tx++) {
      const col = getTileCollision(world, tx, footTy);
      const tileTop = footTy * TILE_SIZE;
      if (col === 'solid' || blockedAt(tx, footTy)) {
        player.y = tileTop - player.h;
        if (!wasGrounded && player.vy > 180) {
          player.scaleX = 1.2;
          player.scaleY = 0.8;
          events.landed = true;
        }
        player.vy = 0;
        player.grounded = true;
        break;
      }
      if (col === 'platform' && !input.down && prevBottom <= tileTop + 6) {
        player.y = tileTop - player.h;
        if (!wasGrounded && player.vy > 180) {
          player.scaleX = 1.15;
          player.scaleY = 0.86;
          events.landed = true;
        }
        player.vy = 0;
        player.grounded = true;
        break;
      }
      if (col === 'bounce') {
        player.y = tileTop - player.h;
        player.vy = BOUNCE_VELOCITY;
        player.scaleX = 0.78;
        player.scaleY = 1.26;
        events.bounced = true;
        break;
      }
      if (col === 'hazard') {
        player.y = tileTop - player.h - 0.01;
        player.vy = LAVA_BOUNCE_VELOCITY;
        player.hurtTimer = 0.45;
        events.lavaHit = true;
        break;
      }
    }
  } else if (player.vy < 0) {
    const headTy = Math.floor(player.y / TILE_SIZE);
    for (let tx = leftTx; tx <= rightTx; tx++) {
      const col = getTileCollision(world, tx, headTy);
      if (col === 'solid' || col === 'bounce' || blockedAt(tx, headTy)) {
        player.y = (headTy + 1) * TILE_SIZE + 0.01;
        player.vy = 0;
        break;
      }
      if (col === 'hazard') {
        player.y = (headTy + 1) * TILE_SIZE + 0.01;
        player.vy = 180;
        player.hurtTimer = 0.45;
        events.lavaHit = true;
        break;
      }
    }
  }

  // Safety guard: if player ends up inside a hazard tile (e.g. toggling off /ghost inside lava), eject upward!
  if (!events.lavaHit) {
    const hTop = Math.floor((player.y + 3) / TILE_SIZE);
    const hBot = Math.floor((player.y + player.h - 3) / TILE_SIZE);
    const hLeft = Math.floor((player.x + 3) / TILE_SIZE);
    const hRight = Math.floor((player.x + player.w - 3) / TILE_SIZE);
    outerHazard: for (let ty = hTop; ty <= hBot; ty++) {
      for (let tx = hLeft; tx <= hRight; tx++) {
        if (getTileCollision(world, tx, ty) === 'hazard') {
          player.y = ty * TILE_SIZE - player.h - 0.5;
          player.vy = LAVA_BOUNCE_VELOCITY;
          player.grounded = false;
          player.hurtTimer = 0.45;
          events.lavaHit = true;
          break outerHazard;
        }
      }
    }
  }

  // Smooth exponential damping for squash-and-stretch back to (1, 1)
  const damp = 1 - Math.exp(-14 * clampedDt);
  player.scaleX += (1 - player.scaleX) * damp;
  player.scaleY += (1 - player.scaleY) * damp;
  player.punchTimer = Math.max(0, player.punchTimer - clampedDt);
  player.hurtTimer = Math.max(0, player.hurtTimer - clampedDt);

  return events;
}

export function isWithinReach(
  player: PlayerActor,
  tileX: number,
  tileY: number,
  maxTiles: number = 4.6
): boolean {
  const px = player.x + player.w * 0.5;
  const py = player.y + player.h * 0.5;
  const tx = (tileX + 0.5) * TILE_SIZE;
  const ty = (tileY + 0.5) * TILE_SIZE;
  const dist = Math.hypot(tx - px, ty - py);
  return dist <= maxTiles * TILE_SIZE;
}

export function doesTileOverlapPlayer(player: PlayerActor, tileX: number, tileY: number): boolean {
  const tx = tileX * TILE_SIZE;
  const ty = tileY * TILE_SIZE;
  return (
    player.x + 2 < tx + TILE_SIZE &&
    player.x + player.w - 2 > tx &&
    player.y + 2 < ty + TILE_SIZE &&
    player.y + player.h - 2 > ty
  );
}

/**
 * Direct-contact Growtopia drop pickup check: player ONLY collects a floating
 * block/seed/gem when the character's hitbox physically overlaps the item!
 */
export function doesPlayerTouchDrop(
  player: Pick<PlayerActor, 'x' | 'y' | 'w' | 'h'>,
  dropX: number,
  dropY: number,
  kind: 'gem' | 'block'
): boolean {
  const half = kind === 'gem' ? 5 : 7;
  return (
    player.x <= dropX + half &&
    player.x + player.w >= dropX - half &&
    player.y <= dropY + half &&
    player.y + player.h >= dropY - half
  );
}

export function isPlayerTrappedInSolid(
  player: Pick<PlayerActor, 'x' | 'y' | 'w' | 'h'>,
  world: WorldData,
  isTileBlocked?: (tx: number, ty: number) => boolean
): boolean {
  const blockedAt = isTileBlocked ?? (() => false);
  const leftTx = Math.floor((player.x + 2) / TILE_SIZE);
  const rightTx = Math.floor((player.x + player.w - 2) / TILE_SIZE);
  const topTy = Math.floor((player.y + 2) / TILE_SIZE);
  const botTy = Math.floor((player.y + player.h - 2) / TILE_SIZE);

  for (let ty = topTy; ty <= botTy; ty++) {
    for (let tx = leftTx; tx <= rightTx; tx++) {
      const col = getTileCollision(world, tx, ty);
      if (col === 'solid' || col === 'bounce' || col === 'hazard' || blockedAt(tx, ty)) {
        return true;
      }
    }
  }
  return false;
}

export function findClearSpawnTile(
  world: WorldData,
  isTileBlocked?: (tx: number, ty: number) => boolean
): { tx: number; ty: number } {
  const blockedAt = isTileBlocked ?? (() => false);
  const isPassableTile = (tx: number, ty: number): boolean => {
    if (tx < 0 || tx >= world.width || ty < 0 || ty >= world.height) return false;
    const col = getTileCollision(world, tx, ty);
    return col !== 'solid' && col !== 'bounce' && col !== 'hazard' && !blockedAt(tx, ty);
  };

  const baseTx = Math.max(1, Math.min(world.width - 2, Math.floor(world.spawnX)));
  const baseTy = Math.max(1, Math.min(world.height - 2, Math.floor(world.spawnY)));
  if (isPassableTile(baseTx, baseTy)) {
    return { tx: baseTx, ty: baseTy };
  }

  for (let radius = 1; radius < Math.max(world.width, world.height); radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = 0; dx <= radius; dx++) {
        const candidates = dx === 0 ? [0] : [-dx, dx];
        for (const ox of candidates) {
          const cx = baseTx + ox;
          const cy = baseTy + dy;
          if (isPassableTile(cx, cy) && (isPassableTile(cx - 1, cy) || isPassableTile(cx + 1, cy))) {
            return { tx: cx, ty: cy };
          }
        }
      }
    }
  }
  for (let radius = 1; radius < Math.max(world.width, world.height); radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = 0; dx <= radius; dx++) {
        const candidates = dx === 0 ? [0] : [-dx, dx];
        for (const ox of candidates) {
          const cx = baseTx + ox;
          const cy = baseTy + dy;
          if (isPassableTile(cx, cy)) {
            return { tx: cx, ty: cy };
          }
        }
      }
    }
  }
  return { tx: baseTx, ty: baseTy };
}


