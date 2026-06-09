/** Layout anchors for the fixed 960×640 logical canvas (§6 Scale FIT). */
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from "../constants";

export const CX = LOGICAL_WIDTH / 2;
export const CY = LOGICAL_HEIGHT / 2;

/** Evenly spaced Y positions for a vertical stack of `n` items centred on `centerY`. */
export function columnY(centerY: number, gap: number, n: number): number[] {
  const total = gap * (n - 1);
  const start = centerY - total / 2;
  return Array.from({ length: n }, (_, i) => start + i * gap);
}

/** X positions for a centred row of `n` items with the given `gap`. */
export function rowX(centerX: number, gap: number, n: number): number[] {
  const total = gap * (n - 1);
  const start = centerX - total / 2;
  return Array.from({ length: n }, (_, i) => start + i * gap);
}
