/**
 * ResponsiveLayoutSystem — detects device kind + orientation and the matching
 * answer-bubble radius (§13, Prompt G). The in-canvas layout is fixed at
 * 960×640 (Scale FIT), so this drives bubble sizing + the orientation overlay.
 */
import Phaser from "phaser";
import { BUBBLE_RADIUS_BY_DEVICE } from "../constants";
import type { DeviceKind, LayoutInfo, Orientation } from "../types";

export function detectLayout(): LayoutInfo {
  const w = typeof window !== "undefined" ? window.innerWidth : 1280;
  const h = typeof window !== "undefined" ? window.innerHeight : 800;
  const maxDim = Math.max(w, h);
  const minDim = Math.min(w, h);
  const orientation: Orientation = h >= w ? "portrait" : "landscape";

  let device: DeviceKind;
  if (maxDim < 820) device = "phone";
  else if (maxDim < 1200) device = "tablet";
  else device = "desktop";
  // A short side means a phone even in landscape (e.g. 844×390).
  if (minDim < 500) device = "phone";

  return { device, orientation, bubbleRadius: BUBBLE_RADIUS_BY_DEVICE[device] };
}

export class ResponsiveLayoutSystem {
  private current: LayoutInfo;
  private handlers: Array<(layout: LayoutInfo) => void> = [];
  private readonly boundOnResize: () => void;

  constructor(private scene: Phaser.Scene) {
    this.current = detectLayout();
    this.boundOnResize = () => this.refresh();
    window.addEventListener("resize", this.boundOnResize);
    window.addEventListener("orientationchange", this.boundOnResize);
    this.scene.scale.on(Phaser.Scale.Events.RESIZE, this.boundOnResize);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.scene.events.once(Phaser.Scenes.Events.DESTROY, this.destroy, this);
  }

  get(): LayoutInfo {
    return this.current;
  }

  onChange(handler: (layout: LayoutInfo) => void): void {
    this.handlers.push(handler);
  }

  private refresh(): void {
    const next = detectLayout();
    if (
      next.device === this.current.device &&
      next.orientation === this.current.orientation
    ) {
      return;
    }
    this.current = next;
    for (const h of this.handlers) h(next);
  }

  destroy(): void {
    window.removeEventListener("resize", this.boundOnResize);
    window.removeEventListener("orientationchange", this.boundOnResize);
    this.scene.scale.off(Phaser.Scale.Events.RESIZE, this.boundOnResize);
    this.handlers = [];
  }
}
