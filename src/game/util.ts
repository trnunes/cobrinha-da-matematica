/** Small render-side helpers (interpolation + formatting). */
import type { Point } from "../core/WorldState";

const TWO_PI = Math.PI * 2;

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/** Shortest-path angle interpolation (radians). */
export function lerpAngle(a: number, b: number, t: number): number {
  let diff = (b - a) % TWO_PI;
  if (diff > Math.PI) diff -= TWO_PI;
  if (diff < -Math.PI) diff += TWO_PI;
  return a + diff * t;
}

export function interpPoint(a: Point, b: Point, t: number): Point {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
}

/** Whole seconds remaining, for the HUD timer. */
export function formatSeconds(seconds: number): string {
  return String(Math.max(0, Math.ceil(seconds)));
}
