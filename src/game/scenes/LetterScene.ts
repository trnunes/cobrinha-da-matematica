/**
 * LetterScene — "Sons das Letras", a calm phonics mode for ~4-year-olds. A picture
 * (emoji) appears; the child drives the snake to the orb showing the letter the
 * word starts with. Vowels only for now. No enemies, no death, no timer, no score
 * pressure — a wrong pick just gently says "tenta de novo". Words and letters are
 * spoken in Portuguese (SpeechSynthesis), so a pre-reader can play alone.
 *
 * It does NOT use the arena sim/network: it's a single local snake (just a moving
 * head; SnakesView rebuilds the body from head samples) on the 960×640 design
 * canvas, steered by tapping/dragging where you want to go.
 */
import Phaser from "phaser";
import { DEPTH, LOGICAL_HEIGHT, LOGICAL_WIDTH, PALETTE, TEXTURE } from "../constants";
import type { NetSnake } from "../../net/protocol";
import { SnakesView } from "../entities/SnakeView";
import { ParticleBurst } from "../entities/ParticleBurst";
import { FloatingTextPool } from "../entities/FloatingText";
import { Sfx } from "../systems/Sfx";
import { Speech } from "../systems/Speech";
import { addText } from "../ui/TextStyles";
import { createButton } from "../ui/ButtonFactory";
import { CX, installDesignFit } from "../ui/Layout";
import { clamp } from "../util";
import { SCENE_KEYS } from "../types";
import { VOWELS, pickItem, type PhonicItem } from "../letters/phonics";

const SNAKE_RADIUS = 14;
const SEGMENT_SPACING = 14;
const START_LENGTH = 6;
const MAX_LENGTH = 16;
const SPEED = 150; // logical px/s — gentle
const TURN_RATE = 5; // rad/s
const MARGIN = SNAKE_RADIUS + 8;
const ORB_RADIUS = 48;
const ORB_Y = 556;
const PLAY_TOP = 300; // taps above this (picture/buttons) don't steer the snake

interface LetterOrb {
  letter: string;
  x: number;
  y: number;
  radius: number;
  image: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
}

export class LetterScene extends Phaser.Scene {
  private snakes!: SnakesView;
  private particles!: ParticleBurst;
  private floating!: FloatingTextPool;
  private sfx = new Sfx();
  private speech = new Speech();

  private headX = CX;
  private headY = 380;
  private heading = -Math.PI / 2;
  private targetX = CX;
  private targetY = 380;
  private hasTarget = false;
  private length = START_LENGTH;

  private orbs: LetterOrb[] = [];
  private emojiText!: Phaser.GameObjects.Text;
  private wordText!: Phaser.GameObjects.Text;

  private item: PhonicItem | null = null;
  private solving = false;
  private overLetter: string | null = null;
  private ready = false;

  constructor() {
    super(SCENE_KEYS.Letters);
  }

  create(): void {
    installDesignFit(this);
    this.add.image(CX, LOGICAL_HEIGHT / 2, TEXTURE.bg).setDisplaySize(LOGICAL_WIDTH, LOGICAL_HEIGHT);

    addText(this, CX, 36, "Sons das Letras", 30, PALETTE.snakeEdge, {
      stroke: "#ffffff",
      strokeThickness: 5,
    }).setDepth(DEPTH.hud);

    createButton(this, {
      x: 70,
      y: 40,
      width: 96,
      height: 56,
      label: "⬅",
      fontSize: 28,
      fill: PALETTE.textSoft,
      onClick: () => this.scene.start(SCENE_KEYS.Start),
    }).container.setDepth(DEPTH.hud);

    // Picture (emoji) + word, with a "listen again" button.
    this.emojiText = addText(this, CX, 150, "", 120, PALETTE.textDark).setDepth(DEPTH.hud);
    this.wordText = addText(this, CX, 236, "", 40, PALETTE.primaryDark).setDepth(DEPTH.hud);
    createButton(this, {
      x: CX,
      y: 286,
      width: 200,
      height: 52,
      label: "🔊 Ouvir",
      fontSize: 24,
      onClick: () => this.speakWord(),
    }).container.setDepth(DEPTH.hud);

    this.buildOrbs();

    this.snakes = new SnakesView(this, SNAKE_RADIUS, SEGMENT_SPACING);
    this.particles = new ParticleBurst(this, false);
    this.floating = new FloatingTextPool(this);

    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onPointer, this);
    this.input.on(Phaser.Input.Events.POINTER_MOVE, this.onPointer, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);

