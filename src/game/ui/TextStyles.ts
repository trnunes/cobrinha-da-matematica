/** Centralised text creation so every label uses the same font + crisp resolution. */
import Phaser from "phaser";
import { css, FONT_FAMILY, PALETTE } from "../constants";

type StyleOverrides = Partial<Phaser.Types.GameObjects.Text.TextStyle>;

/** Higher render resolution keeps text sharp through Scale.FIT up/down-scaling. */
function textResolution(): number {
  const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  return Math.min(3, Math.max(2, dpr));
}

export function addText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: number,
  color: number = PALETTE.textDark,
  overrides: StyleOverrides = {},
): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, text, {
    fontFamily: FONT_FAMILY,
    fontSize: `${size}px`,
    color: css(color),
    fontStyle: "bold",
    align: "center",
    ...overrides,
  });
  t.setResolution(textResolution());
  t.setOrigin(0.5);
  return t;
}
