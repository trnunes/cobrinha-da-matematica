/**
 * SnakesView — draws every snake in the arena from the thin wire data (head x/y,
 * heading, length). It owns NO game logic: per snake it accumulates head samples
 * into a local trail and runs the SAME arc-length placement the sim uses
 * (buildSegments) to reconstruct the body, then interpolates between the last two
 * snapshots. Bodies are tinted per colorIndex; the local player gets a halo + name
 * highlight. Off-screen segments are culled so long snakes stay cheap.
 */
import Phaser from "phaser";
import type { Point } from "../../core/WorldState";
import { buildSegments } from "../../core/rules/movement";
import type { NetSnake } from "../../net/protocol";
import { css, DEPTH, PALETTE, SNAKE_PALETTE, TEXTURE } from "../constants";
import { getSnakeSkin } from "../skins";
import { addText } from "../ui/TextStyles";
import { interpPoint, lerpAngle } from "../util";

const MIN_SAMPLE_DIST = 0.5; // don't record a trail point if the head barely moved

interface SnakeRender {
  head: Phaser.GameObjects.Image;
  face: Phaser.GameObjects.Image | null;
  halo: Phaser.GameObjects.Image | null;
  turboGlow: Phaser.GameObjects.Image;
  shield: Phaser.GameObjects.Image;
  bodyShields: Phaser.GameObjects.Image[];
  shielded: boolean;
  turboActive: boolean;
  label: Phaser.GameObjects.Text;
  bodies: Phaser.GameObjects.Image[];
  trail: Point[];
  prevSegments: Point[];
  currSegments: Point[];
  prevHeading: number;
  currHeading: number;
  length: number;
  color: number;
  bodyTexture: string;
  bodyScale: number;
  tintWithPlayerColor: boolean;
  isSelf: boolean;
  seen: boolean;
}

export class SnakesView {
  private renders = new Map<string, SnakeRender>();
  private readonly headSize: number;
  private readonly bodySize: number;
  private readonly spacing: number;

  constructor(
    private scene: Phaser.Scene,
    radius: number,
    spacing: number,
  ) {
    this.headSize = radius * 2.5;
    this.bodySize = radius * 2.2;
    this.spacing = spacing;
  }

  private colorFor(colorIndex: number): number {
    return SNAKE_PALETTE[colorIndex % SNAKE_PALETTE.length];
  }

  private create(snake: NetSnake): SnakeRender {
    const color = this.colorFor(snake.colorIndex);
    const skin = getSnakeSkin(snake.skinId);
    const head = this.scene.add
      .image(0, 0, skin.headTexture)
      .setDepth(DEPTH.snakeHead)
      .setDisplaySize(this.headSize, this.headSize);
    if (skin.tintWithPlayerColor) head.setTint(color);
    const face = skin.faceTexture
      ? this.scene.add
          .image(0, 0, skin.faceTexture)
          .setDepth(DEPTH.snakeEyes)
          .setDisplaySize(this.headSize, this.headSize)
      : null;
    const turboGlow = this.scene.add
      .image(0, 0, TEXTURE.particle)
      .setDepth(DEPTH.selfRing)
      .setDisplaySize(this.headSize * 1.9, this.headSize * 1.9)
      .setTint(PALETTE.warn)
      .setAlpha(0.6)
      .setVisible(false);
    const shield = this.scene.add
      .image(0, 0, TEXTURE.shield)
      .setDepth(DEPTH.shield)
      .setDisplaySize(this.headSize * 1.5, this.headSize * 1.5)
      .setVisible(false);
    const label = addText(this.scene, 0, 0, snake.name, 16, PALETTE.white, {
      stroke: "#0f172a",
      strokeThickness: 4,
    })
      .setDepth(DEPTH.nameTag)
      .setOrigin(0.5, 1);
    return {
      head,
      face,
      halo: null,
      turboGlow,
      shield,
      bodyShields: [],
      shielded: false,
      turboActive: false,
      label,
      bodies: [],
      trail: [],
      prevSegments: [],
      currSegments: [],
      prevHeading: snake.heading,
      currHeading: snake.heading,
      length: snake.length,
      color,
      bodyTexture: skin.bodyTexture,
      bodyScale: skin.bodyScale,
      tintWithPlayerColor: skin.tintWithPlayerColor,
      isSelf: false,
      seen: true,
    };
  }

  /** Apply a new snapshot's snake list: update trails + segment targets. */
  sync(snakes: NetSnake[], selfId: string): void {
    for (const r of this.renders.values()) r.seen = false;

    for (const snake of snakes) {
      let r = this.renders.get(snake.id);
      if (!r) {
        r = this.create(snake);
        this.renders.set(snake.id, r);
      }
      r.seen = true;
      r.isSelf = snake.id === selfId;
      r.length = snake.length;
      r.shielded = snake.shielded;
      r.turboActive = snake.turboActive;

      // Record the head sample (skip if it barely moved, to bound the trail).
      const last = r.trail[0];
      if (!last || Math.hypot(snake.x - last.x, snake.y - last.y) > MIN_SAMPLE_DIST) {
        r.trail.unshift({ x: snake.x, y: snake.y });
        this.trimTrail(r);
      }

      r.prevSegments = r.currSegments.length ? r.currSegments : [];
      r.currSegments = buildSegments(r.trail, snake.x, snake.y, snake.length, this.spacing);
      if (r.prevSegments.length === 0) r.prevSegments = r.currSegments;
      r.prevHeading = r.currHeading;
      r.currHeading = snake.heading;

      // Lazily attach a halo for the local player (rendered under the head).
      if (r.isSelf && !r.halo) {
        r.halo = this.scene.add
          .image(0, 0, TEXTURE.snakeBodyBase)
          .setDepth(DEPTH.selfRing)
          .setDisplaySize(this.headSize * 1.7, this.headSize * 1.7)
          .setTint(PALETTE.white)
          .setAlpha(0.5);
        r.label.setColor(css(PALETTE.warn));
      }
    }

    // Drop snakes that left the view / arena.
    for (const [id, r] of this.renders) {
      if (!r.seen) {
        this.destroyRender(r);
        this.renders.delete(id);
      }
    }
  }

