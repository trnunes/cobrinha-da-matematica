/**
 * LocalTransport — runs the Arena in-process at a fixed timestep and emits this
 * player's snapshot per tick (PRD §7.4 / §7.5). This is the whole "server" for
 * offline play, and it spawns bots so the arena feels alive without a network.
 *
 * The fixed-step accumulator is driven from GameScene.update via `update(dtMs)`,
 * so the sim clock stays tied to Phaser's loop (clean pause + tab-blur handling)
 * and there are no rogue background timers.
 */

import { Arena } from "../core/Simulation";
import { arenaView } from "./protocol";
import type { LevelId, SimConfig, SnakeSkinId } from "../core/WorldState";
import type { SessionInfo, SnapshotListener, Transport } from "./Transport";

const MAX_FRAME_MS = 250; // cap catch-up after a stall (tab switch)
const MAX_STEPS_PER_FRAME = 8;

export class LocalTransport implements Transport {
  private readonly arena: Arena;
  private readonly stepMs: number;
  private readonly dtSeconds: number;
  private readonly viewRadius: number;

  private snapListeners: SnapshotListener[] = [];
  private readyListeners: ((info: SessionInfo) => void)[] = [];
  private selfId = "";
  private playerName = "Você";
  private accumulatorMs = 0;
  private paused = false;
  private running = false;

  constructor(
    private readonly config: SimConfig,
    private readonly level: LevelId,
    seed: number,
    private readonly skinId: SnakeSkinId = "classic",
  ) {
    this.arena = new Arena(config, level, seed);
    this.stepMs = 1000 / config.simTickHz;
    this.dtSeconds = 1 / config.simTickHz;
    this.viewRadius = config.aoiRadius;
  }

  start(name: string): void {
    this.playerName = name || "Você";
    this.selfId = "local-player";
    this.arena.addHuman(this.selfId, this.playerName, this.level, this.config.challengeKind, this.skinId);
    this.running = true;
    for (const cb of this.readyListeners) {
      cb({ selfId: this.selfId, level: this.level, config: this.config });
    }
    this.emit(); // give the renderer something to draw immediately
  }

  stop(): void {
    this.running = false;
    this.snapListeners = [];
    this.readyListeners = [];
  }

  onReady(listener: (info: SessionInfo) => void): void {
    this.readyListeners.push(listener);
  }

  onSnapshot(listener: SnapshotListener): void {
    this.snapListeners.push(listener);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  sendSteer(angle: number): void {
    this.arena.setSteer(this.selfId, angle);
  }

  fire(): void {
    this.arena.requestFire(this.selfId);
  }

  ray(): void {
    this.arena.requestRay(this.selfId);
  }

  boost(): void {
    this.arena.requestBoost(this.selfId);
  }

  answer(answerId: number): void {
    this.arena.requestAnswer(this.selfId, answerId);
  }

  respawn(): void {
    this.arena.removeSnake(this.selfId);
    this.arena.addHuman(this.selfId, this.playerName, this.level, this.config.challengeKind, this.skinId);
    this.emit();
  }

  quit(): void {
    this.arena.quit(this.selfId);
    this.emit();
  }

  update(dtMs: number): void {
    if (!this.running || this.paused) return;

    this.accumulatorMs += Math.min(dtMs, MAX_FRAME_MS);

    let steps = 0;
    while (this.accumulatorMs >= this.stepMs && steps < MAX_STEPS_PER_FRAME) {
      this.arena.step(this.dtSeconds);
      this.accumulatorMs -= this.stepMs;
      steps++;
      this.emit();
    }
  }

  private emit(): void {
    if (this.snapListeners.length === 0) return;
    const snap = arenaView(this.arena.state, this.selfId, this.viewRadius);
    for (const listener of this.snapListeners) listener(snap);
  }
}
