/**
 * GameScene — the playable run (slither). Per §7 it's a dumb renderer: talks only
 * to a Transport, sends input as commands, draws interpolated snapshots. The
 * camera follows the snake over a big world (no zoom, so screen-pinned HUD stays
 * clickable); the HUD reflows to the actual screen size (RESIZE, any orientation).
 */
import Phaser from "phaser";
import type { CollisionConfig, WorldState } from "../../core/WorldState";
import { accuracyOf, computeStars } from "../../core/rules/scoring";
import { LocalTransport } from "../../net/LocalTransport";
import type { Transport } from "../../net/Transport";
import {
  DEFAULT_COLLISION,
  DEPTH,
  HUD_HEIGHT,
  PALETTE,
  TEXTURE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  css,
  makeSimConfig,
} from "../constants";
import { addText } from "../ui/TextStyles";
import { createButton, type Button } from "../ui/ButtonFactory";
import { detectLayout } from "../systems/ResponsiveLayoutSystem";
import { InputSystem } from "../systems/InputSystem";
import { LocalProgress } from "../systems/LocalProgress";
import { SnakeView } from "../entities/SnakeView";
import { FoodLayer } from "../entities/FoodLayer";
import { AnswerBubbleView } from "../entities/AnswerBubbleView";
import { FloatingTextPool } from "../entities/FloatingText";
import { ParticleBurst } from "../entities/ParticleBurst";
import { clamp, interpPoint } from "../util";
import { SCENE_KEYS, type GameOverData, type GameStartData } from "../types";
import type { LevelId } from "../../core/WorldState";

type PauseReason = "user" | "blur";

export class GameScene extends Phaser.Scene {
  private level: LevelId = "comecando";
  private collision: CollisionConfig = DEFAULT_COLLISION;

  private transport!: Transport;
  private inputSystem!: InputSystem;

  private snake!: SnakeView;
  private food!: FoodLayer;
  private answers: AnswerBubbleView[] = [];
  private floating!: FloatingTextPool;
  private particles!: ParticleBurst;
  private touchRing!: Phaser.GameObjects.Image;

  private hudBand!: Phaser.GameObjects.Rectangle;
  private lengthText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private streakText!: Phaser.GameObjects.Text;
  private questionText!: Phaser.GameObjects.Text;
  private timerTrack!: Phaser.GameObjects.Rectangle;
  private timerFill!: Phaser.GameObjects.Rectangle;
  private pauseButton!: Phaser.GameObjects.Image;

  private panelBackdrop!: Phaser.GameObjects.Rectangle;
  private panelTitle!: Phaser.GameObjects.Text;
  private btnResume!: Button;
  private btnEnd!: Button;
  private btnHome!: Button;

  private prev: WorldState | null = null;
  private curr: WorldState | null = null;
  private interpMs = 0;
  private stepMs = 1000 / 30;

  private finished = false;
  private lastMultiplier = 1;
  private isPhone = false;

  private pauseReasons: Record<PauseReason, boolean> = { user: false, blur: false };

  private onVisibility = (): void => {
    if (document.hidden) this.setPauseReason("blur", true);
  };
  private onWindowBlur = (): void => this.setPauseReason("blur", true);

  constructor() {
    super(SCENE_KEYS.Game);
  }

