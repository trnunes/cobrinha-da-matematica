/**
 * collision.ts — configurable collisions (§5) extended for the arena.
 *
 * Walls can be "soft" (clamp/slide, no death) or "deadly" (touch = die). Self-
 * collision is optional and ignores the first few "neck" segments. Snake-vs-snake:
 *  - head → another snake's BODY: the body's owner dies (it was rammed), and its
 *    mass becomes death-food the attacker can eat to grow.
 *  - head → head: the longer snake survives and the shorter dies; a tie kills both.
 * All pure geometry → deterministic.
 */

import type { ArenaState, DeathFood, Orb, Projectile, SimConfig, SnakeState } from "../WorldState";

/** Clamp a head inside the world (soft walls). Returns true if it touched. */
export function clampSoftWalls(snake: SnakeState, cfg: SimConfig): boolean {
  const r = snake.snakeRadius;
  let clamped = false;
  if (snake.headX < r) {
    snake.headX = r;
    clamped = true;
  } else if (snake.headX > cfg.worldWidth - r) {
    snake.headX = cfg.worldWidth - r;
    clamped = true;
  }
  if (snake.headY < r) {
    snake.headY = r;
    clamped = true;
  } else if (snake.headY > cfg.worldHeight - r) {
    snake.headY = cfg.worldHeight - r;
    clamped = true;
  }
  return clamped;
}

/** True if the head has reached a wall (used when walls are deadly). */
export function isAtWall(snake: SnakeState, cfg: SimConfig): boolean {
  const r = snake.snakeRadius;
  return (
    snake.headX <= r ||
    snake.headX >= cfg.worldWidth - r ||
    snake.headY <= r ||
    snake.headY >= cfg.worldHeight - r
  );
}

/**
 * Handle walls per config. Returns true if this caused a death.
 *  - soft:   clamp the head, never die.
 *  - deadly: die on contact (no clamp).
 */
export function handleWalls(snake: SnakeState, cfg: SimConfig): boolean {
  if (cfg.collision.wallMode === "soft") {
    clampSoftWalls(snake, cfg);
    return false;
  }
  return isAtWall(snake, cfg);
}

/** True if the head overlaps its own body (beyond the neck grace). */
export function isSelfHit(snake: SnakeState, cfg: SimConfig): boolean {
  if (!cfg.collision.selfCollision) return false;
  const segs = snake.segments;
  const start = cfg.collision.neckGraceSegments + 1; // segs[0] is the head
  const t2 = snake.snakeRadius * snake.snakeRadius;
  for (let i = start; i < segs.length; i++) {
    const dx = segs[i].x - snake.headX;
    const dy = segs[i].y - snake.headY;
    if (dx * dx + dy * dy <= t2) return true;
  }
  return false;
}

/** Index of the first plain-food orb overlapping the head, else -1. */
export function findEatenOrb(snake: SnakeState, orbs: Orb[]): number {
  for (let i = 0; i < orbs.length; i++) {
    const o = orbs[i];
    const dx = o.x - snake.headX;
    const dy = o.y - snake.headY;
    const rr = snake.snakeRadius + o.radius;
    if (dx * dx + dy * dy <= rr * rr) return i;
  }
  return -1;
}

/** Index of the first death-food orb overlapping the head, else -1. */
export function findEatenDeathFood(snake: SnakeState, food: DeathFood[], tick = Infinity): number {
  for (let i = 0; i < food.length; i++) {
    const o = food[i];
    if (o.sourceId === snake.id) continue;
    if (o.availableTick !== undefined && tick < o.availableTick) continue;
    const dx = o.x - snake.headX;
    const dy = o.y - snake.headY;
    const rr = snake.snakeRadius + o.radius;
    if (dx * dx + dy * dy <= rr * rr) return i;
  }
  return -1;
}

