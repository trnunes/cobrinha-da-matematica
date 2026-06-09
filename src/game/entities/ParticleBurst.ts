/**
 * ParticleBurst — a small pooled sparkle burst for correct answers. Manual pool
 * (rather than an emitter) keeps it controllable and cheap; particle count is
 * reduced on small/low-end screens (§12, Prompt G). Visual only — uses
 * Math.random freely (not part of the deterministic core).
 */
import Phaser from "phaser";
import { DEPTH, PALETTE, TEXTURE } from "../constants";

export class ParticleBurst {
  private pool: Phaser.GameObjects.Image[] = [];

  constructor(
    private scene: Phaser.Scene,
    private reduced = false,
  ) {}

  burst(x: number, y: number, color: number = PALETTE.sparkle): void {
    const count = this.reduced ? 6 : 14;
    for (let i = 0; i < count; i++) {
      const p = this.acquire();
      const angle = Math.random() * Math.PI * 2;
      const dist = 26 + Math.random() * 54;
      const size = 8 + Math.random() * 10;

      p.setPosition(x, y);
      p.setDisplaySize(size, size);
      p.setTint(color);
      p.setAlpha(1);
      p.setVisible(true);
      p.setActive(true);

      this.scene.tweens.add({
        targets: p,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        alpha: 0,
        scale: 0,
        duration: 420 + Math.random() * 220,
        ease: "Cubic.out",
        onComplete: () => {
          p.setVisible(false);
          p.setActive(false);
        },
      });
    }
  }

  private acquire(): Phaser.GameObjects.Image {
    const free = this.pool.find((p) => !p.active);
    if (free) {
      this.scene.tweens.killTweensOf(free);
      return free;
    }
    const p = this.scene.add.image(0, 0, TEXTURE.particle).setDepth(DEPTH.particle);
    p.setActive(false).setVisible(false);
    this.pool.push(p);
    return p;
  }

  destroy(): void {
    for (const p of this.pool) {
      this.scene.tweens.killTweensOf(p);
      p.destroy();
    }
    this.pool = [];
  }
}