  create(data: GameStartData): void {
    this.level = data?.level ?? "comecando";
    this.collision = data?.collision ?? DEFAULT_COLLISION;
    this.finished = false;
    this.lastMultiplier = 1;
    this.prev = null;
    this.curr = null;
    this.interpMs = 0;
    this.pauseReasons = { user: false, blur: false };

    const layout = detectLayout();
    this.isPhone = layout.device === "phone";
    const config = makeSimConfig(this.collision, layout.bubbleRadius);
    this.stepMs = 1000 / config.simTickHz;

    this.buildWorldBackground();

    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    cam.setBackgroundColor(css(PALETTE.bgTop));
    cam.centerOn(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);

    this.snake = new SnakeView(this, config.snakeRadius);
    this.food = new FoodLayer(this, config.foodRadius * 2.4);
    this.answers = Array.from({ length: config.answerCount }, () => new AnswerBubbleView(this));
    this.floating = new FloatingTextPool(this);
    this.particles = new ParticleBurst(this, this.isPhone);
    this.touchRing = this.add
      .image(0, 0, TEXTURE.touchRing)
      .setDepth(DEPTH.touchRing)
      .setScrollFactor(0)
      .setVisible(false);

    this.buildHud();
    this.buildPausePanel();
    this.inputSystem = new InputSystem(this);

    this.input.keyboard?.on("keydown-P", () => this.toggleUserPause());
    this.input.keyboard?.on("keydown-ESC", () => this.toggleUserPause());
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("blur", this.onWindowBlur);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.relayout, this);

    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) | 0;
    this.transport = new LocalTransport(config, this.level, seed);
    this.transport.onSnapshot((snap) => this.handleSnapshot(snap));
    this.transport.start();

    this.relayout();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
  }

  // ── per-frame ──────────────────────────────────────────────────────────────
  override update(_time: number, delta: number): void {
    if (!this.curr || !this.prev) return;

    const paused = this.isPaused();
    if (!paused && !this.finished) {
      const steer = this.inputSystem.update(this.curr.headX, this.curr.headY);
      if (steer) this.transport.sendCommand(steer);
      this.transport.update(delta);
      this.interpMs += delta;
    }

    const alpha = clamp(this.interpMs / this.stepMs, 0, 1);

    const fallback = { x: this.curr.headX, y: this.curr.headY };
    const ph = this.prev.segments[0] ?? this.curr.segments[0] ?? fallback;
    const head = interpPoint(ph, this.curr.segments[0] ?? fallback, alpha);
    const cam = this.cameras.main;
    cam.centerOn(head.x, head.y);

    const view = cam.worldView;
    this.food.render(this.curr.orbs, view);
    this.snake.render(this.prev, this.curr, alpha, view);
    for (let i = 0; i < this.answers.length; i++) this.answers[i].update(this.curr.answers[i]);

    this.updateHud();
    this.updateTouchRing(paused);
  }

  // ── snapshots + events ───────────────────────────────────────────────────────
  private handleSnapshot(snap: WorldState): void {
    this.prev = this.curr ?? snap;
    this.curr = snap;
    this.interpMs = 0;

    if (import.meta.env.DEV) {
      (window as unknown as { __world?: WorldState }).__world = snap;
    }

    for (const event of snap.events) {
      switch (event.type) {
        case "correct": {
          const size = 32 + (event.multiplier - 1) * 6;
          this.floating.spawn(event.x, event.y - 14, `+${event.gained}`, PALETTE.primaryDark, size);
          this.floating.spawn(
            event.x,
            event.y - 54,
            event.streak % 2 === 0 ? "Boa!" : "Muito bem!",
            PALETTE.primary,
            26,
          );
          this.particles.burst(event.x, event.y, PALETTE.sparkle);
          this.snake.pulse();
          if (event.multiplier > this.lastMultiplier) {
            const msg = event.streak >= 10 ? "Super sequência!" : `Sequência x${event.multiplier}!`;
            this.floating.spawn(event.x, event.y - 92, msg, PALETTE.warn, 28);
          }
          this.lastMultiplier = event.multiplier;
          break;
        }
        case "wrong": {
          this.floating.spawn(event.x, event.y - 14, "Quase!", PALETTE.warn, 30);
          this.floating.spawn(
            event.x,
            event.y + 24,
            `A resposta era ${event.correctValue}`,
            PALETTE.textSoft,
            22,
          );
          this.lastMultiplier = 1;
          break;
        }
        case "challengeStart":
          this.flashQuestion();
          break;
        case "dead":
          this.finish(snap);
          break;
        default:
          break;
      }
    }
  }

  private finish(snap: WorldState): void {
    if (this.finished) return;
    this.finished = true;
    this.transport.setPaused(true);

    const stars = computeStars(snap.correct, snap.attempts);
    const accuracy = accuracyOf(snap.correct, snap.attempts);
    const length = snap.segmentCount;
    const { isNewRecord } = LocalProgress.saveResult(this.level, {
      length,
      score: snap.score,
      stars,
      bestStreak: snap.bestStreak,
      accuracy,
    });

    const data: GameOverData = {
      level: this.level,
      collision: this.collision,
      score: snap.score,
      length,
      correct: snap.correct,
      attempts: snap.attempts,
      bestStreak: snap.bestStreak,
      stars,
      accuracy,
      isNewRecord,
      reason: snap.deathReason,
    };
    this.time.delayedCall(550, () => this.scene.start(SCENE_KEYS.GameOver, data));
  }

  // ── background ───────────────────────────────────────────────────────────────
  private buildWorldBackground(): void {
    this.add
      .tileSprite(0, 0, WORLD_WIDTH, WORLD_HEIGHT, TEXTURE.gridTile)
      .setOrigin(0, 0)
      .setDepth(DEPTH.bg);

    const deadly = this.collision.wallMode === "deadly";
    const border = this.add.graphics().setDepth(DEPTH.worldBorder);
    border.lineStyle(16, deadly ? PALETTE.danger : PALETTE.grid, deadly ? 0.9 : 0.7);
    border.strokeRoundedRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT, 40);
  }

  // ── HUD ──────────────────────────────────────────────────────────────────────
  private buildHud(): void {
    this.hudBand = this.add
      .rectangle(0, 0, 10, HUD_HEIGHT, PALETTE.white, 0.4)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.lengthText = addText(this, 18, 36, "Comprimento: 8", 28, PALETTE.textDark)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.scoreText = addText(this, 18, 70, "Pontos: 0", 22, PALETTE.textSoft)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.streakText = addText(this, 18, 98, "", 20, PALETTE.primaryDark)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.questionText = addText(this, 0, 40, "", 32, PALETTE.textDark)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setVisible(false);
    this.timerTrack = this.add
      .rectangle(0, 78, 260, 8, PALETTE.textSoft, 0.25)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setVisible(false);
    this.timerFill = this.add
      .rectangle(0, 78, 260, 8, PALETTE.warn, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setVisible(false);

    this.pauseButton = this.add
      .image(0, 44, TEXTURE.pause)
      .setDisplaySize(56, 56)
      .setScrollFactor(0)
      .setDepth(DEPTH.pauseButton)
      .setInteractive({ useHandCursor: true });
    this.pauseButton.on("pointerup", () => this.toggleUserPause());
  }

  private updateHud(): void {
    if (!this.curr) return;
    const w = this.curr;
    this.lengthText.setText(`Comprimento: ${w.segmentCount}`);

    if (this.isPhone) {
      this.scoreText.setVisible(false);
      this.streakText.setText("");
    } else {
      this.scoreText.setVisible(true);
      this.scoreText.setText(`Pontos: ${w.score}`);
      this.streakText.setText(
        w.multiplier > 1
          ? w.streak >= 10
            ? "Super sequência! x4"
            : `Sequência x${w.multiplier}`
          : "",
      );
    }

    const active = w.challengePhase === "active" && w.challenge !== null;
    this.questionText.setVisible(active);
    this.timerTrack.setVisible(active);
    this.timerFill.setVisible(active);
    if (active && w.challenge) {
      this.questionText.setText(w.challenge.text);
      const ratio = clamp(w.challengeTimer / w.config.challengeTimeoutSeconds, 0, 1);
      this.timerFill.width = 260 * ratio;
    }
  }

  private flashQuestion(): void {
    this.questionText.setVisible(true);
    this.tweens.killTweensOf(this.questionText);
    this.questionText.setScale(0.7);
    this.tweens.add({ targets: this.questionText, scale: 1, duration: 260, ease: "Back.out" });
  }

  private updateTouchRing(paused: boolean): void {
    const ind = this.inputSystem.getIndicator();
    if (ind.active && !paused && !this.finished) {
      this.touchRing.setVisible(true);
      this.touchRing.setPosition(ind.screenX, ind.screenY);
      this.touchRing.setRotation(ind.angle);
    } else {
      this.touchRing.setVisible(false);
    }
  }

  // ── pause panel (individual objects, not nested, so input is reliable) ────────
  private buildPausePanel(): void {
    this.panelBackdrop = this.add
      .rectangle(0, 0, 10, 10, PALETTE.textDark, 0.45)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.pausePanel)
      .setVisible(false)
      .setInteractive();
    this.panelTitle = addText(this, 0, 0, "Pausado", 52, PALETTE.white)
      .setScrollFactor(0)
      .setDepth(DEPTH.pausePanel + 1)
      .setVisible(false);

    this.btnResume = createButton(this, {
      x: 0, y: 0, width: 320, height: 70, label: "Continuar", fontSize: 32,
      onClick: () => this.resumeFromPanel(),
    });
    this.btnEnd = createButton(this, {
      x: 0, y: 0, width: 320, height: 64, label: "Terminar e ver resultado", fontSize: 24,
      fill: PALETTE.warn, onClick: () => this.endRun(),
    });
    this.btnHome = createButton(this, {
      x: 0, y: 0, width: 320, height: 60, label: "Voltar ao início", fontSize: 26,
      fill: PALETTE.textSoft, onClick: () => this.scene.start(SCENE_KEYS.Start),
    });
    for (const b of [this.btnResume, this.btnEnd, this.btnHome]) {
      b.container.setScrollFactor(0).setDepth(DEPTH.pausePanel + 1).setVisible(false);
    }
  }

  private relayout(): void {
    const w = this.scale.width;
    const h = this.scale.height;

    this.hudBand.setSize(w, HUD_HEIGHT);
    this.questionText.setPosition(w / 2, 40);
    this.timerTrack.setPosition(w / 2, 78);
    this.timerFill.setPosition(w / 2 - 130, 78);
    this.pauseButton.setPosition(w - 44, 44);

    this.panelBackdrop.setSize(w, h);
    this.panelTitle.setPosition(w / 2, h / 2 - 120);
    this.btnResume.container.setPosition(w / 2, h / 2 - 24);
    this.btnEnd.container.setPosition(w / 2, h / 2 + 60);
    this.btnHome.container.setPosition(w / 2, h / 2 + 140);
  }

  private setPausePanelVisible(visible: boolean): void {
    this.panelBackdrop.setVisible(visible);
    this.panelTitle.setVisible(visible);
    this.btnResume.container.setVisible(visible);
    this.btnEnd.container.setVisible(visible);
    this.btnHome.container.setVisible(visible);
  }

  // ── pause logic ──────────────────────────────────────────────────────────────
  private endRun(): void {
    if (this.finished) return;
    this.transport.quit(); // emits a final dead snapshot → finish()
  }

  private toggleUserPause(): void {
    if (this.finished) return;
    this.setPauseReason("user", !this.pauseReasons.user);
  }

  private resumeFromPanel(): void {
    this.pauseReasons.user = false;
    this.pauseReasons.blur = false;
    this.applyPause();
  }

  private setPauseReason(reason: PauseReason, value: boolean): void {
    if (this.pauseReasons[reason] === value) return;
    this.pauseReasons[reason] = value;
    this.applyPause();
  }

  private isPaused(): boolean {
    return this.pauseReasons.user || this.pauseReasons.blur;
  }

  private applyPause(): void {
    this.transport.setPaused(this.isPaused() || this.finished);
    this.setPausePanelVisible(this.isPaused() && !this.finished);
  }

  // ── teardown ─────────────────────────────────────────────────────────────────
  private cleanup(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("blur", this.onWindowBlur);
    this.scale.off(Phaser.Scale.Events.RESIZE, this.relayout, this);
    this.transport?.stop();
    this.snake?.destroy();
    this.food?.destroy();
    for (const a of this.answers) a.destroy();
    this.floating?.destroy();
    this.particles?.destroy();
  }
}
