/** Phaser game config (§6): Scale FIT + CENTER_BOTH at a logical 960×640. */
import Phaser from "phaser";
import { css, LOGICAL_HEIGHT, LOGICAL_WIDTH, PALETTE } from "./constants";
import { BootScene } from "./scenes/BootScene";
import { StartScene } from "./scenes/StartScene";
import { GameScene } from "./scenes/GameScene";
import { GameOverScene } from "./scenes/GameOverScene";

export function createGameConfig(parent: string): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent,
    backgroundColor: css(PALETTE.bgTop),
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: LOGICAL_WIDTH,
      height: LOGICAL_HEIGHT,
    },
    render: {
      antialias: true,
      powerPreference: "high-performance",
    },
    scene: [BootScene, StartScene, GameScene, GameOverScene],
  };
}