/** Index of the first answer orb (this snake's own) overlapping the head, else -1. */
export function findEatenAnswer(snake: SnakeState): number {
  for (let i = 0; i < snake.answers.length; i++) {
    const a = snake.answers[i];
    const dx = a.x - snake.headX;
    const dy = a.y - snake.headY;
    const rr = snake.snakeRadius + a.radius;
    if (dx * dx + dy * dy <= rr * rr) return i;
  }
  return -1;
}

/**
 * True if a projectile overlaps any part of `snake` (head or body). A bolt is a
 * point with a radius; we test the head and each body segment against the combined
 * radius, with the same quick-reject as head-vs-body.
 */
export function projectileHitsSnake(p: Projectile, snake: SnakeState, cfg: SimConfig): boolean {
  const rr = p.radius + snake.snakeRadius;
  const rr2 = rr * rr;
  const dxh = snake.headX - p.x;
  const dyh = snake.headY - p.y;
  if (dxh * dxh + dyh * dyh <= rr2) return true;
  const bodyLen = snake.segmentCount * cfg.segmentSpacing + rr;
  if (dxh * dxh + dyh * dyh > bodyLen * bodyLen) return false;
  const segs = snake.segments;
  for (let i = 1; i < segs.length; i++) {
    const dx = segs[i].x - p.x;
    const dy = segs[i].y - p.y;
    if (dx * dx + dy * dy <= rr2) return true;
  }
  return false;
}

export interface SnakeKill {
  victim: SnakeState;
  killer: SnakeState | null; // null on a head-to-head tie
}

function headDist2(a: SnakeState, b: SnakeState): number {
  const dx = a.headX - b.headX;
  const dy = a.headY - b.headY;
  return dx * dx + dy * dy;
}

function isCombatProtected(snake: SnakeState): boolean {
  return snake.spawnGrace > 0 || snake.challengeShield > 0;
}

/** True if `attacker`'s head overlaps any body segment of `target` (skipping the head). */
function headHitsBody(attacker: SnakeState, target: SnakeState, cfg: SimConfig): boolean {
  const segs = target.segments;
  const rr = attacker.snakeRadius + target.snakeRadius;
  const rr2 = rr * rr;
  // Quick reject: nothing on `target` can be closer than (headDist - bodyLen).
  const bodyLen = target.segmentCount * cfg.segmentSpacing + rr;
  if (headDist2(attacker, target) > bodyLen * bodyLen) return false;
  // Skip segment 0 (that's the head — head-to-head is resolved separately).
  for (let i = 1; i < segs.length; i++) {
    const dx = segs[i].x - attacker.headX;
    const dy = segs[i].y - attacker.headY;
    if (dx * dx + dy * dy <= rr2) return true;
  }
  return false;
}

/**
 * Resolve all snake-vs-snake collisions for this tick. **No eating:** the snake
 * that runs INTO another is the one that dies. Head→body kills the snake whose
 * head hit the body (the rammer); head→head kills both. Size is irrelevant, so a
 * small snake can't be swallowed just for being small — combat power comes from
 * shooting, not from being big. Pure detection: it never mutates `alive`; the
 * caller does the dying. `killer` is always null (a collision has no beneficiary).
 */
export function resolveSnakeCollisions(arena: ArenaState): SnakeKill[] {
  const cfg = arena.config;
  const alive = arena.snakes.filter((s) => s.alive);
  const kills: SnakeKill[] = [];
  const doomed = new Set<string>();

  const doom = (victim: SnakeState): void => {
    if (doomed.has(victim.id)) return;
    doomed.add(victim.id);
    kills.push({ victim, killer: null });
  };

  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i];
      const b = alive[j];
      if (isCombatProtected(a) || isCombatProtected(b)) continue;
      const rr = a.snakeRadius + b.snakeRadius;
      if (headDist2(a, b) <= rr * rr) {
        // Heads met: both rammed each other.
        doom(a);
        doom(b);
        continue;
      }
      if (headHitsBody(a, b, cfg)) doom(a); // a's head hit b's body → a dies
      if (headHitsBody(b, a, cfg)) doom(b); // b's head hit a's body → b dies
    }
  }

  return kills;
}
