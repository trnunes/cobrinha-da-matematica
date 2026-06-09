/**
 * FoodLayer — draws the plain food orbs. Pooled and view-culled: only orbs
 * inside the camera view get a sprite, so a big world with hundreds of orbs
 * stays cheap on low-end devices (§12). Food is static, so no interpolation.
 */
import Phaser from "phaser";
import type { Orb } from "../../core/WorldState";
import { DEPTH, PALETTE, TEXTURE } from "../constants";

export class FoodLayer {
  private pool: Phaser.GameObjects.Image[] = [];

  constructor(
    private scene: Phaser.Scene,
    private diameter: number,
  ) {}

  render(orbs: Orb[], view: Phaser.Geom.Rectangle): void {
    const margin = this.diameter;
    let used = 0;
    for (const o of orbs) {
      if (
        o.x < view.x - margin ||
        o.x > view.right + margin ||
        o.y < view.y - margin ||
        o.y > view.bottom + margin
      ) {
        continue;
      }
      const sprite = this.acquire(used++);
      sprite.setPosition(o.x, o.y);
      sprite.setTint(PALETTE.food[o.colorIndex % PALETTE.food.length]);
      sprite.setVisible(true);
    }
    for (let i = used; i < this.pool.length; i++) this.pool[i].setVisible(false);
  }

  private acquire(i: number): Phaser.GameObjects.Image {
    let sprite = this.pool[i];
    if (!sprite) {
      sprite = this.scene.add
        .image(0, 0, TEXTURE.food)
        .setDepth(DEPTH.food)
        .setDisplaySize(this.diameter, this.diameter);
      this.pool[i] = sprite;
    }
    return sprite;
  }

  destroy(): void {
    for (const s of this.pool) s.destroy();
    this.pool = [];
  }
}
