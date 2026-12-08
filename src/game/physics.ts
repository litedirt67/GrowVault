import { getBlock } from '../assets/blocks/index';
import type { PlayerActor, WorldData } from './types';

export const TILE_SIZE = 32;
export const GRAVITY = 1380;
export const WATER_GRAVITY = 380;
export const MOVE_SPEED = 248;
export const WATER_SPEED = 148;
export const JUMP_VELOCITY = -525;
export const WATER_JUMP_VELOCITY = -255;
export const BOUNCE_VELOCITY = -760;
export const LAVA_BOUNCE_VELOCITY = -560;
export const MAX_FALL_SPEED = 860;
export const COYOTE_DURATION = 0.11;
export const JUMP_BUFFER_DURATION = 0.12;

export interface MovementInput {
  left: boolean;
  right: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  jumpJustReleased: boolean;
}

export interface PhysicsEvents {
  jumped: boolean;
  landed: boolean;
  bounced: boolean;
  lavaHit: boolean;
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
  };

  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  const wasGrounded = player.grounded;

  // Check center tile for water immersion
  const centerTx = Math.floor((player.x + player.w * 0.5) / TILE_SIZE);
  const centerTy = Math.floor((player.y + player.h * 0.5) / TILE_SIZE);
  player.inWater = getTileCollision(world, centerTx, centerTy) === 'water';

  // Horizontal movement with crisp acceleration & deceleration
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const targetSpeed = dir * (player.inWater ? WATER_SPEED : MOVE_SPEED);
  const accel = player.grounded ? 2600 : 1850;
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

  // Trigger jump (edge + buffer + coyote, or swim up in water)
  if (player.inWater && (input.jumpJustPressed || input.jumpHeld)) {
    player.vy = WATER_JUMP_VELOCITY;
    player.grounded = false;
    player.jumpBufferTimer = 0;
  } else if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
    player.vy = JUMP_VELOCITY;
    player.grounded = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.scaleX = 0.84;
    player.scaleY = 1.18;
    events.jumped = true;
  }

  // Variable jump cut when releasing early while rising
  if (input.jumpJustReleased && player.vy < -140 && !player.inWater) {
    player.vy *= 0.45;
  }

  // Gravity
  const grav = player.inWater ? WATER_GRAVITY : GRAVITY;
  player.vy = Math.min(player.inWater ? 240 : MAX_FALL_SPEED, player.vy + grav * clampedDt);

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
      if (col === 'solid' || col === 'bounce') {
        player.x = rightTx * TILE_SIZE - player.w - 0.01;
        player.vx = 0;
        break;
      }
    }
  } else if (player.vx < 0) {
    const leftTx = Math.floor(player.x / TILE_SIZE);
    for (let ty = topTy; ty <= botTy; ty++) {
      const col = getTileCollision(world, leftTx, ty);
      if (col === 'solid' || col === 'bounce') {
        player.x = (leftTx + 1) * TILE_SIZE + 0.01;
        player.vx = 0;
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
      if (col === 'solid') {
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
        player.y = tileTop - player.h;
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
      if (col === 'solid' || col === 'bounce') {
        player.y = (headTy + 1) * TILE_SIZE + 0.01;
        player.vy = 0;
        break;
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
