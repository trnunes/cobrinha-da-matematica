/**
 * collision.ts — circle checks + soft walls (§5, §7).
 *
 * Soft walls: the head is clamped on each axis independently, so the snake
 * slides along the boundary instead of dying (gentle-failure design §5).
 * Self-collision is intentionally NOT implemented in the MVP.
 */

import type { WorldState } from "../WorldState";

/** Clamp the head inside the arena. Returns true if it touched a wall. */
export function clampToArena(world: WorldState): boolean {
  const cfg = world.config;
  const r = world.snakeRadius;
  let clamped = false;

  if (world.headX < r) {
    world.headX = r;
    clamped = true;
  } else if (world.headX > cfg.arenaWidth - r) {
    world.headX = cfg.arenaWidth - r;
    clamped = true;
  }

  if (world.headY < r) {
    world.headY = r;
    clamped = true;
  } else if (world.headY > cfg.arenaHeight - r) {
    world.headY = cfg.arenaHeight - r;
    clamped = true;
  }

  return clamped;
}

/**
 * Index of the first bubble whose circle overlaps the head, else -1.
 * Forgiving for the age group: any overlap counts as eating.
 */
export function findEatenBubble(world: WorldState): number {
  for (let i = 0; i < world.bubbles.length; i++) {
    const b = world.bubbles[i];
    const dx = b.x - world.headX;
    const dy = b.y - world.headY;
    const rr = world.snakeRadius + b.radius;
    if (dx * dx + dy * dy <= rr * rr) return i;
  }
  return -1;
}
