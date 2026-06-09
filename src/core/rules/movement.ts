/**
 * movement.ts — heading + trail-following, fixed timestep (§5, §7).
 *
 * The snake has a heading and a target heading (from steer commands). Each tick
 * the heading turns toward the target at a capped rate (so there is no instant
 * reverse into itself), the head advances, the trail records head history, and
 * the rendered body segments are placed at fixed arc-length intervals back along
 * that trail. All pure float math → deterministic.
 */

import type { Point, WorldState } from "../WorldState";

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

/** Turn toward target heading and advance the head (wall clamp happens after). */
export function advanceSnake(world: WorldState, dt: number): void {
  const cfg = world.config;
  world.heading = turnToward(world.heading, world.targetHeading, cfg.turnRate * dt);
  const step = world.speed * dt;
  world.headX += Math.cos(world.heading) * step;
  world.headY += Math.sin(world.heading) * step;
}

/** How much trail history we need to place every segment, plus a small buffer. */
function neededTrailDistance(world: WorldState): number {
  return (world.segmentCount + 3) * world.config.segmentSpacing;
}

/** Record the current head position and trim stale history. */
export function pushTrail(world: WorldState): void {
  world.trail.unshift({ x: world.headX, y: world.headY });

  const needed = neededTrailDistance(world);
  let acc = 0;
  let cut = world.trail.length;
  for (let i = 1; i < world.trail.length; i++) {
    acc += dist(world.trail[i - 1], world.trail[i]);
    if (acc >= needed) {
      cut = i + 1;
      break;
    }
  }
  if (cut < world.trail.length) world.trail.length = cut;
}

/** Place the body chain at fixed arc-length intervals along the trail. */
export function recomputeSegments(world: WorldState): void {
  const spacing = world.config.segmentSpacing;
  const trail = world.trail;
  const out: Point[] = [{ x: world.headX, y: world.headY }];

  if (trail.length >= 2) {
    let segIndex = 1;
    let targetDist = spacing;
    let acc = 0; // distance from head to trail[i-1]
    for (let i = 1; i < trail.length && segIndex < world.segmentCount; i++) {
      const prev = trail[i - 1];
      const cur = trail[i];
      const segLen = dist(prev, cur);
      while (segLen > 0 && acc + segLen >= targetDist && segIndex < world.segmentCount) {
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
  while (out.length < world.segmentCount) out.push({ x: last.x, y: last.y });

  world.segments = out;
}

/** Seed the trail backward from the head so the snake starts as a clean line. */
export function seedTrail(world: WorldState): void {
  const cfg = world.config;
  const stepLen = Math.max(1, world.speed / cfg.simTickHz);
  const needed = neededTrailDistance(world);
  const count = Math.ceil(needed / stepLen) + 2;
  const cos = Math.cos(world.heading);
  const sin = Math.sin(world.heading);
  const trail: Point[] = [];
  for (let i = 0; i < count; i++) {
    trail.push({ x: world.headX - cos * stepLen * i, y: world.headY - sin * stepLen * i });
  }
  world.trail = trail;
}
