/**
 * GameScene — the playable arena (multiplayer slither). Per §7 it's a dumb
 * renderer: it talks only to a Transport, sends steer input, and draws
 * interpolated ClientSnapshots. Offline it uses LocalTransport (arena + bots run
 * in-process); online it uses SocketTransport (the PartyKit server is
 * authoritative). The camera follows the local snake over a big world; the HUD +
 * leaderboard are screen-pinned and reflow on RESIZE (any orientation).
 */
import Phaser from "phaser";
import type {
  AnswerOrb,
  ChallengeKind,
  CollisionConfig,
  DeathDebug,
  DeathReason,
  LevelId,
  SimConfig,
  SnakeSkinId,
} from "../../core/WorldState";
import { accuracyOf, computeStars } from "../../core/rules/scoring";
import { LocalTransport } from "../../net/LocalTransport";
import { SocketTransport } from "../../net/SocketTransport";
import type { SessionInfo, Transport } from "../../net/Transport";
import type { ClientSnapshot } from "../../net/protocol";
import {
  DEFAULT_COLLISION,
  DEPTH,
  HUD_HEIGHT,
  PALETTE,
  SNAKE_PALETTE,
  TEXTURE,
  css,
  makeSimConfig,
} from "../constants";
import { addText } from "../ui/TextStyles";
import { createButton, type Button } from "../ui/ButtonFactory";
import { detectLayout } from "../systems/ResponsiveLayoutSystem";
import { gameplayCameraZoom } from "../systems/GameplayCamera";
import { InputSystem } from "../systems/InputSystem";
import { BackgroundMusic } from "../systems/BackgroundMusic";
import { Sfx } from "../systems/Sfx";
import { Speech } from "../systems/Speech";
import { LocalProgress } from "../systems/LocalProgress";
import { SnakesView } from "../entities/SnakeView";
import { FoodLayer } from "../entities/FoodLayer";
import { ProjectileLayer } from "../entities/ProjectileLayer";
import { AnswerBubbleView } from "../entities/AnswerBubbleView";
import { FloatingTextPool } from "../entities/FloatingText";
import { ParticleBurst } from "../entities/ParticleBurst";
import { clamp } from "../util";
import { SCENE_KEYS, type GameOverData, type GameStartData } from "../types";

type PauseReason = "user" | "blur";
type DebugWindow = Window & {
  __snap?: ClientSnapshot;
  __lastDeathDebug?: DeathDebugLogEntry;
  __deathDebugLog?: DeathDebugLogEntry[];
};

type DeathDebugLogEntry = {
  key: string;
  source: string;
  receivedAt: string;
  id: string;
  name: string;
  isSelf: boolean;
  reason: DeathReason;
  summary: string;
  debug: DeathDebug;
};

const DEATH_DEBUG_STORAGE_KEY = "snaked:death-debug-log";
const DEATH_DEBUG_MAX_ENTRIES = 50;

export class GameScene extends Phaser.Scene {
  private level: LevelId = "comecando";
  private collision: CollisionConfig = DEFAULT_COLLISION;
  private online = false;
  private playerName = "Você";
  private challengeKind: ChallengeKind = "math";
  private skinId: SnakeSkinId = "classic";

  private transport!: Transport;
  private inputSystem!: InputSystem;
  private sfx = new Sfx();
  private music = new BackgroundMusic();
  private speech = new Speech();
  private selfId = "";

  private snakes!: SnakesView;
  private food!: FoodLayer;
  private deathFood!: FoodLayer;
  private projectiles!: ProjectileLayer;
  private answers: AnswerBubbleView[] = [];
  private floating!: FloatingTextPool;
  private particles!: ParticleBurst;
  private touchRing!: Phaser.GameObjects.Image;
  private worldGrid!: Phaser.GameObjects.TileSprite;
  private statusText!: Phaser.GameObjects.Text;
  private hudRoot!: Phaser.GameObjects.Container;
  private ready = false;

  private hudBand!: Phaser.GameObjects.Rectangle;
  private lengthText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private streakText!: Phaser.GameObjects.Text;
  private leaderboardText!: Phaser.GameObjects.Text;
  private questionText!: Phaser.GameObjects.Text;
  private challengeEmoji!: Phaser.GameObjects.Text;
  private timerTrack!: Phaser.GameObjects.Rectangle;
  private timerFill!: Phaser.GameObjects.Rectangle;
  private pauseButton!: Phaser.GameObjects.Image;
  private fireButton!: Phaser.GameObjects.Image;
  private rayButton!: Phaser.GameObjects.Image;
  private mushroomButton!: Phaser.GameObjects.Image;
  private ammoText!: Phaser.GameObjects.Text;
  private rayText!: Phaser.GameObjects.Text;
  private mushroomText!: Phaser.GameObjects.Text;
  private lastShots = 0;
  private lastRays = 0;
  private lastMushrooms = 0;

  // The letter+word the player's own challenge is currently asking, captured when
  // it first flashes so the success narration matches the pictured word even if
  // the challenge has since rotated (snapshots can batch/arrive late).
  private spokenLetter: string | null = null;
  private spokenWord: string | null = null;
  private spokenEnglishAnswer: string | null = null;

  private panelBackdrop!: Phaser.GameObjects.Rectangle;
  private panelTitle!: Phaser.GameObjects.Text;
  private btnResume!: Button;
  private btnMusic!: Button;
  private btnEnd!: Button;
  private btnHome!: Button;

