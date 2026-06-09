/**
 * SnakeView — draws the snake from snapshots, interpolating between the last two
 * (§7.5). It owns NO game logic: it only reads WorldState.segments / heading and
 * positions pooled sprites. Tail-to-head depth so the head sits on top.
 */
import Phaser from "phaser";
import type { WorldState } from "../../core/WorldState";
import { DEPTH, TEXTURE } from "../constants";
import { interpPoint, lerpAngle } from "../util";

export class SnakeView {
  private head: Phaser.GameObjects.Image;
  private bodies: Phaser.GameObjects.Image[] = [];
  private readonly headSize: number;
  private readonly bodySize: number;

  constructor(private scene: Phaser.Scene, radius: number) {
    this.headSize = radius * 2.5;
    this.bodySize = radius * 2.2;
    this.head = scene.add
      .image(0, 0, TEXTURE.snakeHead)
      .setDepth(DEPTH.snakeHead)
      .setDisplaySize(this.headSize, this.headSize);
  }

  render(
    prev: WorldState,
    curr: WorldState,
    alpha: number,
    view?: Phaser.Geom.Rectangle,
  ): void {
    const segs = curr.segments;
    const psegs = prev.segments;
    if (segs.length === 0) return;

    const bodyCount = segs.length - 1;
    this.ensureBodies(bodyCount);

    // Head
    const ph = psegs[0] ?? segs[0];
    const h = interpPoint(ph, segs[0], alpha);
    this.head.setPosition(h.x, h.y);
    this.head.setRotation(lerpAngle(prev.heading, curr.heading, alpha));

    // Body — index 1..n-1; closer-to-head segments render on top. Off-screen
    // segments are hidden (culled) so very long snakes stay cheap.
    const margin = this.bodySize;
    for (let i = 1; i < segs.length; i++) {
      const prevSeg = psegs[Math.min(i, psegs.length - 1)] ?? segs[i];
      const p = interpPoint(prevSeg, segs[i], alpha);
      const sprite = this.bodies[i - 1];
      if (
        view &&
        (p.x < view.x - margin ||
          p.x > view.right + margin ||
          p.y < view.y - margin ||
          p.y > view.bottom + margin)
      ) {
        sprite.setVisible(false);
        continue;
      }
      sprite.setVisible(true);
      sprite.setPosition(p.x, p.y);
      sprite.setDepth(DEPTH.snakeBody + (segs.length - i));
    }
    for (let j = bodyCount; j < this.bodies.length; j++) {
      this.bodies[j].setVisible(false);
    }
  }

  /** Brief celebratory scale pulse on the head (correct-answer feedback). */
  pulse(): void {
    const base = this.headSize;
    this.scene.tweens.add({
      targets: this.head,
      displayWidth: base * 1.18,
      displayHeight: base * 1.18,
      duration: 110,
      yoyo: true,
      ease: "Sine.inOut",
      onComplete: () => this.head.setDisplaySize(base, base),
    });
  }

  private ensureBodies(count: number): void {
    while (this.bodies.length < count) {
      const sprite = this.scene.add
        .image(0, 0, TEXTURE.snakeBody)
        .setDepth(DEPTH.snakeBody)
        .setDisplaySize(this.bodySize, this.bodySize);
      this.bodies.push(sprite);
    }
  }

  destroy(): void {
    this.head.destroy();
    for (const b of this.bodies) b.destroy();
    this.bodies = [];
  }
}
