/**
 * collision.ts — configurable collisions (§5, redesign).
 *
 * Walls can be "soft" (clamp/slide, no death) or "deadly" (touch = die). Self-
 * collision is optional and ignores the first few "neck" segments so normal
 * turning never kills you. All pure geometry → deterministic.
 */

import type { WorldState } from "../WorldState";

/** Clamp the head inside the world (soft walls). Returns true if it touched. */
export function clampSoftWalls(world: WorldState): boolean {
  const cfg = world.config;
  const r = world.snakeRadius;
  let clamped = false;
  if (world.headX < r) {
    world.headX = r;
    clamped = true;
  } else if (world.headX > cfg.worldWidth - r) {
    world.headX = cfg.worldWidth - r;
    clamped = true;
  }
  if (world.headY < r) {
    world.headY = r;
    clamped = true;
  } else if (world.headY > cfg.worldHeight - r) {
    world.headY = cfg.worldHeight - r;
    clamped = true;
  }
  return clamped;
}

/** True if the head has reached a wall (used when walls are deadly). */
export function isAtWall(world: WorldState): boolean {
  const cfg = world.config;
  const r = world.snakeRadius;
  return (
    world.headX <= r ||
    world.headX >= cfg.worldWidth - r ||
    world.headY <= r ||
    world.headY >= cfg.worldHeight - r
  );
}

/**
 * Handle walls per config. Returns true if this caused a death.
 *  - soft:   clamp the head, never die.
 *  - deadly: die on contact (no clamp).
 */
export function handleWalls(world: WorldState): boolean {
  if (world.config.collision.wallMode === "soft") {
    clampSoftWalls(world);
    return false;
  }
  return isAtWall(world);
}

/** True if the head overlaps its own body (beyond the neck grace). */
export function isSelfHit(world: WorldState): boolean {
  if (!world.config.collision.selfCollision) return false;
  const segs = world.segments;
  const start = world.config.collision.neckGraceSegments + 1; // segs[0] is the head
  const threshold = world.snakeRadius;
  const t2 = threshold * threshold;
  for (let i = start; i < segs.length; i++) {
    const dx = segs[i].x - world.headX;
    const dy = segs[i].y - world.headY;
    if (dx * dx + dy * dy <= t2) return true;
  }
  return false;
}

/** Index of the first food orb overlapping the head, else -1. */
export function findEatenOrb(world: WorldState): number {
  for (let i = 0; i < world.orbs.length; i++) {
    const o = world.orbs[i];
    const dx = o.x - world.headX;
    const dy = o.y - world.headY;
    const rr = world.snakeRadius + o.radius;
    if (dx * dx + dy * dy <= rr * rr) return i;
  }
  return -1;
}

/** Index of the first answer orb overlapping the head, else -1. */
export function findEatenAnswer(world: WorldState): number {
  for (let i = 0; i < world.answers.length; i++) {
    const a = world.answers[i];
    const dx = a.x - world.headX;
    const dy = a.y - world.headY;
    const rr = world.snakeRadius + a.radius;
    if (dx * dx + dy * dy <= rr * rr) return i;
  }
  return -1;
}
