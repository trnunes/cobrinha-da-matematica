/**
 * ProjectileLayer — draws math-shot bolts from the compact wire shape. Pooled and
 * view-culled like FoodLayer; bolts are tinted with their owner's snake colour so
 * you can tell whose shot is whose. Static per frame (the sim moves them), so no
 * interpolation — the snapshot cadence is fast enough for short-lived bolts.
 */
import Phaser from "phaser";
import type { NetProjectile } from "../../net/protocol";
import { DEPTH, SNAKE_PALETTE, TEXTURE } from "../constants";
import { lerp } from "../util";

const BOLT_DIAMETER = 26;

interface ProjectileRender {
  sprite: Phaser.GameObjects.Image;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  seen: boolean;
}

export class ProjectileLayer {
  private renders = new Map<number, ProjectileRender>();
  private freeSprites: Phaser.GameObjects.Image[] = [];

  constructor(private scene: Phaser.Scene) {}

  sync(bolts: NetProjectile[], alpha = 1): void {
    for (const render of this.renders.values()) render.seen = false;
    for (const b of bolts) {
      let render = this.renders.get(b.id);
      if (!render) {
        render = {
          sprite: this.acquire(),
          fromX: b.x,
          fromY: b.y,
          toX: b.x,
          toY: b.y,
          seen: true,
        };
        this.renders.set(b.id, render);
      } else {
        render.fromX = lerp(render.fromX, render.toX, alpha);
        render.fromY = lerp(render.fromY, render.toY, alpha);
        render.toX = b.x;
        render.toY = b.y;
        render.seen = true;
      }
      render.sprite.setTint(SNAKE_PALETTE[b.c % SNAKE_PALETTE.length]);
    }

    for (const [id, render] of this.renders) {
      if (render.seen) continue;
      render.sprite.setVisible(false);
      this.freeSprites.push(render.sprite);
      this.renders.delete(id);
    }
  }

  render(alpha: number, view: Phaser.Geom.Rectangle): void {
    for (const render of this.renders.values()) {
      const x = lerp(render.fromX, render.toX, alpha);
      const y = lerp(render.fromY, render.toY, alpha);
      if (
        x < view.x - BOLT_DIAMETER ||
        x > view.right + BOLT_DIAMETER ||
        y < view.y - BOLT_DIAMETER ||
        y > view.bottom + BOLT_DIAMETER
      ) {
        render.sprite.setVisible(false);
        continue;
      }
      render.sprite.setPosition(x, y).setVisible(true);
    }
  }

  private acquire(): Phaser.GameObjects.Image {
    let sprite = this.freeSprites.pop();
    if (!sprite) {
      sprite = this.scene.add
        .image(0, 0, TEXTURE.projectile)
        .setDisplaySize(BOLT_DIAMETER, BOLT_DIAMETER)
        .setDepth(DEPTH.projectile);
    }
    return sprite;
  }

  destroy(): void {
    for (const render of this.renders.values()) render.sprite.destroy();
    for (const sprite of this.freeSprites) sprite.destroy();
    this.renders.clear();
    this.freeSprites = [];
  }
}
