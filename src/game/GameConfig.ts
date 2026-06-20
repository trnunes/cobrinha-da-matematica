/**
 * Phaser game config. Scale.RESIZE so the canvas fills the whole device in
 * whatever orientation the phone is in (no forced landscape, no letterbox).
 * Each scene lays itself out from `this.scale.width/height` and reflows on resize.
 */
import Phaser from "phaser";
import { css, PALETTE } from "./constants";
import { BootScene } from "./scenes/BootScene";
import { StartScene } from "./scenes/StartScene";
import { GameScene } from "./scenes/GameScene";
import { GameOverScene } from "./scenes/GameOverScene";
import { LetterScene } from "./scenes/LetterScene";

export function createGameConfig(parent: string): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent,
    backgroundColor: css(PALETTE.bgTop),
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.NO_CENTER,
      width: typeof window !== "undefined" ? window.innerWidth : 960,
      height: typeof window !== "undefined" ? window.innerHeight : 640,
    },
    // Enable multitouch: one thumb steers (drag) while the other taps FIRE.
    // Phaser defaults to a single touch pointer, which silently drops the
    // second finger — so on a phone you could never shoot while steering.
    input: { activePointers: 3 },
    render: {
      antialias: true,
      powerPreference: "high-performance",
    },
    scene: [BootScene, StartScene, GameScene, GameOverScene, LetterScene],
  };
}