  private curr: ClientSnapshot | null = null;
  private interpMs = 0;
  private stepMs = 1000 / 20;
  private selfHeadX = 0;
  private selfHeadY = 0;
  private selfFromX = 0;
  private selfFromY = 0;
  private selfToX = 0;
  private selfToY = 0;
  private snapshotDirty = false;

  private finished = false;
  private lastMultiplier = 1;
  private isPhone = false;
  private deathDebugEnabled = false;
  private deathDebugSeen = new Set<string>();
  private deathDebugEntries: DeathDebugLogEntry[] = [];
  private snakeNames = new Map<string, string>();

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
    this.challengeKind = data?.challengeKind ?? "math";
    this.skinId = data?.skinId ?? "classic";
    // Letters can now join the shared online arena too — each player gets their
    // own age-appropriate challenge.
    this.online = data?.online ?? false;
    this.playerName = data?.name ?? "Você";
    this.finished = false;
    this.ready = false;
    this.lastMultiplier = 1;
    this.lastShots = 0;
    this.lastRays = 0;
    this.lastMushrooms = 0;
    this.curr = null;
    this.interpMs = 0;
    this.snapshotDirty = false;
    this.deathDebugEnabled = this.shouldEnableDeathDebug();
    this.deathDebugSeen.clear();
    this.deathDebugEntries = [];
    this.snakeNames.clear();
    this.pauseReasons = { user: false, blur: false };
    if (this.challengeKind === "letters") this.speech.unlock("pt-BR");
    if (this.challengeKind === "english") this.speech.unlock("en-US");

    const layout = detectLayout();
    this.isPhone = layout.device === "phone";

    this.cameras.main
      .setBackgroundColor(css(PALETTE.bgTop))
      .setZoom(gameplayCameraZoom(layout.device));

    // Counter-scale fixed UI so the phone camera can show more of the world
    // without shrinking or moving the HUD and its touch targets.
    this.hudRoot = this.add
      .container(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.statusText = addText(
      this,
      this.scale.width / 2,
      this.scale.height / 2,
      this.online ? "Conectando à arena…" : "Carregando…",
      28,
      PALETTE.textDark,
    )
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay);
    this.hudRoot.add(this.statusText);

    this.buildHud();
    this.buildFireControl();
    this.buildPausePanel();
    this.inputSystem = new InputSystem(this);
    this.music.start();

