/**
 * BootScene — generate every texture once (§15), then hand off to the start
 * screen. No file loading: all art is code-generated.
 */
import Phaser from "phaser";
import { generateAllTextures } from "../assets/GeneratedAssets";
import { SCENE_KEYS } from "../types";

export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.Boot);
  }

  create(): void {
    generateAllTextures(this);
    this.scene.start(SCENE_KEYS.Start);
  }
}
