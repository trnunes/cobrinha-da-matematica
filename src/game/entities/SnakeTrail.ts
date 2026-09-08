import type { Point } from "../../core/WorldState";
import { lerp } from "../util";

const MIN_SAMPLE_DISTANCE = 0.5;
const COMPACT_AFTER_SAMPLES = 64;

export interface ClientRenderTrail {
  points: Point[];
  start: number;
  distance: number;
}

export function createClientRenderTrail(): ClientRenderTrail {
  return { points: [], start: 0, distance: 0 };
}

export function appendTrailSample(
  trail: ClientRenderTrail,
  x: number,
  y: number,
  neededDistance: number,
): void {
  const last = trail.points[trail.points.length - 1];
  if (last) {
    const distance = Math.hypot(x - last.x, y - last.y);
    if (distance <= MIN_SAMPLE_DISTANCE) return;
    trail.distance += distance;
  }
  trail.points.push({ x, y });

  while (trail.start + 1 < trail.points.length) {
    const first = trail.points[trail.start];
    const second = trail.points[trail.start + 1];
    const edge = Math.hypot(second.x - first.x, second.y - first.y);
    if (trail.distance - edge < neededDistance) break;
    trail.distance -= edge;
    trail.start++;
  }

  // Compact only occasionally. Normal snapshot handling stays O(1) instead
  // of shifting or rescanning the entire retained trail on every update.
  if (trail.start >= COMPACT_AFTER_SAMPLES && trail.start * 2 >= trail.points.length) {
    trail.points.splice(0, trail.start);
    trail.start = 0;
  }
}

export function captureInterpolatedPoints(previous: Point[], current: Point[], alpha: number): void {
  const previousLength = previous.length;
  for (let i = 0; i < current.length; i++) {
    const to = current[i];
    const from = previousLength > 0 ? previous[Math.min(i, previousLength - 1)] : to;
    const fromX = from.x;
    const fromY = from.y;
    writePoint(previous, i, lerp(fromX, to.x, alpha), lerp(fromY, to.y, alpha));
  }
  previous.length = current.length;
}

export function copyPoints(target: Point[], source: Point[]): void {
  for (let i = 0; i < source.length; i++) {
    writePoint(target, i, source[i].x, source[i].y);
  }
  target.length = source.length;
}

export function rebuildSegmentsFromTail(
  out: Point[],
  trail: ClientRenderTrail,
  headX: number,
  headY: number,
  segmentCount: number,
  spacing: number,
): void {
  writePoint(out, 0, headX, headY);
  let placed = 1;
  let targetDistance = spacing;
  let accumulated = 0;
  for (let i = trail.points.length - 2; i >= trail.start && placed < segmentCount; i--) {
    const newer = trail.points[i + 1];
    const older = trail.points[i];
    const dx = older.x - newer.x;
    const dy = older.y - newer.y;
    const edgeLength = Math.sqrt(dx * dx + dy * dy);
    while (
      edgeLength > 0 &&
      accumulated + edgeLength >= targetDistance &&
      placed < segmentCount
    ) {
      const amount = (targetDistance - accumulated) / edgeLength;
      writePoint(out, placed, newer.x + dx * amount, newer.y + dy * amount);
      placed++;
      targetDistance += spacing;
    }
    accumulated += edgeLength;
  }

  const last = out[Math.max(0, placed - 1)];
  while (placed < segmentCount) {
    writePoint(out, placed++, last.x, last.y);
  }
  out.length = segmentCount;
}

function writePoint(points: Point[], index: number, x: number, y: number): void {
  const point = points[index];
  if (point) {
    point.x = x;
    point.y = y;
  } else {
    points[index] = { x, y };
  }
}