    this.input.keyboard?.on("keydown-P", () => this.toggleUserPause());
    this.input.keyboard?.on("keydown-ESC", () => this.toggleUserPause());
    this.input.keyboard?.on("keydown-SPACE", () => this.tryFire());
    this.input.keyboard?.on("keydown-R", () => this.tryRay());
    this.input.keyboard?.on("keydown-M", () => this.tryMushroom());
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("blur", this.onWindowBlur);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.relayout, this);

    this.transport = this.createTransport(layout.bubbleRadius);
    this.transport.onReady((info) => this.initWorld(info));
    this.transport.onSnapshot((snap) => this.handleSnapshot(snap));
    this.transport.start(this.playerName);

    this.relayout();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
  }

  private createTransport(bubbleRadius: number): Transport {
    if (this.online) {
      // Default to the SAME origin as the page: in dev, Vite proxies /parties to
      // the arena server on :1999, so only port 5173 must be open on the LAN.
      // Override with VITE_PARTYKIT_HOST for a deployed server.
      const host = import.meta.env.VITE_PARTYKIT_HOST || location.host;
      return new SocketTransport(host, this.level, this.challengeKind, this.skinId);
    }
    const config = makeSimConfig(this.collision, bubbleRadius, this.challengeKind);
    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) | 0;
    return new LocalTransport(config, this.level, seed, this.skinId);
  }

  /** Build the world + entity layers once the session config is known. */
  private initWorld(info: SessionInfo): void {
    this.level = info.level;
    this.selfId = info.selfId;
    this.stepMs = 1000 / (info.snapshotHz ?? info.config.simTickHz);
    this.selfHeadX = info.config.worldWidth / 2;
    this.selfHeadY = info.config.worldHeight / 2;
    this.selfFromX = this.selfHeadX;
    this.selfFromY = this.selfHeadY;
    this.selfToX = this.selfHeadX;
    this.selfToY = this.selfHeadY;

    this.buildWorldBackground(info.config);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, info.config.worldWidth, info.config.worldHeight);
    cam.centerOn(this.selfHeadX, this.selfHeadY);

    this.snakes = new SnakesView(this, info.config.snakeRadius, info.config.segmentSpacing);
    this.food = new FoodLayer(this, { palette: PALETTE.food, sizeScale: 2.4, depth: DEPTH.food });
    this.deathFood = new FoodLayer(this, {
      palette: SNAKE_PALETTE,
      sizeScale: 2.6,
      depth: DEPTH.deathFood,
    });
    this.projectiles = new ProjectileLayer(this);
    this.answers = Array.from(
      { length: Math.max(info.config.answerCount, info.config.englishMaxAnswerCount) },
      () => new AnswerBubbleView(this, (bubble) => this.chooseAnswer(bubble)),
    );
    this.floating = new FloatingTextPool(this);
    this.particles = new ParticleBurst(this, this.isPhone);
    this.touchRing = this.add
      .image(0, 0, TEXTURE.touchRing)
      .setDepth(DEPTH.touchRing)
      .setScrollFactor(0)
      .setVisible(false);
    this.hudRoot.add(this.touchRing);

    this.statusText.setVisible(false);
    this.ready = true;
  }

  // ── per-frame ──────────────────────────────────────────────────────────────
  override update(_time: number, delta: number): void {
    if (!this.ready || !this.curr) return;

    const paused = this.isPaused();
    if (!paused && !this.finished) {
      const steer = this.inputSystem.update(this.selfHeadX, this.selfHeadY);
      if (steer) this.transport.sendSteer(steer.angle);
      this.transport.update(delta);
      this.interpMs += delta;
    }

    const alpha = clamp(this.interpMs / this.stepMs, 0, 1);
    this.updateSelfHead(alpha);

    const cam = this.cameras.main;
    cam.centerOn(this.selfHeadX, this.selfHeadY);
    const view = cam.worldView;
    this.updateWorldGrid(view);

    this.snakes.render(alpha, view);
    this.projectiles.render(alpha, view);
    if (this.snapshotDirty) {
      this.food.render(this.curr.food, view);
      this.deathFood.render(this.curr.deathFood, view);
      for (let i = 0; i < this.answers.length; i++) this.answers[i].update(this.curr.answers[i]);
      this.updateHud();
      this.snapshotDirty = false;
    }
    this.updateTouchRing(paused);
  }

  /** Interpolate the local head between the last two snapshots (camera + input). */
  private updateSelfHead(alpha: number): void {
    this.selfHeadX = this.selfFromX + (this.selfToX - this.selfFromX) * alpha;
    this.selfHeadY = this.selfFromY + (this.selfToY - this.selfFromY) * alpha;
  }

  // ── snapshots + events ───────────────────────────────────────────────────────
  private handleSnapshot(snap: ClientSnapshot): void {
    const alpha = clamp(this.interpMs / this.stepMs, 0, 1);
    const firstSnapshot = this.curr === null;
    const nextSelf = snap.snakes.find((snake) => snake.id === snap.selfId);
    if (nextSelf) {
      this.selfFromX = firstSnapshot ? nextSelf.x : this.selfHeadX;
      this.selfFromY = firstSnapshot ? nextSelf.y : this.selfHeadY;
      this.selfToX = nextSelf.x;
      this.selfToY = nextSelf.y;
      if (firstSnapshot) {
        this.selfHeadX = nextSelf.x;
        this.selfHeadY = nextSelf.y;
      }
    }
    this.curr = snap;
    this.interpMs = 0;
    this.snapshotDirty = true;
    this.indexSnakeNames(snap);

    if (this.ready) {
      this.snakes.sync(snap.snakes, snap.selfId, alpha);
      this.projectiles.sync(snap.projectiles, alpha);
    }

    if (import.meta.env.DEV) {
      (window as unknown as DebugWindow).__snap = snap;
    }

    for (const event of snap.events) {
      switch (event.type) {
        case "correct": {
          if (event.id !== this.selfId) break;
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
          this.snakes.pulse(event.id);
          if (event.multiplier > this.lastMultiplier) {
            const msg = event.streak >= 10 ? "Super sequência!" : `Sequência x${event.multiplier}!`;
            this.floating.spawn(event.x, event.y - 92, msg, PALETTE.warn, 28);
          }
          this.lastMultiplier = event.multiplier;
          if (this.challengeKind === "letters" && this.spokenLetter && this.spokenWord) {
            this.speech.say(`Isso! ${this.spokenLetterName(this.spokenLetter)}, de ${this.spokenWord}!`);
          } else if (this.challengeKind === "english" && this.spokenEnglishAnswer) {
            this.speech.sayEnglish(this.spokenEnglishAnswer);
          }
          break;
        }
        case "wrong": {
          if (event.id !== this.selfId) break;
          this.floating.spawn(event.x, event.y - 14, "Quase!", PALETTE.warn, 30);
          this.floating.spawn(
            event.x,
            event.y + 24,
            this.challengeKind === "letters"
              ? `Era a letra ${event.correctValue}`
              : `A resposta era ${event.correctValue}`,
            PALETTE.textSoft,
            22,
          );
          if (this.challengeKind === "letters") this.speech.say("Quase! Tenta de novo.");
          if (this.challengeKind === "english") this.speech.sayEnglish(event.correctValue);
          this.lastMultiplier = 1;
          break;
        }
        case "itemRoll": {
          if (event.id === this.selfId) {
            this.floating.spawn(event.x, event.y - 96, "Sorteando...", PALETTE.textSoft, 24);
          }
          break;
        }
        case "itemAwarded": {
          if (event.id !== this.selfId) break;
          const label =
            event.item === "shot" ? "Tiro!" : event.item === "ray" ? "Raio!" : "Cogumelo turbo!";
          const color = event.item === "shot" ? PALETTE.danger : event.item === "ray" ? 0x0284c7 : PALETTE.warn;
          this.particles.burst(event.x, event.y, color);
          this.floating.spawn(event.x, event.y - 34, label, color, 28);
          this.sfx.earn();
          break;
        }
        case "mushroomTurbo": {
          this.particles.burst(event.x, event.y, PALETTE.warn);
          if (event.id === this.selfId) {
            this.floating.spawn(event.x, event.y - 26, "Turbo!", PALETTE.warn, 30);
            this.sfx.earn();
          }
          break;
        }
        case "kill": {
          if (event.killerId === this.selfId) {
            this.floating.spawn(event.x, event.y - 20, "Comeu!", PALETTE.warn, 30);
          }
          this.particles.burst(event.x, event.y, PALETTE.danger);
          break;
        }
        case "fire": {
          // Muzzle flash just ahead of the shooter's head.
          const mx = event.x + Math.cos(event.heading) * 22;
          const my = event.y + Math.sin(event.heading) * 22;
          this.particles.burst(mx, my, PALETTE.sparkle);
          if (event.id === this.selfId) this.sfx.fire();
          break;
        }
        case "shotHit": {
          this.particles.burst(event.x, event.y, PALETTE.danger);
          if (event.shooterId === this.selfId) {
            this.floating.spawn(
              event.x,
              event.y - 20,
              event.killed ? "Acertou!" : `-${event.lost}`,
              PALETTE.warn,
              32,
            );
          } else if (event.victimId === this.selfId && !event.killed) {
            this.floating.spawn(event.x, event.y - 20, `-${event.lost}`, PALETTE.danger, 30);
          }
          if (event.shooterId === this.selfId || event.victimId === this.selfId) this.sfx.hit();
          break;
        }
        case "shotBlocked": {
          this.particles.burst(event.x, event.y, PALETTE.sparkle);
          if (event.shooterId === this.selfId || event.victimId === this.selfId) {
            this.floating.spawn(event.x, event.y - 20, "Escudo!", PALETTE.primary, 30);
          }
          break;
        }
        case "rayHit": {
          this.spawnRayBeam(event.fromX, event.fromY, event.x, event.y, false);
          this.particles.burst(event.x, event.y, PALETTE.sparkle);
          if (event.shooterId === this.selfId) {
            this.sfx.ray();
            this.floating.spawn(event.x, event.y - 20, "Encolheu!", PALETTE.warn, 30);
          } else if (event.victimId === this.selfId) {
            this.floating.spawn(event.x, event.y - 20, "Encolheu!", PALETTE.danger, 30);
            this.sfx.hit();
          }
          break;
        }
        case "rayBlocked": {
          this.spawnRayBeam(event.fromX, event.fromY, event.x, event.y, true);
          this.particles.burst(event.x, event.y, PALETTE.sparkle);
          if (event.shooterId === this.selfId || event.victimId === this.selfId) {
            this.sfx.ray();
            this.floating.spawn(event.x, event.y - 20, "Escudo!", PALETTE.primary, 30);
          }
          break;
        }
        case "challengeStart":
          if (event.id !== this.selfId) break;
          this.flashQuestion();
          break;
        case "dead":
          this.recordDeathDebug(event.debug, "dead-event", event.id);
          if (event.id === this.selfId) {
            const deathText =
              event.reason === "wall"
                ? "Parede!"
                : event.reason === "self"
                  ? "Enroscou!"
                  : event.reason === "snake"
                    ? "Outra cobra!"
                    : event.reason === "shot"
                      ? "Tiro!"
                      : "Rodada encerrada.";
            this.floating.spawn(event.x, event.y - 20, deathText, PALETTE.danger, 30);
            this.finish(snap);
          }
          break;
        default:
          break;
      }
    }

    if (snap.me && !snap.me.alive && !this.finished) {
      this.recordDeathDebug(snap.me.deathDebug, "dead-snapshot", snap.me.id);
      this.finish(snap);
    }
  }

  private indexSnakeNames(snap: ClientSnapshot): void {
    for (const snake of snap.snakes) this.snakeNames.set(snake.id, snake.name);
    for (const row of snap.leaderboard) this.snakeNames.set(row.id, row.name);
    if (snap.me) this.snakeNames.set(snap.me.id, snap.me.id === this.selfId ? this.playerName : snap.me.id);
  }

  private recordDeathDebug(debug: DeathDebug | null | undefined, source: string, snakeId: string): void {
    if (!debug || !this.deathDebugEnabled) return;
    const key = `${debug.tick}:${snakeId}:${debug.reason}`;
    if (this.deathDebugSeen.has(key)) return;
    this.deathDebugSeen.add(key);

    const name = this.snakeNames.get(snakeId) ?? (snakeId === this.selfId ? this.playerName : snakeId);
    const entry: DeathDebugLogEntry = {
      key,
      source,
      receivedAt: new Date().toISOString(),
      id: snakeId,
      name,
      isSelf: snakeId === this.selfId,
      reason: debug.reason,
      summary: this.formatDeathDebugSummary(name, debug),
      debug,
    };
    this.deathDebugEntries = [...this.deathDebugEntries, entry].slice(-DEATH_DEBUG_MAX_ENTRIES);
    const w = window as unknown as DebugWindow;
    w.__lastDeathDebug = entry;
    w.__deathDebugLog = [...this.deathDebugEntries];
    this.persistDeathDebugLog();
    console.info(`[snaked death] ${entry.summary}`, entry);
  }

  private finish(snap: ClientSnapshot): void {
    if (this.finished || !snap.me) return;
    this.finished = true;
    this.transport.setPaused(true);
    this.music.setPaused(true);

    const me = snap.me;
    const stars = computeStars(me.correct, me.attempts);
    const accuracy = accuracyOf(me.correct, me.attempts);
    const { isNewRecord } = LocalProgress.saveResult(this.level, {
      length: me.length,
      score: me.score,
      stars,
      bestStreak: me.bestStreak,
      accuracy,
    }, this.challengeKind);

    const data: GameOverData = {
      level: this.level,
      collision: this.collision,
      online: this.online,
      name: this.playerName,
      skinId: this.skinId,
      challengeKind: this.challengeKind,
      score: me.score,
      length: me.length,
      correct: me.correct,
      attempts: me.attempts,
      bestStreak: me.bestStreak,
      kills: me.kills,
      stars,
      accuracy,
      isNewRecord,
      reason: me.deathReason,
    };
    this.time.delayedCall(650, () => this.scene.start(SCENE_KEYS.GameOver, data));
  }

  // ── background ───────────────────────────────────────────────────────────────
  private buildWorldBackground(config: SimConfig): void {
    // A world-sized TileSprite creates a 2600x2600 backing canvas in Phaser's
    // Canvas renderer. Keep only a camera-sized window and move its texture in
    // world coordinates; WebGL and low-end Canvas devices render the same grid.
    const camera = this.cameras.main;
    this.worldGrid = this.add
      .tileSprite(
        0,
        0,
        Math.ceil(this.scale.width / camera.zoom) + 200,
        Math.ceil(this.scale.height / camera.zoom) + 200,
        TEXTURE.gridTile,
      )
      .setOrigin(0, 0)
      .setDepth(DEPTH.bg);

    const deadly = config.collision.wallMode === "deadly";
    const border = this.add.graphics().setDepth(DEPTH.worldBorder);
    border.lineStyle(16, deadly ? PALETTE.danger : PALETTE.grid, deadly ? 0.9 : 0.7);
    border.strokeRoundedRect(0, 0, config.worldWidth, config.worldHeight, 40);
  }

  private updateWorldGrid(view: Phaser.Geom.Rectangle): void {
    const padding = 100;
    // Align the backing canvas to whole texture cells. Changing tilePosition
    // marks a Canvas TileSprite dirty and repaints it, so leave the pattern
    // untouched and move the already-filled window only when a cell is crossed.
    const left = Math.floor((view.x - padding) / 100) * 100;
    const top = Math.floor((view.y - padding) / 100) * 100;
    const width = Math.ceil(view.width) + padding * 2;
    const height = Math.ceil(view.height) + padding * 2;
    if (this.worldGrid.width !== width || this.worldGrid.height !== height) {
      this.worldGrid.setSize(width, height);
    }
    this.worldGrid.setPosition(left, top);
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

    this.leaderboardText = addText(this, 0, 70, "", 18, PALETTE.textDark)
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.questionText = addText(this, 0, 40, "", 32, PALETTE.textDark)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setVisible(false);
    // Letters mode shows a big picture (emoji) instead of a math question.
    this.challengeEmoji = addText(this, 0, 40, "", 56, PALETTE.textDark)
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
    this.hudRoot.add([
      this.hudBand,
      this.lengthText,
      this.scoreText,
      this.streakText,
      this.leaderboardText,
      this.questionText,
      this.challengeEmoji,
      this.timerTrack,
      this.timerFill,
      this.pauseButton,
    ]);
  }

  private shouldEnableDeathDebug(): boolean {
    try {
      return import.meta.env.DEV || new URLSearchParams(window.location.search).has("deathDebug");
    } catch {
      return import.meta.env.DEV;
    }
  }

  private persistDeathDebugLog(): void {
    try {
      localStorage.setItem(DEATH_DEBUG_STORAGE_KEY, JSON.stringify(this.deathDebugEntries));
    } catch {
      // Debug-only persistence; ignore private-mode/quota failures.
    }
  }

  private formatDeathDebugSummary(name: string, debug: DeathDebug): string {
    const pos = `@${Math.round(debug.x)},${Math.round(debug.y)}`;
    const base = `#${debug.tick} ${name}: ${this.deathReasonLabel(debug.reason)} len=${debug.length} ${pos}`;
    if (debug.reason === "wall") return `${base} wall=${this.fmt(debug.wall.nearest)}`;
    if (debug.reason === "shot" && debug.nearestProjectile) {
      return `${base} proj=${debug.nearestProjectile.ownerId} dist=${this.fmt(debug.nearestProjectile.distance)} overlap=${this.fmt(debug.nearestProjectile.overlapMargin)}`;
    }
    if ((debug.reason === "snake" || debug.reason === "self") && debug.nearestSnake) {
      const other = debug.nearestSnake;
      const bodyDist = other.nearestBodySegmentDistance;
      const detail = bodyDist === null
        ? `head=${this.fmt(other.headDistance)}`
        : `body=${this.fmt(bodyDist)} overlap=${this.fmt(other.overlapMargin)}`;
      return `${base} near=${other.name}${other.isBot ? " bot" : ""} ${detail}`;
    }
    return `${base} nearestWall=${this.fmt(debug.wall.nearest)}`;
  }

  private deathReasonLabel(reason: DeathReason): string {
    switch (reason) {
      case "wall":
        return "parede";
      case "self":
        return "proprio corpo";
      case "snake":
        return "cobra";
      case "shot":
        return "tiro";
      case "quit":
        return "saiu";
      default:
        return reason;
    }
  }

  private fmt(value: number | null | undefined): string {
    return value === null || value === undefined || !Number.isFinite(value) ? "-" : value.toFixed(1);
  }

  /**
   * Thumb-reachable power buttons. On phones the left thumb drags to steer and
   * the right thumb taps powers; the exclusion rect keeps a press here from
   * also steering. Desktop adds spacebar, R and M.
   */
  private buildFireControl(): void {
    const size = this.isPhone ? 86 : 78;
    this.fireButton = this.add
      .image(0, 0, TEXTURE.fireButton)
      .setDisplaySize(size, size)
      .setScrollFactor(0)
      .setDepth(DEPTH.pauseButton)
      .setAlpha(0.4)
      .setInteractive({ useHandCursor: true });
    this.fireButton.on("pointerdown", () => this.tryFire());

    this.rayButton = this.add
      .image(0, 0, TEXTURE.rayButton)
      .setDisplaySize(size, size)
      .setScrollFactor(0)
      .setDepth(DEPTH.pauseButton)
      .setAlpha(0.4)
      .setInteractive({ useHandCursor: true });
    this.rayButton.on("pointerdown", () => this.tryRay());

    this.mushroomButton = this.add
      .image(0, 0, TEXTURE.mushroomButton)
      .setDisplaySize(size, size)
      .setScrollFactor(0)
      .setDepth(DEPTH.pauseButton)
      .setAlpha(0.4)
      .setInteractive({ useHandCursor: true });
    this.mushroomButton.on("pointerdown", () => this.tryMushroom());

    this.ammoText = addText(this, 0, 0, "", this.isPhone ? 26 : 22, PALETTE.danger)
      .setOrigin(0.5, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.pauseButton);
    this.rayText = addText(this, 0, 0, "", this.isPhone ? 26 : 22, 0x0284c7)
      .setOrigin(0.5, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.pauseButton);
    this.mushroomText = addText(this, 0, 0, "", this.isPhone ? 26 : 22, PALETTE.warn)
      .setOrigin(0.5, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.pauseButton);
    this.hudRoot.add([
      this.fireButton,
      this.rayButton,
      this.mushroomButton,
      this.ammoText,
      this.rayText,
      this.mushroomText,
    ]);
  }

  /** Spend a shot if we have one; otherwise nudge the ammo label to teach the rule. */
  private tryFire(): void {
    if (!this.ready || this.isPaused() || this.finished) return;
    const shots = this.curr?.me?.shots ?? 0;
    if (shots <= 0) {
      this.tweens.killTweensOf(this.ammoText);
      this.ammoText.setScale(1);
      this.tweens.add({ targets: this.ammoText, scale: 1.25, yoyo: true, duration: 110 });
      return;
    }
    this.transport.fire();
  }

  /** Spend one shrink-ray charge on the nearest eligible opponent. */
  private tryRay(): void {
    if (!this.ready || this.isPaused() || this.finished) return;
    const rays = this.curr?.me?.rays ?? 0;
    if (rays <= 0) {
      this.tweens.killTweensOf(this.rayText);
      this.rayText.setScale(1);
      this.tweens.add({ targets: this.rayText, scale: 1.25, yoyo: true, duration: 110 });
      return;
    }
    this.transport.ray();
  }

  /** Use one turbo mushroom for a short escape burst. */
  private tryMushroom(): void {
    if (!this.ready || this.isPaused() || this.finished) return;
    const mushrooms = this.curr?.me?.mushrooms ?? 0;
    const active = (this.curr?.me?.mushroomTurboTimer ?? 0) > 0;
    if (mushrooms <= 0 || active) {
      this.tweens.killTweensOf(this.mushroomText);
      this.mushroomText.setScale(1);
      this.tweens.add({ targets: this.mushroomText, scale: 1.25, yoyo: true, duration: 110 });
      return;
    }
    this.transport.boost();
  }

  private chooseAnswer(bubble: AnswerOrb): void {
    if (!this.curr || this.finished || this.isPaused()) return;
    this.transport.answer(bubble.id);
    if (this.challengeKind !== "letters") return;

    const word = this.curr.challenge.text;
    if (bubble.isCorrect && word) {
      this.speech.say(`${bubble.label}, de ${word}`);
    } else {
      this.speech.say(bubble.label);
    }
  }

  private updateHud(): void {
    if (!this.curr) return;
    const w = this.curr;
    const me = w.me;
    const len = me?.length ?? 0;
    // On phones keep the length label short so it can't reach the centered question.
    this.lengthText.setText(this.isPhone ? `🐍 ${len}` : `Comprimento: ${len}`);

    if (this.isPhone) {
      this.scoreText.setVisible(false);
      this.streakText.setText("");
    } else {
      this.scoreText.setVisible(true);
      this.scoreText.setText(`Pontos: ${me?.score ?? 0}  ·  Comeu: ${me?.kills ?? 0}`);
      const mult = me?.multiplier ?? 1;
      const streak = me?.streak ?? 0;
      this.streakText.setText(
        mult > 1 ? (streak >= 10 ? "Super sequência! x4" : `Sequência x${mult}`) : "",
      );
    }

    this.leaderboardText.setText(this.formatLeaderboard(w));

    const letters = this.challengeKind === "letters";
    const active =
      w.challenge.phase === "active" && (letters ? w.challenge.emoji !== null : w.challenge.text !== null);
    this.questionText.setVisible(active && !letters);
    this.challengeEmoji.setVisible(active && letters);
    this.timerTrack.setVisible(active);
    this.timerFill.setVisible(active);
    if (active) {
      if (letters && w.challenge.emoji) this.challengeEmoji.setText(w.challenge.emoji);
      else if (!letters && w.challenge.text) this.questionText.setText(w.challenge.text);
      const ratio = clamp(w.challenge.timer / w.challenge.timeout, 0, 1);
      this.timerFill.width = 260 * ratio;
    }

    const shots = me?.shots ?? 0;
    const rays = me?.rays ?? 0;
    const mushrooms = me?.mushrooms ?? 0;
    const turboTimer = me?.mushroomTurboTimer ?? 0;
    this.ammoText.setText(shots > 0 ? `✦ ${shots}` : "");
    this.rayText.setText(rays > 0 ? `\u26a1 ${rays}` : "");
    this.mushroomText.setText(mushrooms > 0 ? `x${mushrooms}` : turboTimer > 0 ? `${Math.ceil(turboTimer)}` : "");
    this.fireButton.setAlpha(shots > 0 ? 1 : 0.4);
    this.rayButton.setAlpha(rays > 0 ? 1 : 0.4);
    this.mushroomButton.setAlpha(mushrooms > 0 && turboTimer <= 0 ? 1 : turboTimer > 0 ? 0.8 : 0.4);
    if (shots > this.lastShots) {
      // Pop the counter so the roulette result is felt.
      this.tweens.killTweensOf(this.ammoText);
      this.ammoText.setScale(1);
      this.tweens.add({ targets: this.ammoText, scale: 1.4, yoyo: true, duration: 150, ease: "Back.out" });
    }
    if (rays > this.lastRays) {
      this.tweens.killTweensOf(this.rayText);
      this.rayText.setScale(1);
      this.tweens.add({ targets: this.rayText, scale: 1.4, yoyo: true, duration: 150, ease: "Back.out" });
    }
    if (mushrooms > this.lastMushrooms) {
      this.tweens.killTweensOf(this.mushroomText);
      this.mushroomText.setScale(1);
      this.tweens.add({ targets: this.mushroomText, scale: 1.4, yoyo: true, duration: 150, ease: "Back.out" });
    }
    this.lastShots = shots;
    this.lastRays = rays;
    this.lastMushrooms = mushrooms;
  }

  private formatLeaderboard(w: ClientSnapshot): string {
    // Server already returns top snakes + every human; show them by true rank,
    // capping bot rows on phones so the column stays short.
    const rows = this.isPhone
      ? w.leaderboard.filter((r) => !r.isBot || r.rank <= 3)
      : w.leaderboard;
    const lines = rows.map((r) => {
      const tag = r.isSelf ? "▸" : `${r.rank}.`;
      return `${tag} ${r.name} — ${r.length}`;
    });
    return lines.length ? `🏆 Ranking\n${lines.join("\n")}` : "";
  }

  /** Speech-friendly vowel names, because some mobile voices read bare letters oddly. */
  private spokenLetterName(letter: string): string {
    switch (letter.toUpperCase()) {
      case "A":
        return "á";
      case "E":
        return "ê";
      case "I":
        return "i";
      case "O":
        return "ó";
      case "U":
        return "u";
      default:
        return letter.toLowerCase();
    }
  }

  private flashQuestion(): void {
    const target = this.challengeKind === "letters" ? this.challengeEmoji : this.questionText;
    target.setVisible(true);
    this.tweens.killTweensOf(target);
    target.setScale(0.7);
    this.tweens.add({ targets: target, scale: 1, duration: 260, ease: "Back.out" });
    // Speak the word aloud for the pre-reader, and capture the letter+word pair
    // so the later success narration matches this picture even if the challenge
    // rotates before its `correct` event is processed.
    if (this.challengeKind === "letters") {
      this.spokenLetter = this.curr?.challenge.answerLabel ?? null;
      this.spokenWord = this.curr?.challenge.text ?? null;
      if (this.spokenWord) this.speech.say(this.spokenWord);
    } else if (this.challengeKind === "english") {
      this.spokenEnglishAnswer = this.curr?.challenge.answerLabel ?? null;
    }
  }

  private spawnRayBeam(fromX: number, fromY: number, toX: number, toY: number, blocked: boolean): void {
    const beam = this.add.graphics().setDepth(DEPTH.ray).setBlendMode(Phaser.BlendModes.ADD);
    const pulse = this.add
      .image(fromX, fromY, TEXTURE.particle)
      .setDepth(DEPTH.ray + 1)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDisplaySize(blocked ? 24 : 20, blocked ? 24 : 20)
      .setTint(blocked ? 0x7dd3fc : 0xfacc15)
      .setAlpha(0.95);

    const color = blocked ? 0x7dd3fc : 0xfacc15;
    const line = new Phaser.Geom.Line(fromX, fromY, toX, toY);
    beam.lineStyle(18, color, 0.16).strokeLineShape(line);
    beam.lineStyle(8, 0xffffff, 0.94).strokeLineShape(line);
    beam.lineStyle(3, color, 0.9).strokeLineShape(line);
    beam.fillStyle(color, 0.32).fillCircle(fromX, fromY, 8).fillCircle(toX, toY, blocked ? 11 : 9);
    beam.fillStyle(0xffffff, 0.92).fillCircle(fromX, fromY, 3).fillCircle(toX, toY, 4);

    const duration = blocked ? 130 : 160;
    this.tweens.add({
      targets: pulse,
      x: toX,
      y: toY,
      alpha: 0,
      scale: blocked ? 1.35 : 1.55,
      duration,
      ease: "Quad.out",
      onComplete: () => pulse.destroy(),
    });
    this.tweens.add({
      targets: beam,
      alpha: 0,
      duration,
      ease: "Sine.out",
      onComplete: () => beam.destroy(),
    });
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
    this.btnMusic = createButton(this, {
      x: 0, y: 0, width: 320, height: 58, label: this.music.label(), fontSize: 24,
      fill: PALETTE.textSoft,
      onClick: () => {
        this.music.toggle();
        this.btnMusic.setLabel(this.music.label());
        this.music.setPaused(this.isPaused() || this.finished);
      },
    });
    this.btnEnd = createButton(this, {
      x: 0, y: 0, width: 320, height: 64, label: "Terminar e ver resultado", fontSize: 24,
      fill: PALETTE.warn, onClick: () => this.endRun(),
    });
    this.btnHome = createButton(this, {
      x: 0, y: 0, width: 320, height: 60, label: "Voltar ao início", fontSize: 26,
      fill: PALETTE.textSoft, onClick: () => this.scene.start(SCENE_KEYS.Start),
    });
    for (const b of [this.btnResume, this.btnMusic, this.btnEnd, this.btnHome]) {
      b.container.setScrollFactor(0).setDepth(DEPTH.pausePanel + 1).setVisible(false);
    }
    this.hudRoot.add([
      this.panelBackdrop,
      this.panelTitle,
      this.btnResume.container,
      this.btnMusic.container,
      this.btnEnd.container,
      this.btnHome.container,
    ]);
  }

  private relayout(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    const zoom = this.cameras.main.zoom;
    const inverseZoom = 1 / zoom;
    this.hudRoot
      .setPosition((w / 2) * (1 - inverseZoom), (h / 2) * (1 - inverseZoom))
      .setScale(inverseZoom);

    this.hudBand.setSize(w, HUD_HEIGHT);
    this.statusText.setPosition(w / 2, h / 2);
    this.leaderboardText.setPosition(w - 16, 64);
    // On phones the challenge banner sits a touch lower + smaller so it clears the
    // short length label on the left and the ranking on the right.
    this.questionText.setPosition(w / 2, this.isPhone ? 48 : 40).setFontSize(this.isPhone ? 24 : 32);
    this.challengeEmoji.setPosition(w / 2, this.isPhone ? 50 : 44).setFontSize(this.isPhone ? 52 : 62);
    this.timerTrack.setPosition(w / 2, 78);
    this.timerFill.setPosition(w / 2 - 130, 78);
    this.pauseButton.setPosition(w - 44, 44);

    // Power buttons stay in the right-thumb zone. Portrait phones use a compact
    // two-row cluster so turbo does not steal the lower-left steering area.
    const fbW = this.fireButton.displayWidth;
    const fbH = this.fireButton.displayHeight;
    const rbW = this.rayButton.displayWidth;
    const rbH = this.rayButton.displayHeight;
    const mbW = this.mushroomButton.displayWidth;
    const mbH = this.mushroomButton.displayHeight;
    const gap = this.isPhone ? 18 : 16;
    const clusterPowers = this.isPhone && h > w;
    const fx = w - fbW / 2 - (this.isPhone ? 22 : 28);
    const fy = h - fbH / 2 - (this.isPhone ? 30 : 28);
    const rx = fx - fbW / 2 - gap - rbW / 2;
    const ry = fy;
    const mx = clusterPowers ? (fx + rx) / 2 : rx - rbW / 2 - gap - mbW / 2;
    const my = clusterPowers ? fy - fbH / 2 - gap - mbH / 2 : fy;
    this.fireButton.setPosition(fx, fy);
    this.ammoText.setPosition(fx, fy - fbH / 2 - 6);
    this.rayButton.setPosition(rx, ry);
    this.rayText.setPosition(rx, ry - rbH / 2 - 6);
    this.mushroomButton.setPosition(mx, my);
    this.mushroomText.setPosition(mx, my - mbH / 2 - 6);
    // Keep a press on the power buttons (with a little margin) from also steering.
    const left = Math.min(fx - fbW / 2, rx - rbW / 2, mx - mbW / 2) - 10;
    const top = Math.min(fy - fbH / 2, ry - rbH / 2, my - mbH / 2) - 10;
    const right = Math.max(fx + fbW / 2, rx + rbW / 2, mx + mbW / 2) + 10;
    const bottom = Math.max(fy + fbH / 2, ry + rbH / 2, my + mbH / 2) + 10;
    this.inputSystem?.setExclusionRect(left, top, right - left, bottom - top);

    this.panelBackdrop.setSize(w, h);
    this.panelTitle.setPosition(w / 2, h / 2 - 170);
    this.btnResume.container.setPosition(w / 2, h / 2 - 88);
    this.btnMusic.container.setPosition(w / 2, h / 2 - 8);
    this.btnEnd.container.setPosition(w / 2, h / 2 + 70);
    this.btnHome.container.setPosition(w / 2, h / 2 + 150);
  }

  private setPausePanelVisible(visible: boolean): void {
    this.panelBackdrop.setVisible(visible);
    this.panelTitle.setVisible(visible);
    this.btnResume.container.setVisible(visible);
    this.btnMusic.container.setVisible(visible);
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
    this.music.setPaused(this.isPaused() || this.finished);
    this.setPausePanelVisible(this.isPaused() && !this.finished);
  }

  // ── teardown ─────────────────────────────────────────────────────────────────
  private cleanup(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("blur", this.onWindowBlur);
    this.scale.off(Phaser.Scale.Events.RESIZE, this.relayout, this);
    this.transport?.stop();
    this.snakes?.destroy();
    this.food?.destroy();
    this.deathFood?.destroy();
    this.projectiles?.destroy();
    for (const a of this.answers) a.destroy();
    this.floating?.destroy();
    this.particles?.destroy();
    this.sfx.close();
    this.music.close();
    this.speech.stop();
  }
}
