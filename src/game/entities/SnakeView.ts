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
import type { NetSnake } from "../../net/protocol";
import { css, DEPTH, PALETTE, SNAKE_PALETTE, TEXTURE } from "../constants";
import { getSnakeBodyVisual, getSnakeSkin, type SnakeSkinVisual } from "../skins";
import { addText } from "../ui/TextStyles";
import { lerp, lerpAngle } from "../util";
import {
  appendTrailSample,
  captureInterpolatedPoints,
  copyPoints,
  createClientRenderTrail,
  rebuildSegmentsFromTail,
  type ClientRenderTrail,
} from "./SnakeTrail";

interface SnakeRender {
  head: Phaser.GameObjects.Image;
  face: Phaser.GameObjects.Image | null;
  accessory: Phaser.GameObjects.Image | null;
  halo: Phaser.GameObjects.Image | null;
  turboGlow: Phaser.GameObjects.Image;
  shield: Phaser.GameObjects.Image;
  shielded: boolean;
  turboActive: boolean;
  label: Phaser.GameObjects.Text;
  bodies: Phaser.GameObjects.Image[];
  trail: ClientRenderTrail;
  prevSegments: Point[];
  currSegments: Point[];
  prevHeading: number;
  currHeading: number;
  length: number;
  color: number;
  skin: SnakeSkinVisual;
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
      .setDisplaySize(this.headSize * skin.headScale, this.headSize * skin.headScale);
    if (skin.tintWithPlayerColor) head.setTint(color);
    const face = skin.faceTexture
      ? this.scene.add
          .image(0, 0, skin.faceTexture)
          .setDepth(DEPTH.snakeEyes)
          .setDisplaySize(this.headSize * skin.headScale, this.headSize * skin.headScale)
      : null;
    const accessory = skin.accessoryTexture
      ? this.scene.add
          .image(0, 0, skin.accessoryTexture)
          .setDepth(DEPTH.snakeAccessory)
          .setDisplaySize(this.bodySize * skin.accessoryScale, this.bodySize * skin.accessoryScale)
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
      accessory,
      halo: null,
      turboGlow,
      shield,
      shielded: false,
      turboActive: false,
      label,
      bodies: [],
      trail: createClientRenderTrail(),
      prevSegments: [],
      currSegments: [],
      prevHeading: snake.heading,
      currHeading: snake.heading,
      length: snake.length,
      color,
      skin,
      tintWithPlayerColor: skin.tintWithPlayerColor,
      isSelf: false,
      seen: true,
    };
  }

  /** Apply a new snapshot's snake list: update trails + segment targets. */
  sync(snakes: NetSnake[], selfId: string, alpha = 1): void {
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

      const hadSegments = r.currSegments.length > 0;
      if (hadSegments) captureInterpolatedPoints(r.prevSegments, r.currSegments, alpha);
      appendTrailSample(r.trail, snake.x, snake.y, (r.length + 3) * this.spacing);
      rebuildSegmentsFromTail(
        r.currSegments,
        r.trail,
        snake.x,
        snake.y,
        snake.length,
        this.spacing,
      );
      if (!hadSegments) copyPoints(r.prevSegments, r.currSegments);
      r.prevHeading = hadSegments
        ? lerpAngle(r.prevHeading, r.currHeading, alpha)
        : snake.heading;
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

  /** Per-frame interpolated draw. */
  render(alpha: number, view: Phaser.Geom.Rectangle): void {
    const margin = this.bodySize;
    for (const r of this.renders.values()) {
      const segs = r.currSegments;
      const psegs = r.prevSegments;
      if (segs.length === 0) continue;

      const previousHead = psegs[0] ?? segs[0];
      const headX = lerp(previousHead.x, segs[0].x, alpha);
      const headY = lerp(previousHead.y, segs[0].y, alpha);
      const heading = lerpAngle(r.prevHeading, r.currHeading, alpha);

      r.head.setPosition(headX, headY).setRotation(heading);
      r.face?.setPosition(headX, headY).setRotation(heading);
      if (r.accessory) {
        const accessoryIndex = Math.min(r.skin.accessorySegmentIndex, segs.length - 1);
        const accessorySegment = segs[accessoryIndex];
        const previousAccessorySegment = psegs[accessoryIndex] ?? accessorySegment;
        const accessoryX = lerp(previousAccessorySegment.x, accessorySegment.x, alpha);
        const accessoryY = lerp(previousAccessorySegment.y, accessorySegment.y, alpha);
        const towardHeadIndex = Math.max(0, accessoryIndex - 1);
        const towardHeadSegment = segs[towardHeadIndex] ?? accessorySegment;
        const previousTowardHead = psegs[towardHeadIndex] ?? towardHeadSegment;
        const towardHeadX = lerp(previousTowardHead.x, towardHeadSegment.x, alpha);
        const towardHeadY = lerp(previousTowardHead.y, towardHeadSegment.y, alpha);
        r.accessory
          .setPosition(accessoryX, accessoryY)
          .setRotation(Math.atan2(towardHeadY - accessoryY, towardHeadX - accessoryX));
      }
      r.label.setPosition(headX, headY - this.headSize * 0.8);
      if (r.halo) r.halo.setPosition(headX, headY);
      if (r.turboActive) {
        r.turboGlow.setVisible(true).setPosition(headX, headY);
        r.turboGlow.rotation -= 0.08;
        r.turboGlow.setScale(1 + Math.sin(this.scene.time.now / 75) * 0.08);
      } else if (r.turboGlow.visible) {
        r.turboGlow.setVisible(false);
      }

      if (r.shielded) {
        // Slowly spin the force-field ring so the armor reads as "active".
        r.shield.setVisible(true).setPosition(headX, headY);
        r.shield.rotation += 0.05;
      } else if (r.shield.visible) {
        r.shield.setVisible(false);
      }

      const bodyCount = segs.length - 1;
      this.ensureBodies(r, bodyCount);
      for (let i = 1; i < segs.length; i++) {
        const prevSeg = psegs[Math.min(i, psegs.length - 1)] ?? segs[i];
        const x = lerp(prevSeg.x, segs[i].x, alpha);
        const y = lerp(prevSeg.y, segs[i].y, alpha);
        const sprite = r.bodies[i - 1];
        if (
          x < view.x - margin ||
          x > view.right + margin ||
          y < view.y - margin ||
          y > view.bottom + margin
        ) {
          sprite.setVisible(false);
          continue;
        }
        sprite.setVisible(true);
        sprite.setPosition(x, y);
        const bodyVisual = getSnakeBodyVisual(r.skin, i - 1, bodyCount);
        if (sprite.texture.key !== bodyVisual.texture) sprite.setTexture(bodyVisual.texture);
        sprite.setDisplaySize(this.bodySize * bodyVisual.scale, this.bodySize * bodyVisual.scale);
        if (r.skin.rotateBody) {
          const towardHeadSegment = segs[i - 1];
          const previousTowardHead = psegs[Math.min(i - 1, psegs.length - 1)] ?? towardHeadSegment;
          const towardHeadX = lerp(previousTowardHead.x, towardHeadSegment.x, alpha);
          const towardHeadY = lerp(previousTowardHead.y, towardHeadSegment.y, alpha);
          sprite.setRotation(Math.atan2(towardHeadY - y, towardHeadX - x));
        }
        sprite.setDepth(DEPTH.snakeBody + (segs.length - i));
      }
      for (let j = bodyCount; j < r.bodies.length; j++) r.bodies[j].setVisible(false);
    }
  }

  /** Brief celebratory scale pulse on a snake's head (correct-answer feedback). */
  pulse(id: string): void {
    const r = this.renders.get(id);
    if (!r) return;
    const base = this.headSize * r.skin.headScale;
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
        .image(0, 0, r.skin.bodyTexture)
        .setDepth(DEPTH.snakeBody)
        .setDisplaySize(this.bodySize * r.skin.bodyScale, this.bodySize * r.skin.bodyScale);
      if (r.tintWithPlayerColor) sprite.setTint(r.color);
      r.bodies.push(sprite);
    }
  }

  private destroyRender(r: SnakeRender): void {
    r.head.destroy();
    r.face?.destroy();
    r.accessory?.destroy();
    r.halo?.destroy();
    r.turboGlow.destroy();
    r.shield.destroy();
    r.label.destroy();
    for (const b of r.bodies) b.destroy();
  }

  destroy(): void {
    for (const r of this.renders.values()) this.destroyRender(r);
    this.renders.clear();
  }
}
