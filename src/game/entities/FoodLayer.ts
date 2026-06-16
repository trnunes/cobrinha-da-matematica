/**
 * FoodLayer — draws orbs (plain food or death-food) from the compact wire shape.
 * Pooled and view-culled: only orbs inside the camera view get a sprite, so a big
 * arena with hundreds of orbs stays cheap on low-end devices (§12). Orbs are
 * static, so no interpolation. Tint + size come from the layer's palette/scale.
 */
import Phaser from "phaser";
import type { NetOrb } from "../../net/protocol";
import { DEPTH, TEXTURE } from "../constants";

export interface FoodLayerOptions {
  palette: readonly number[];
  sizeScale: number; // sprite diameter = orb.r * sizeScale
  depth?: number;
}

export class FoodLayer {
  private pool: Phaser.GameObjects.Image[] = [];
  private readonly palette: readonly number[];
  private readonly sizeScale: number;
  private readonly depth: number;

  constructor(private scene: Phaser.Scene, opts: FoodLayerOptions) {
    this.palette = opts.palette;
    this.sizeScale = opts.sizeScale;
    this.depth = opts.depth ?? DEPTH.food;
  }

  render(orbs: NetOrb[], view: Phaser.Geom.Rectangle): void {
    let used = 0;
    for (const o of orbs) {
      const d = o.r * this.sizeScale;
      if (o.x < view.x - d || o.x > view.right + d || o.y < view.y - d || o.y > view.bottom + d) {
        continue;
      }
      const sprite = this.acquire(used++);
      sprite.setPosition(o.x, o.y);
      sprite.setDisplaySize(d, d);
      sprite.setTint(this.palette[o.c % this.palette.length]);
      sprite.setVisible(true);
    }
    for (let i = used; i < this.pool.length; i++) this.pool[i].setVisible(false);
  }

  private acquire(i: number): Phaser.GameObjects.Image {
    let sprite = this.pool[i];
    if (!sprite) {
      sprite = this.scene.add.image(0, 0, TEXTURE.food).setDepth(this.depth);
      this.pool[i] = sprite;
    }
    return sprite;
  }

  destroy(): void {
    for (const s of this.pool) s.destroy();
    this.pool = [];
  }
}