  private trimTrail(r: SnakeRender): void {
    const needed = (r.length + 3) * this.spacing;
    let acc = 0;
    let cut = r.trail.length;
    for (let i = 1; i < r.trail.length; i++) {
      acc += Math.hypot(r.trail[i].x - r.trail[i - 1].x, r.trail[i].y - r.trail[i - 1].y);
      if (acc >= needed) {
        cut = i + 1;
        break;
      }
    }
    if (cut < r.trail.length) r.trail.length = cut;
  }

  /** Per-frame interpolated draw. */
  render(alpha: number, view: Phaser.Geom.Rectangle): void {
    const margin = this.bodySize;
    for (const r of this.renders.values()) {
      const segs = r.currSegments;
      const psegs = r.prevSegments;
      if (segs.length === 0) continue;

      const head = interpPoint(psegs[0] ?? segs[0], segs[0], alpha);
      const heading = lerpAngle(r.prevHeading, r.currHeading, alpha);

      r.head.setPosition(head.x, head.y).setRotation(heading);
      r.face?.setPosition(head.x, head.y).setRotation(heading);
      r.label.setPosition(head.x, head.y - this.headSize * 0.8);
      if (r.halo) r.halo.setPosition(head.x, head.y);
      if (r.turboActive) {
        r.turboGlow.setVisible(true).setPosition(head.x, head.y);
        r.turboGlow.rotation -= 0.08;
        r.turboGlow.setScale(1 + Math.sin(this.scene.time.now / 75) * 0.08);
      } else if (r.turboGlow.visible) {
        r.turboGlow.setVisible(false);
      }

      if (r.shielded) {
        // Slowly spin the force-field ring so the armor reads as "active".
        r.shield.setVisible(true).setPosition(head.x, head.y);
        r.shield.rotation += 0.05;
      } else if (r.shield.visible) {
        r.shield.setVisible(false);
      }

      const bodyCount = segs.length - 1;
      this.ensureBodies(r, bodyCount);
      if (r.shielded) this.ensureBodyShields(r, bodyCount);
      for (let i = 1; i < segs.length; i++) {
        const prevSeg = psegs[Math.min(i, psegs.length - 1)] ?? segs[i];
        const p = interpPoint(prevSeg, segs[i], alpha);
        const sprite = r.bodies[i - 1];
        const shield = r.bodyShields[i - 1];
        if (
          p.x < view.x - margin ||
          p.x > view.right + margin ||
          p.y < view.y - margin ||
          p.y > view.bottom + margin
        ) {
          sprite.setVisible(false);
          shield?.setVisible(false);
          continue;
        }
        sprite.setVisible(true);
        sprite.setPosition(p.x, p.y);
        sprite.setDepth(DEPTH.snakeBody + (segs.length - i));
        if (r.shielded && shield) {
          shield.setVisible(true);
          shield.setPosition(p.x, p.y);
          shield.rotation -= 0.018;
        }
      }
      for (let j = bodyCount; j < r.bodies.length; j++) r.bodies[j].setVisible(false);
      for (let j = r.shielded ? bodyCount : 0; j < r.bodyShields.length; j++) {
        r.bodyShields[j].setVisible(false);
      }
    }
  }

  /** Brief celebratory scale pulse on a snake's head (correct-answer feedback). */
  pulse(id: string): void {
    const r = this.renders.get(id);
    if (!r) return;
    const base = this.headSize;
    this.scene.tweens.add({
      targets: r.face ? [r.head, r.face] : [r.head],
      displayWidth: base * 1.18,
      displayHeight: base * 1.18,
      duration: 110,
      yoyo: true,
      ease: "Sine.inOut",
      onComplete: () => {
        r.head.setDisplaySize(base, base);
        r.face?.setDisplaySize(base, base);
      },
    });
  }

  private ensureBodies(r: SnakeRender, count: number): void {
    while (r.bodies.length < count) {
      const sprite = this.scene.add
        .image(0, 0, r.bodyTexture)
        .setDepth(DEPTH.snakeBody)
        .setDisplaySize(this.bodySize * r.bodyScale, this.bodySize * r.bodyScale);
      if (r.tintWithPlayerColor) sprite.setTint(r.color);
      r.bodies.push(sprite);
    }
  }

  private ensureBodyShields(r: SnakeRender, count: number): void {
    while (r.bodyShields.length < count) {
      const sprite = this.scene.add
        .image(0, 0, TEXTURE.shield)
        .setDepth(DEPTH.shield)
        .setDisplaySize(this.bodySize * 1.55, this.bodySize * 1.55)
        .setAlpha(0.72)
        .setVisible(false);
      r.bodyShields.push(sprite);
    }
  }

  private destroyRender(r: SnakeRender): void {
    r.head.destroy();
    r.face?.destroy();
    r.halo?.destroy();
    r.turboGlow.destroy();
    r.shield.destroy();
    r.label.destroy();
    for (const b of r.bodies) b.destroy();
    for (const s of r.bodyShields) s.destroy();
  }

  destroy(): void {
    for (const r of this.renders.values()) this.destroyRender(r);
    this.renders.clear();
  }
}
