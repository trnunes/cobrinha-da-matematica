/**
 * movement.ts — heading + trail-following, fixed timestep (§5, §7), per snake.
 *
 * Each snake has a heading and a target heading (from steer commands / bot AI).
 * Each tick the heading turns toward the target at a capped rate (no instant
 * reverse), the head advances, the trail records head history, and the rendered
 * body segments are placed at fixed arc-length intervals back along that trail.
 * All pure float math → deterministic.
 *
 * These functions take a SimConfig explicitly (instead of reading it off a world)
 * so they work for any snake in the arena and for the client-side body rebuild.
 */

import type { Point, SimConfig, SnakeState } from "../WorldState";

const TWO_PI = Math.PI * 2;

/** Wrap an angle into (-π, π]. */
export function normalizeAngle(a: number): number {
  a = a % TWO_PI;
  if (a > Math.PI) a -= TWO_PI;
  if (a <= -Math.PI) a += TWO_PI;
  return a;
}

/** Turn `current` toward `target`, by at most `maxDelta` radians. */
export function turnToward(current: number, target: number, maxDelta: number): number {
  let diff = normalizeAngle(target - current);
  if (diff > maxDelta) diff = maxDelta;
  else if (diff < -maxDelta) diff = -maxDelta;
  return normalizeAngle(current + diff);
}

function dist(a: Point, b: Point): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Turn toward target heading and advance the head (wall handling happens after). */
export function advanceSnake(snake: SnakeState, cfg: SimConfig, dt: number): void {
  snake.heading = turnToward(snake.heading, snake.targetHeading, cfg.turnRate * dt);
  const turbo = snake.mushroomTurboTimer > 0 ? cfg.mushroomTurboSpeedMultiplier : 1;
  const step = snake.speed * snake.raySpeedMultiplier * turbo * dt;
  snake.headX += Math.cos(snake.heading) * step;
  snake.headY += Math.sin(snake.heading) * step;
}

/** How much trail history we need to place every segment, plus a small buffer. */
function neededTrailDistance(snake: SnakeState, cfg: SimConfig): number {
  return (snake.segmentCount + 3) * cfg.segmentSpacing;
}

/** Record the current head position and trim stale history. */
export function pushTrail(snake: SnakeState, cfg: SimConfig): void {
  snake.trail.unshift({ x: snake.headX, y: snake.headY });

  const needed = neededTrailDistance(snake, cfg);
  let acc = 0;
  let cut = snake.trail.length;
  for (let i = 1; i < snake.trail.length; i++) {
    acc += dist(snake.trail[i - 1], snake.trail[i]);
    if (acc >= needed) {
      cut = i + 1;
      break;
    }
  }
  if (cut < snake.trail.length) snake.trail.length = cut;
}

/**
 * Place a body chain at fixed arc-length intervals along a trail. Pure helper so
 * the client can rebuild a remote snake's body from the head samples it receives.
 */
export function buildSegments(
  trail: Point[],
  headX: number,
  headY: number,
  segmentCount: number,
  spacing: number,
): Point[] {
  const out: Point[] = [{ x: headX, y: headY }];

  if (trail.length >= 2) {
    let segIndex = 1;
    let targetDist = spacing;
    let acc = 0; // distance from head to trail[i-1]
    for (let i = 1; i < trail.length && segIndex < segmentCount; i++) {
      const prev = trail[i - 1];
      const cur = trail[i];
      const segLen = dist(prev, cur);
      while (segLen > 0 && acc + segLen >= targetDist && segIndex < segmentCount) {
        const t = (targetDist - acc) / segLen;
        out.push({ x: prev.x + (cur.x - prev.x) * t, y: prev.y + (cur.y - prev.y) * t });
        segIndex++;
        targetDist += spacing;
      }
      acc += segLen;
    }
  }

  // Pad any remaining segments at the last known point (trail not long enough
  // yet, e.g. right after growing). They unfurl naturally over the next ticks.
  const last = out[out.length - 1];
  while (out.length < segmentCount) out.push({ x: last.x, y: last.y });

  return out;
}

/** Recompute the body chain for an authoritative snake. */
export function recomputeSegments(snake: SnakeState, cfg: SimConfig): void {
  snake.segments = buildSegments(
    snake.trail,
    snake.headX,
    snake.headY,
    snake.segmentCount,
    cfg.segmentSpacing,
  );
}

/** Seed the trail backward from the head so the snake starts as a clean line. */
export function seedTrail(snake: SnakeState, cfg: SimConfig): void {
  const stepLen = Math.max(1, snake.speed / cfg.simTickHz);
  const needed = neededTrailDistance(snake, cfg);
  const count = Math.ceil(needed / stepLen) + 2;
  const cos = Math.cos(snake.heading);
  const sin = Math.sin(snake.heading);
  const trail: Point[] = [];
  for (let i = 0; i < count; i++) {
    trail.push({ x: snake.headX - cos * stepLen * i, y: snake.headY - sin * stepLen * i });
  }
  snake.trail = trail;
}
