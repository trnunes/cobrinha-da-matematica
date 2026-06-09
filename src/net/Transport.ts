/**
 * Transport — the multiplayer seam (PRD §7.4).
 *
 * GameScene talks ONLY to a Transport, never to Simulation directly. The MVP
 * ships LocalTransport (sim runs in-process). v2 ships SocketTransport (same
 * interface, talks WebSocket) — and nothing in the render layer changes.
 */

import type { Command } from "../core/commands";
import type { WorldState } from "../core/WorldState";

export type SnapshotListener = (snapshot: WorldState) => void;

export interface Transport {
  /** Begin the session; emits an initial snapshot synchronously. */
  start(): void;

  /** Tear down listeners / loops. */
  stop(): void;

  /** Send player input as a command (what a server would receive). */
  sendCommand(cmd: Command): void;

  /** Subscribe to authoritative snapshots (one per sim tick). */
  onSnapshot(listener: SnapshotListener): void;

  /**
   * Advance local time by `dtMs`. LocalTransport steps the in-process sim at a
   * fixed rate here; a networked SocketTransport would no-op this and receive
   * snapshots from the wire instead.
   */
  update(dtMs: number): void;

  /** Pause/resume the simulation clock (pause button + tab blur). */
  setPaused(paused: boolean): void;

  /** End the run now (player tapped "Terminar"); emits a final dead snapshot. */
  quit(): void;
}
