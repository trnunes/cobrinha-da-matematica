/**
 * GameScene — the playable round. Per §7 it is a *dumb renderer*: it talks only
 * to a Transport, sends input as commands, and draws interpolated snapshots. It
 * holds zero game rules. Feedback, HUD, pause and the orientation hint live here.
 */
import Phaser from "phaser";
import type { WorldState } from "../../core/WorldState";
import { accuracyOf, computeStars } from "../../core/rules/scoring";
import { LocalTransport } from "../../net/LocalTransport";
import type { Transport } from "../../net/Transport";
import {
  DEPTH,
  HUD_HEIGHT,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PALETTE,
  TEXTURE,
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
import { AnswerBubbleView } from "../entities/AnswerBubbleView";
import { FloatingTextPool } from "../entities/FloatingText";
import { ParticleBurst } from "../entities/ParticleBurst";
import { clamp } from "../util";
import { SCENE_KEYS, type GameOverData, type GameStartData, type LayoutInfo } from "../types";
import type { LevelId } from "../../core/WorldState";

type PauseReason = "user" | "blur" | "orientation";

export class GameScene extends Phaser.Scene {
  private level: LevelId = "comecando";

  private transport!: Transport;
  private responsive!: ResponsiveLayoutSystem;
  private inputSystem!: InputSystem;

  private snake!: SnakeView;
  private bubbles: AnswerBubbleView[] = [];
  private floating!: FloatingTextPool;
  private particles!: ParticleBurst;
  private touchRing!: Phaser.GameObjects.Image;

  private questionText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private timeText!: Phaser.GameObjects.Text;
  private streakText!: Phaser.GameObjects.Text;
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
    this.finished = false;
    this.lastMultiplier = 1;
    this.prev = null;
    this.curr = null;
    this.interpMs = 0;
    this.pauseReasons = { user: false, blur: false, orientation: false };

    this.add
      .image(CX, LOGICAL_HEIGHT / 2, TEXTURE.bg)
      .setDisplaySize(LOGICAL_WIDTH, LOGICAL_HEIGHT)
      .setDepth(DEPTH.bg);

    this.responsive = new ResponsiveLayoutSystem(this);
    const layout = this.responsive.get();
    this.isPhone = layout.device === "phone";
    const config = makeSimConfig(layout.bubbleRadius);
    this.stepMs = 1000 / config.simTickHz;

    // Views
    this.snake = new SnakeView(this, config.snakeRadius);
    this.bubbles = Array.from({ length: config.bubbleCount }, () => new AnswerBubbleView(this));
    this.floating = new FloatingTextPool(this);
    this.particles = new ParticleBurst(this, this.isPhone);
    this.touchRing = this.add
      .image(0, 0, TEXTURE.touchRing)
      .setDepth(DEPTH.touchRing)
      .setVisible(false);

    this.buildHud();
    this.buildPausePanel();

    // Input
    this.inputSystem = new InputSystem(this);

    // Orientation hint
    this.orientation = new OrientationOverlay(this, () => this.onPlayAnyway());
    this.responsive.onChange((l) => this.handleLayout(l));

    // Pause triggers
    this.input.keyboard?.on("keydown-P", () => this.toggleUserPause());
    this.input.keyboard?.on("keydown-ESC", () => this.toggleUserPause());
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("blur", this.onWindowBlur);

    // Transport (the only thing the scene drives)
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
      this.transport.update(delta); // may emit snapshots synchronously
      this.interpMs += delta;
    }

    const alpha = clamp(this.interpMs / this.stepMs, 0, 1);
    this.snake.render(this.prev, this.curr, alpha);
    for (let i = 0; i < this.bubbles.length; i++) this.bubbles[i].update(this.curr.bubbles[i]);
    this.updateHud();
    this.updateTouchRing(paused);
  }

  // ── snapshots + events ───────────────────────────────────────────────────────
  private handleSnapshot(snap: WorldState): void {
    this.prev = this.curr ?? snap;
    this.curr = snap;
    this.interpMs = 0;

    for (const event of snap.events) {
      switch (event.type) {
        case "correct": {
          const size = 30 + (event.multiplier - 1) * 6;
          this.floating.spawn(event.x, event.y - 14, `+${event.gained}`, PALETTE.primaryDark, size);
          this.floating.spawn(
            event.x,
            event.y - 52,
            event.streak % 2 === 0 ? "Boa!" : "Muito bem!",
            PALETTE.primary,
            26,
          );
          this.particles.burst(event.x, event.y, PALETTE.sparkle);
          this.pulseHead();
          if (event.multiplier > this.lastMultiplier) {
            const msg = event.streak >= 10 ? "Super sequência!" : `Sequência x${event.multiplier}!`;
            this.floating.spawn(CX, 150, msg, PALETTE.warn, 32);
          }
          this.lastMultiplier = event.multiplier;
          break;
        }
        case "wrong": {
          this.floating.spawn(event.x, event.y - 14, "Quase!", PALETTE.warn, 30);
          this.floating.spawn(event.x, event.y + 22, `A resposta era ${event.correctValue}`, PALETTE.textSoft, 22);
          this.lastMultiplier = 1;
          break;
        }
        case "ended":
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
    const { isNewRecord } = LocalProgress.saveResult(this.level, {
      score: snap.score,
      stars,
      bestStreak: snap.bestStreak,
      accuracy,
    });

    const data: GameOverData = {
      level: this.level,
      score: snap.score,
      correct: snap.correct,
      attempts: snap.attempts,
      bestStreak: snap.bestStreak,
      stars,
      accuracy,
      isNewRecord,
    };
    this.time.delayedCall(450, () => this.scene.start(SCENE_KEYS.GameOver, data));
  }

  // ── HUD ──────────────────────────────────────────────────────────────────────
  private buildHud(): void {
    this.add
      .rectangle(CX, HUD_HEIGHT / 2, LOGICAL_WIDTH, HUD_HEIGHT, PALETTE.white, 0.4)
      .setDepth(DEPTH.hud - 1);

    this.questionText = addText(this, CX, 42, "", 34, PALETTE.textDark).setDepth(DEPTH.hud);
    this.scoreText = addText(this, 24, 92, "Pontos: 0", 26, PALETTE.textDark)
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);
    this.timeText = addText(this, LOGICAL_WIDTH - 24, 92, "Tempo: 60", 26, PALETTE.textDark)
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);
    this.streakText = addText(this, CX, 92, "", 24, PALETTE.primaryDark).setDepth(DEPTH.hud);

    this.pauseButton = this.add
      .image(LOGICAL_WIDTH - 44, 44, TEXTURE.pause)
      .setDisplaySize(56, 56)
      .setDepth(DEPTH.pauseButton)
      .setInteractive({ useHandCursor: true });
    this.pauseButton.on("pointerup", () => this.toggleUserPause());
  }

  private updateHud(): void {
    if (!this.curr) return;
    this.questionText.setText(this.curr.challenge.text);
    this.scoreText.setText(`Pontos: ${this.curr.score}`);
    this.timeText.setText(`Tempo: ${Math.max(0, Math.ceil(this.curr.timeRemaining))}`);

    if (this.isPhone) {
      this.streakText.setText("");
    } else if (this.curr.multiplier > 1) {
      const m = this.curr.multiplier;
      this.streakText.setText(this.curr.streak >= 10 ? "Super sequência! x4" : `Sequência x${m}`);
    } else {
      this.streakText.setText("");
    }
  }

  private pulseHead(): void {
    this.snake.pulse(); // small celebratory "glow" pulse on the snake head
  }

  private updateTouchRing(paused: boolean): void {
    const ind = this.inputSystem.getIndicator();
    if (ind.active && !paused && !this.finished) {
      this.touchRing.setVisible(true);
      this.touchRing.setPosition(ind.x, ind.y);
      this.touchRing.setRotation(ind.angle);
    } else {
      this.touchRing.setVisible(false);
    }
  }

  // ── pause ────────────────────────────────────────────────────────────────────
  private buildPausePanel(): void {
    const backdrop = this.add
      .rectangle(CX, CY, LOGICAL_WIDTH, LOGICAL_HEIGHT, PALETTE.textDark, 0.45)
      .setInteractive();
    const title = addText(this, CX, CY - 96, "Pausado", 52, PALETTE.white);
    const resume = createButton(this, {
      x: CX,
      y: CY + 8,
      width: 300,
      height: 72,
      label: "Continuar",
      fontSize: 32,
      onClick: () => this.resumeFromPanel(),
    });
    const home = createButton(this, {
      x: CX,
      y: CY + 104,
      width: 300,
      height: 64,
      label: "Voltar ao início",
      fontSize: 28,
      fill: PALETTE.textSoft,
      onClick: () => this.scene.start(SCENE_KEYS.Start),
    });
    this.pausePanel = this.add
      .container(0, 0, [backdrop, title, resume.container, home.container])
      .setDepth(DEPTH.pausePanel)
      .setVisible(false);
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
    const paused = this.isPaused();
    this.transport.setPaused(paused || this.finished);
    // The orientation overlay covers the screen itself; only show the pause
    // panel for user/blur pauses.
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
    for (const b of this.bubbles) b.destroy();
    this.floating?.destroy();
    this.particles?.destroy();
    this.orientation?.destroy();
  }
}
