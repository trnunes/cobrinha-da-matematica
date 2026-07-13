/** Layout anchors for the 960×640 menu design (scaled to fit via a camera). */
import Phaser from "phaser";
import { css, LOGICAL_HEIGHT, LOGICAL_WIDTH, PALETTE } from "../constants";

export const CX = LOGICAL_WIDTH / 2;
export const CY = LOGICAL_HEIGHT / 2;

/**
 * Make a menu scene's camera zoom-fit and centre the 960×640 design in any
 * screen/orientation (RESIZE mode). Menu objects keep their design coordinates
 * and stay clickable (they are not screen-pinned, so camera zoom maps input
 * correctly). Bars around the design are filled with the background colour.
 */
export function installDesignFit(scene: Phaser.Scene, opts: { portraitMinVisibleWidth?: number } = {}): void {
  const cam = scene.cameras.main;
  cam.setBackgroundColor(css(PALETTE.bgTop));
  const fit = (): void => {
    const { width, height } = scene.scale;
    const portrait = height > width;
    const portraitWidth = opts.portraitMinVisibleWidth;
    const zoom =
      portrait && portraitWidth
        ? Math.min(width / portraitWidth, height / LOGICAL_HEIGHT)
        : Math.min(width / LOGICAL_WIDTH, height / LOGICAL_HEIGHT);
    cam.setZoom(zoom);
    cam.centerOn(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2);
  };
  fit();
  scene.scale.on(Phaser.Scale.Events.RESIZE, fit);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.scale.off(Phaser.Scale.Events.RESIZE, fit));
}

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
