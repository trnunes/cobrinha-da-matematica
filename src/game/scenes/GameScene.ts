/**
 * GameScene — the playable run (slither redesign). Per §7 it's a dumb renderer:
 * it talks only to a Transport, sends input as commands, and draws interpolated
 * snapshots. Big world with a camera that follows the snake; food orbs and
 * answer orbs are read from the snapshot. Collisions (configurable) end the run.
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
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PALETTE,
  TEXTURE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  css,
  makeSimConfig,
} from "../constants";
import { CX, CY } from "../ui/Layout";
import { addText } from "../ui/TextStyles";
import { createButton } from "../ui/ButtonFactory";
import { OrientationOverlay } from "../ui/OrientationOverlay";
import { ResponsiveLayoutSystem } from "../systems/ResponsiveLayoutSystem";
import { InputSystem } from "../systems/InputSystem";
import { LocalProgress } from "../systems/LocalProgress";
import { SnakeView } from "../entities/SnakeView";
import { FoodLayer } from "../entities/FoodLayer";
import { AnswerBubbleView } from "../entities/AnswerBubbleView";
import { FloatingTextPool } from "../entities/FloatingText";
import { ParticleBurst } from "../entities/ParticleBurst";
import { clamp, interpPoint } from "../util";
import { SCENE_KEYS, type GameOverData, type GameStartData, type LayoutInfo } from "../types";
import type { LevelId } from "../../core/WorldState";

type PauseReason = "user" | "blur" | "orientation";

export class GameScene extends Phaser.Scene {
  private level: LevelId = "comecando";
  private collision: CollisionConfig = DEFAULT_COLLISION;

  private transport!: Transport;
  private responsive!: ResponsiveLayoutSystem;
  private inputSystem!: InputSystem;

  private snake!: SnakeView;
  private food!: FoodLayer;
  private answers: AnswerBubbleView[] = [];
  private floating!: FloatingTextPool;
  private particles!: ParticleBurst;
  private touchRing!: Phaser.GameObjects.Image;

  private lengthText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private streakText!: Phaser.GameObjects.Text;
  private questionText!: Phaser.GameObjects.Text;
  private timerTrack!: Phaser.GameObjects.Rectangle;
  private timerFill!: Phaser.GameObjects.Rectangle;
  private pauseButton!: Phaser.GameObjects.Image;
  private pausePanel!: Phaser.GameObjects.Container;

  private orientation!: OrientationOverlay;
  private overrideDismissed = false;

  private prev: WorldState | null = null;
  private curr: WorldState | null = null;
  private interpMs = 0;
  private stepMs = 1000 / 30;

  private finished = false;
  private lastMultiplier = 1;
  private isPhone = false;
  private startSegments = 8;

  private pauseReasons: Record<PauseReason, boolean> = {
    user: false,
    blur: false,
    orientation: false,
  };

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
    this.pauseReasons = { user: false, blur: false, orientation: false };

    this.responsive = new ResponsiveLayoutSystem(this);
    const layout = this.responsive.get();
    this.isPhone = layout.device === "phone";
    const config = makeSimConfig(this.collision, layout.bubbleRadius);
    this.stepMs = 1000 / config.simTickHz;
    this.startSegments = config.startSegments;

    this.buildWorldBackground();

    // Camera follows the snake over the big world.
    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    cam.setBackgroundColor(css(PALETTE.bgTop));
    cam.centerOn(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);

    // Views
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

    this.orientation = new OrientationOverlay(this, () => this.onPlayAnyway());
    this.responsive.onChange((l) => this.handleLayout(l));

    this.input.keyboard?.on("keydown-P", () => this.toggleUserPause());
    this.input.keyboard?.on("keydown-ESC", () => this.toggleUserPause());
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("blur", this.onWindowBlur);

    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) | 0;
    this.transport = new LocalTransport(config, this.level, seed);
    this.transport.onSnapshot((snap) => this.handleSnapshot(snap));
    this.transport.start();

    this.handleLayout(layout);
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

    // Camera follows the interpolated head + gentle zoom-out as you grow.
    const ph = this.prev.segments[0] ?? this.curr.segments[0];
    const head = interpPoint(ph ?? { x: this.curr.headX, y: this.curr.headY }, this.curr.segments[0] ?? { x: this.curr.headX, y: this.curr.headY }, alpha);
    const cam = this.cameras.main;
    cam.centerOn(head.x, head.y);
    const targetZoom = clamp(1 - (this.curr.segmentCount - this.startSegments) * 0.0016, 0.62, 1);
    cam.setZoom(Phaser.Math.Linear(cam.zoom, targetZoom, 0.05));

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

    // Dev-only debug hook for QA (stripped from production builds).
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

    // World border — colour signals whether walls are deadly.
    const deadly = this.collision.wallMode === "deadly";
    const border = this.add.graphics().setDepth(DEPTH.worldBorder);
    border.lineStyle(16, deadly ? PALETTE.danger : PALETTE.grid, deadly ? 0.9 : 0.7);
    border.strokeRoundedRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT, 40);
  }

  // ── HUD ──────────────────────────────────────────────────────────────────────
  private buildHud(): void {
    this.add
      .rectangle(CX, HUD_HEIGHT / 2, LOGICAL_WIDTH, HUD_HEIGHT, PALETTE.white, 0.4)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.lengthText = addText(this, 24, 40, "Comprimento: 8", 28, PALETTE.textDark)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.scoreText = addText(this, 24, 78, "Pontos: 0", 22, PALETTE.textSoft)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.streakText = addText(this, 24, 106, "", 20, PALETTE.primaryDark)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.questionText = addText(this, CX, 42, "", 32, PALETTE.textDark)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setVisible(false);
    this.timerTrack = this.add
      .rectangle(CX, 80, 260, 8, PALETTE.textSoft, 0.25)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setVisible(false);
    this.timerFill = this.add
      .rectangle(CX - 130, 80, 260, 8, PALETTE.warn, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setVisible(false);

    this.pauseButton = this.add
      .image(LOGICAL_WIDTH - 44, 44, TEXTURE.pause)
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
      if (w.multiplier > 1) {
        this.streakText.setText(w.streak >= 10 ? "Super sequência! x4" : `Sequência x${w.multiplier}`);
      } else {
        this.streakText.setText("");
      }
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

  // ── pause ────────────────────────────────────────────────────────────────────
  private buildPausePanel(): void {
    const backdrop = this.add
      .rectangle(CX, CY, LOGICAL_WIDTH, LOGICAL_HEIGHT, PALETTE.textDark, 0.45)
      .setScrollFactor(0)
      .setInteractive();
    const title = addText(this, CX, CY - 120, "Pausado", 52, PALETTE.white);
    const resume = createButton(this, {
      x: CX,
      y: CY - 24,
      width: 320,
      height: 70,
      label: "Continuar",
      fontSize: 32,
      onClick: () => this.resumeFromPanel(),
    });
    const end = createButton(this, {
      x: CX,
      y: CY + 60,
      width: 320,
      height: 64,
      label: "Terminar e ver resultado",
      fontSize: 24,
      fill: PALETTE.warn,
      onClick: () => this.endRun(),
    });
    const home = createButton(this, {
      x: CX,
      y: CY + 140,
      width: 320,
      height: 60,
      label: "Voltar ao início",
      fontSize: 26,
      fill: PALETTE.textSoft,
      onClick: () => this.scene.start(SCENE_KEYS.Start),
    });
    this.pausePanel = this.add
      .container(0, 0, [backdrop, title, resume.container, end.container, home.container])
      .setScrollFactor(0)
      .setDepth(DEPTH.pausePanel)
      .setVisible(false);
  }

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
    return this.pauseReasons.user || this.pauseReasons.blur || this.pauseReasons.orientation;
  }

  private applyPause(): void {
    this.transport.setPaused(this.isPaused() || this.finished);
    const showPanel = (this.pauseReasons.user || this.pauseReasons.blur) && !this.finished;
    this.pausePanel.setVisible(showPanel);
  }

  // ── orientation ──────────────────────────────────────────────────────────────
  private handleLayout(layout: LayoutInfo): void {
    this.isPhone = layout.device === "phone";
    if (layout.orientation === "landscape") this.overrideDismissed = false;

    const wantOverlay =
      layout.device === "phone" && layout.orientation === "portrait" && !this.overrideDismissed;
    if (wantOverlay) {
      this.orientation.show();
      this.setPauseReason("orientation", true);
    } else {
      this.orientation.hide();
      this.setPauseReason("orientation", false);
    }
  }

  private onPlayAnyway(): void {
    this.overrideDismissed = true;
    this.orientation.hide();
    this.setPauseReason("orientation", false);
  }

  // ── teardown ─────────────────────────────────────────────────────────────────
  private cleanup(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("blur", this.onWindowBlur);
    this.transport?.stop();
    this.snake?.destroy();
    this.food?.destroy();
    for (const a of this.answers) a.destroy();
    this.floating?.destroy();
    this.particles?.destroy();
    this.orientation?.destroy();
  }
}
