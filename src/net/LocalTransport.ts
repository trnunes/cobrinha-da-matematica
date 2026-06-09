/**
 * LocalTransport — runs the Simulation in-process at a fixed timestep and emits
 * a snapshot per tick (PRD §7.4 / §7.5). This is the whole "server" in the MVP.
 *
 * The fixed-step accumulator is driven from GameScene.update via `update(dtMs)`,
 * so the sim clock stays tied to Phaser's loop (clean pause + tab-blur handling)
 * and there are no rogue background timers.
 */

import { Simulation } from "../core/Simulation";
import type { Command } from "../core/commands";
import type { LevelId, SimConfig } from "../core/WorldState";
import type { SnapshotListener, Transport } from "./Transport";

const MAX_FRAME_MS = 250; // cap catch-up after a stall (tab switch)
const MAX_STEPS_PER_FRAME = 8;

export class LocalTransport implements Transport {
  private readonly sim: Simulation;
  private readonly stepMs: number;
  private readonly dtSeconds: number;

  private listeners: SnapshotListener[] = [];
  private pending: Command[] = [];
  private accumulatorMs = 0;
  private paused = false;
  private running = false;

  constructor(config: SimConfig, level: LevelId, seed: number) {
    this.sim = new Simulation(config, level, seed);
    this.stepMs = 1000 / config.simTickHz;
    this.dtSeconds = 1 / config.simTickHz;
  }

  start(): void {
    this.running = true;
    this.emit(); // give the renderer something to draw immediately
  }

  stop(): void {
    this.running = false;
    this.listeners = [];
    this.pending = [];
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  quit(): void {
    this.sim.quit();
    this.running = false;
    this.emit();
  }

  sendCommand(cmd: Command): void {
    this.pending.push(cmd);
  }

  onSnapshot(listener: SnapshotListener): void {
    this.listeners.push(listener);
  }

  update(dtMs: number): void {
    if (!this.running || this.paused) return;

    this.accumulatorMs += Math.min(dtMs, MAX_FRAME_MS);

    let steps = 0;
    while (this.accumulatorMs >= this.stepMs && steps < MAX_STEPS_PER_FRAME) {
      const commands = this.pending;
      this.pending = [];
      this.sim.step(this.dtSeconds, commands);
      this.accumulatorMs -= this.stepMs;
      steps++;
      this.emit();

      if (this.sim.state.phase === "dead") {
        this.running = false;
        break;
      }
    }
  }

  private emit(): void {
    const snapshot = this.sim.snapshot();
    for (const listener of this.listeners) listener(snapshot);
  }
}
