/**
 * bots.ts — deterministic AI steering for backfill snakes (§ arena).
 *
 * Bots keep the arena lively. Each tick a bot picks a target heading from a small
 * priority stack: avoid walls, grab the correct answer during a challenge, chase
 * the nearest food, dodge other snakes' bodies, and otherwise wander. Everything
 * uses the threaded Rng so the simulation stays reproducible (same seed + inputs ⇒
 * identical arena), which is what lets the server and any replay agree.
 */

import { Rng } from "../rng";
import type { ArenaState, Point, SnakeState } from "../WorldState";
import { normalizeAngle } from "./movement";

const SEEK_RADIUS = 360; // how far a bot will notice food
const AVOID_RADIUS = 90; // how close another body must be to trigger a dodge
const WALL_MARGIN = 140;

function angleTo(from: SnakeState, x: number, y: number): number {
  return Math.atan2(y - from.headY, x - from.headX);
}

function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/** Nearest orb position within SEEK_RADIUS, or null. */
function nearestFood(arena: ArenaState, snake: SnakeState): Point | null {
  let best: Point | null = null;
  let bestD = SEEK_RADIUS * SEEK_RADIUS;
  const consider = (x: number, y: number): void => {
    const d = dist2(snake.headX, snake.headY, x, y);
    if (d < bestD) {
      bestD = d;
      best = { x, y };
    }
  };
  for (const o of arena.deathFood) {
    if (o.sourceId === snake.id) continue;
    if (o.availableTick !== undefined && arena.tick < o.availableTick) continue;
    consider(o.x, o.y); // prefer the juicy stuff
  }
  for (const o of arena.food) consider(o.x, o.y);
  return best;
}

/**
 * If another snake's body is close and roughly ahead, return a heading that veers
 * away from it; else null. Keeps bots from casually swimming into a death.
 */
function dodgeHeading(arena: ArenaState, snake: SnakeState): number | null {
  const avoid2 = AVOID_RADIUS * AVOID_RADIUS;
  for (const other of arena.snakes) {
    if (other === snake || !other.alive) continue;
    // Quick reject by head distance vs. the other's reach.
    const reach = other.segmentCount * arena.config.segmentSpacing + AVOID_RADIUS;
    if (dist2(snake.headX, snake.headY, other.headX, other.headY) > reach * reach) continue;
    const step = Math.max(1, Math.round(other.segments.length / 24));
    for (let i = 0; i < other.segments.length; i += step) {
      const seg = other.segments[i];
      if (dist2(snake.headX, snake.headY, seg.x, seg.y) > avoid2) continue;
      const toSeg = Math.atan2(seg.y - snake.headY, seg.x - snake.headX);
      // Only dodge things in front of us; steer to the opposite side.
      if (Math.abs(normalizeAngle(toSeg - snake.heading)) < Math.PI * 0.6) {
        return normalizeAngle(toSeg + Math.PI);
      }
    }
  }
  return null;
}

/** Choose a bot's target heading for this tick. */
function botSteer(arena: ArenaState, snake: SnakeState, dt: number, rng: Rng): number {
  const cfg = arena.config;

  // 1. Walls — turn back toward the center before we clip the edge.
  const nearWall =
    snake.headX < WALL_MARGIN ||
    snake.headX > cfg.worldWidth - WALL_MARGIN ||
    snake.headY < WALL_MARGIN ||
    snake.headY > cfg.worldHeight - WALL_MARGIN;
  if (nearWall) {
    const toCenter = angleTo(snake, cfg.worldWidth / 2, cfg.worldHeight / 2);
    return normalizeAngle(toCenter + rng.float(-0.3, 0.3));
  }

  // 2. Dodge other snakes (highest priority once clear of walls).
  const dodge = dodgeHeading(arena, snake);
  if (dodge !== null) return dodge;

  // 3. During its own challenge, most bots go for their correct orb (some miss).
  if (snake.challengePhase === "active" && !snake.answered && snake.answers.length > 0) {
    const target = rng.bool(0.8)
      ? snake.answers.find((a) => a.isCorrect)
      : rng.pick(snake.answers);
    if (target) return angleTo(snake, target.x, target.y);
  }

  // 4. Chase the nearest food.
  const food = nearestFood(arena, snake);
  if (food) return angleTo(snake, food.x, food.y);

  // 5. Wander — occasionally pick a new gentle heading.
  snake.botTimer -= dt;
  if (snake.botTimer <= 0) {
    snake.botWanderHeading = normalizeAngle(snake.heading + rng.float(-1.2, 1.2));
    snake.botTimer = rng.float(0.6, 1.8);
  }
  return snake.botWanderHeading;
}

/** Set the target heading for every living bot. */
export function updateBots(arena: ArenaState, dt: number, rng: Rng): void {
  for (const snake of arena.snakes) {
    if (snake.isBot && snake.alive) {
      snake.targetHeading = botSteer(arena, snake, dt, rng);
    }
  }
}
