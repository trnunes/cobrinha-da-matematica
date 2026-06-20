/**
 * ProjectileLayer — draws math-shot bolts from the compact wire shape. Pooled and
 * view-culled like FoodLayer; bolts are tinted with their owner's snake colour so
 * you can tell whose shot is whose. Static per frame (the sim moves them), so no
 * interpolation — the snapshot cadence is fast enough for short-lived bolts.
 */
import Phaser from "phaser";
import type { NetProjectile } from "../../net/protocol";
import { DEPTH, SNAKE_PALETTE, TEXTURE } from "../constants";

const BOLT_DIAMETER = 26;

export class ProjectileLayer {
  private pool: Phaser.GameObjects.Image[] = [];

  constructor(private scene: Phaser.Scene) {}

  render(bolts: NetProjectile[], view: Phaser.Geom.Rectangle): void {
    let used = 0;
    for (const b of bolts) {
      if (
        b.x < view.x - BOLT_DIAMETER ||
        b.x > view.right + BOLT_DIAMETER ||
        b.y < view.y - BOLT_DIAMETER ||
        b.y > view.bottom + BOLT_DIAMETER
      ) {
        continue;
      }
      const sprite = this.acquire(used++);
      sprite.setPosition(b.x, b.y);
      sprite.setTint(SNAKE_PALETTE[b.c % SNAKE_PALETTE.length]);
      sprite.setVisible(true);
    }
    for (let i = used; i < this.pool.length; i++) this.pool[i].setVisible(false);
  }

  private acquire(i: number): Phaser.GameObjects.Image {
    let sprite = this.pool[i];
    if (!sprite) {
      sprite = this.scene.add
        .image(0, 0, TEXTURE.projectile)
        .setDisplaySize(BOLT_DIAMETER, BOLT_DIAMETER)
        .setDepth(DEPTH.projectile);
      this.pool[i] = sprite;
    }
    return sprite;
  }

  destroy(): void {
    for (const s of this.pool) s.destroy();
    this.pool = [];
  }
}
