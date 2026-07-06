/**
 * ButtonFactory — large, touch-friendly rounded-rect buttons drawn with
 * Graphics (so they stay crisp at any size, §15). Includes press/hover feedback
 * and enforces the §13 minimum touch size.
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

  const container = scene.add.container(opts.x, opts.y);
  const shadow = scene.add.graphics();
  const face = scene.add.graphics();
  const label = addText(scene, 0, 0, opts.label, fontSize, textColor);

  let selected = opts.selected ?? false;

  const redraw = (scale: number, darken: boolean): void => {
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
    container.setScale(scale);
  };

  redraw(1, false);
  container.add([shadow, face, label]);
  container.setSize(width, height);
  container.setInteractive(
    new Phaser.Geom.Rectangle(-width / 2, -height / 2, width, height),
    Phaser.Geom.Rectangle.Contains,
  );

  container.on("pointerover", () => redraw(1.03, true));
  container.on("pointerout", () => redraw(1, false));
  container.on("pointerdown", (_pointer: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
    event.stopPropagation();
    redraw(0.95, true);
    opts.onClick();
  });
  container.on("pointerup", () => {
    redraw(1.03, true);
  });

  return {
    container,
    setSelected(value: boolean) {
      selected = value;
      redraw(1, false);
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
