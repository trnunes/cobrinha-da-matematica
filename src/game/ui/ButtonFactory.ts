/**
 * ButtonFactory — large, touch-friendly rounded-rect buttons drawn with
 * Graphics (so they stay crisp at any size, §15). Keeps the hit target stable
 * while giving restrained press/hover feedback.
 */
import Phaser from "phaser";
import { MIN_TOUCH_BUTTON_SIZE, PALETTE } from "../constants";
import { addText } from "./TextStyles";

export interface ButtonOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  onClick: () => void;
  fill?: number;
  textColor?: number;
  fontSize?: number;
  selected?: boolean;
  labelX?: number;
  /** Extra invisible area around the face, making near-edge taps forgiving. */
  hitPadding?: number;
}

export interface Button {
  container: Phaser.GameObjects.Container;
  setSelected(selected: boolean): void;
  setLabel(text: string): void;
  destroy(): void;
}

export function createButton(scene: Phaser.Scene, opts: ButtonOptions): Button {
  const width = Math.max(opts.width, MIN_TOUCH_BUTTON_SIZE);
  const height = Math.max(opts.height, MIN_TOUCH_BUTTON_SIZE);
  const fill = opts.fill ?? PALETTE.primary;
  const textColor = opts.textColor ?? PALETTE.onPrimary;
  const fontSize = opts.fontSize ?? Math.round(height * 0.42);
  const radius = Math.min(20, height / 2);
  const hitPadding = Math.max(0, opts.hitPadding ?? 0);

  const container = scene.add.container(opts.x, opts.y);
  const shadow = scene.add.graphics();
  const face = scene.add.graphics();
  const label = addText(scene, opts.labelX ?? 0, 0, opts.label, fontSize, textColor);

  let selected = opts.selected ?? false;

  const redraw = (darken: boolean): void => {
    const w = width;
    const h = height;
    shadow.clear();
    shadow.fillStyle(0x0f172a, 0.18);
    shadow.fillRoundedRect(-w / 2, -h / 2 + 5, w, h, radius);

    face.clear();
    const faceColor = darken ? darkenColor(fill, 0.12) : fill;
    face.fillStyle(faceColor, 1);
    face.fillRoundedRect(-w / 2, -h / 2, w, h, radius);
    if (selected) {
      face.lineStyle(5, PALETTE.white, 1);
      face.strokeRoundedRect(-w / 2, -h / 2, w, h, radius);
    }
  };

  redraw(false);
  container.add([shadow, face, label]);
  container.setSize(width, height);
  // Phaser adds a Container's display origin before calling the hit callback,
  // so this rectangle is expressed in 0..width / 0..height coordinates. The
  // padding is invisible: it accepts slightly imprecise taps without moving or
  // scaling the visible button.
  container.setInteractive(
    new Phaser.Geom.Rectangle(
      -hitPadding,
      -hitPadding,
      width + hitPadding * 2,
      height + hitPadding * 2,
    ),
    Phaser.Geom.Rectangle.Contains,
  );

  container.on("pointerover", () => redraw(true));
  container.on("pointerout", () => redraw(false));
  container.on("pointerdown", (_pointer: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
    event.stopPropagation();
    redraw(true);
    opts.onClick();
  });
  container.on("pointerup", () => {
    redraw(false);
  });
  container.on("pointerupoutside", () => redraw(false));

  return {
    container,
    setSelected(value: boolean) {
      selected = value;
      redraw(false);
    },
    setLabel(text: string) {
      label.setText(text);
    },
    destroy() {
      container.destroy();
    },
  };
}

function darkenColor(color: number, amount: number): number {
  const r = Math.max(0, Math.round(((color >> 16) & 255) * (1 - amount)));
  const g = Math.max(0, Math.round(((color >> 8) & 255) * (1 - amount)));
  const b = Math.max(0, Math.round((color & 255) * (1 - amount)));
  return (r << 16) | (g << 8) | b;
}