    this.ready = true;
    this.nextRound();
  }

  private buildOrbs(): void {
    const span = LOGICAL_WIDTH - 200;
    const start = (LOGICAL_WIDTH - span) / 2;
    VOWELS.forEach((letter, i) => {
      const x = start + (span / (VOWELS.length - 1)) * i;
      const image = this.add
        .image(x, ORB_Y, TEXTURE.bubble[i % TEXTURE.bubble.length])
        .setDisplaySize(ORB_RADIUS * 2, ORB_RADIUS * 2)
        .setDepth(DEPTH.answer);
      const label = addText(this, x, ORB_Y, letter, 56, PALETTE.number).setDepth(DEPTH.answer + 1);
      this.orbs.push({ letter, x, y: ORB_Y, radius: ORB_RADIUS, image, label });
    });
  }

  private onPointer(pointer: Phaser.Input.Pointer): void {
    if (!pointer.isDown) return;
    if (pointer.worldY < PLAY_TOP) return; // tapping the picture/buttons must not steer
    this.targetX = pointer.worldX;
    this.targetY = pointer.worldY;
    this.hasTarget = true;
  }

  override update(_time: number, deltaMs: number): void {
    if (!this.ready) return;
    const dt = Math.min(deltaMs, 50) / 1000;

    // Steer toward the last tapped point, then move the head.
    if (this.hasTarget) {
      const desired = Math.atan2(this.targetY - this.headY, this.targetX - this.headX);
      const diff = Phaser.Math.Angle.Wrap(desired - this.heading);
      const maxStep = TURN_RATE * dt;
      this.heading += clamp(diff, -maxStep, maxStep);
    }
    this.headX = clamp(this.headX + Math.cos(this.heading) * SPEED * dt, MARGIN, LOGICAL_WIDTH - MARGIN);
    this.headY = clamp(this.headY + Math.sin(this.heading) * SPEED * dt, MARGIN, LOGICAL_HEIGHT - MARGIN);

    const net: NetSnake = {
      id: "kid",
      name: "",
      isBot: false,
      colorIndex: 0,
      alive: true,
      x: this.headX,
      y: this.headY,
      heading: this.heading,
      length: this.length,
      radius: SNAKE_RADIUS,
      shielded: false,
    };
    this.snakes.sync([net], "kid");
    this.snakes.render(1, this.cameras.main.worldView);

    this.checkOrbs();
  }

  /** Fire once when the head first enters an orb (debounced via `overLetter`). */
  private checkOrbs(): void {
    let over: LetterOrb | null = null;
    for (const o of this.orbs) {
      if (Phaser.Math.Distance.Between(this.headX, this.headY, o.x, o.y) < SNAKE_RADIUS + o.radius * 0.85) {
        over = o;
        break;
      }
    }
    if (over && this.solving && over.letter !== this.overLetter) {
      if (this.item && over.letter === this.item.letter) this.onCorrect(over);
      else this.onWrong(over);
    }
    this.overLetter = over ? over.letter : null;
  }

  private onCorrect(orb: LetterOrb): void {
    if (!this.item) return;
    this.solving = false;
    this.length = Math.min(MAX_LENGTH, this.length + 1);

    this.particles.burst(orb.x, orb.y, PALETTE.sparkle);
    this.floating.spawn(orb.x, orb.y - 40, "Muito bem!", PALETTE.primary, 34);
    this.popOrb(orb);
    this.spawnStar(orb.x, orb.y);
    this.sfx.earn();
    this.speech.say(`Isso! ${orb.letter}, de ${this.item.word}!`);

    this.time.delayedCall(1600, () => this.nextRound());
  }

  private onWrong(orb: LetterOrb): void {
    this.floating.spawn(orb.x, orb.y - 40, "Tenta de novo", PALETTE.warn, 26);
    this.popOrb(orb);
    this.speech.say(`${orb.letter}... tenta de novo!`);
  }

  private nextRound(): void {
    this.item = pickItem(this.item);
    this.emojiText.setText(this.item.emoji);
    this.wordText.setText(this.item.word);

    // Pop the picture for attention.
    this.tweens.killTweensOf(this.emojiText);
    this.emojiText.setScale(0.6);
    this.tweens.add({ targets: this.emojiText, scale: 1, duration: 320, ease: "Back.out" });

    // Don't let an orb the head is already sitting on trigger instantly.
    this.overLetter = this.currentOverLetter();
    this.solving = true;
    this.time.delayedCall(450, () => this.speakWord());
  }

  private currentOverLetter(): string | null {
    for (const o of this.orbs) {
      if (Phaser.Math.Distance.Between(this.headX, this.headY, o.x, o.y) < SNAKE_RADIUS + o.radius * 0.85) {
        return o.letter;
      }
    }
    return null;
  }

  private speakWord(): void {
    if (this.item) this.speech.say(this.item.word);
  }

  private popOrb(orb: LetterOrb): void {
    this.tweens.killTweensOf([orb.image, orb.label]);
    orb.image.setScale(orb.image.scaleX);
    this.tweens.add({
      targets: [orb.image, orb.label],
      scaleX: orb.image.scaleX * 1.18,
      scaleY: orb.image.scaleY * 1.18,
      duration: 130,
      yoyo: true,
      ease: "Sine.inOut",
    });
  }

  private spawnStar(x: number, y: number): void {
    const star = this.add.image(x, y, TEXTURE.star).setDisplaySize(40, 40).setDepth(DEPTH.floatingText);
    this.tweens.add({
      targets: star,
      y: y - 70,
      scale: 1.6,
      alpha: 0,
      duration: 900,
      ease: "Cubic.out",
      onComplete: () => star.destroy(),
    });
  }

  private cleanup(): void {
    this.input.off(Phaser.Input.Events.POINTER_DOWN, this.onPointer, this);
    this.input.off(Phaser.Input.Events.POINTER_MOVE, this.onPointer, this);
    this.snakes?.destroy();
    this.particles?.destroy();
    this.floating?.destroy();
    this.sfx.close();
    this.speech.stop();
  }
}
