/**
 * Transport — the multiplayer seam (PRD §7.4).
 *
 * GameScene talks ONLY to a Transport, never to the Arena directly. Offline play
 * ships LocalTransport (the arena runs in-process with bots). Online play ships
 * SocketTransport (same interface, talks WebSocket to the PartyKit server). The
 * render layer is identical in both cases — it just consumes ClientSnapshots.
 */

import type { LevelId, SimConfig } from "../core/WorldState";
import type { ClientSnapshot } from "./protocol";

export type SnapshotListener = (snapshot: ClientSnapshot) => void;

/** Handshake info, known once the session is established (offline: immediately). */
export interface SessionInfo {
  selfId: string;
  level: LevelId;
  config: SimConfig;
  /** Snapshot cadence can be lower than the authoritative simulation cadence. */
  snapshotHz?: number;
}

export interface Transport {
  /** Begin the session and join as `name`. Fires onReady when established. */
  start(name: string): void;

  /** Subscribe to the handshake (selfId + config + level). */
  onReady(listener: (info: SessionInfo) => void): void;

  /** Subscribe to per-tick snapshots of this player's view of the arena. */
  onSnapshot(listener: SnapshotListener): void;

  /** Send the player's latest steer heading (radians). */
  sendSteer(angle: number): void;

  /** Fire one math-shot (no-op server-side if the player has no ammo). */
  fire(): void;

  /** Use one shrink-ray charge on the nearest eligible opponent. */
  ray(): void;

  /** Use one turbo mushroom charge for a short escape boost. */
  boost(): void;

  /** Submit one clicked answer bubble as a simple button action. */
  answer(answerId: number): void;

  /**
   * Advance local time by `dtMs`. LocalTransport steps the in-process arena here;
   * SocketTransport no-ops (snapshots arrive from the wire).
   */
  update(dtMs: number): void;

  /** Pause/resume (offline pauses the arena; online just stops sending input). */
  setPaused(paused: boolean): void;

  /** Request a respawn after dying. */
  respawn(): void;

  /** End this player's run now ("Terminar"); emits a final dead snapshot. */
  quit(): void;

  /** Tear down listeners / sockets / loops. */
  stop(): void;
}
