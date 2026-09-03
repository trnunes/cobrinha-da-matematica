/**
 * SocketTransport — the online Transport. Talks WebSocket to the PartyKit arena
 * server via partysocket (auto-reconnect). It sends the player's input and
 * forwards the server's authoritative snapshots to the renderer. It does NOT run
 * any simulation: the server is authoritative; `update()` is a no-op.
 *
 * Host comes from VITE_PARTYKIT_HOST (e.g. "127.0.0.1:1999" in dev, your LAN IP
 * for phone testing, or "<project>.<user>.partykit.dev" once deployed).
 */

import PartySocket from "partysocket";
import type { ClientMessage, ServerMessage } from "./protocol";
import type { SessionInfo, SnapshotListener, Transport } from "./Transport";
import type { ChallengeKind, LevelId, SnakeSkinId } from "../core/WorldState";

const ARENA_ROOM = "main"; // single shared arena room (could be a class/room code later)

export class SocketTransport implements Transport {
  private socket: PartySocket | null = null;
  private snapListeners: SnapshotListener[] = [];
  private readyListeners: ((info: SessionInfo) => void)[] = [];
  private name = "Jogador";
  private paused = false;
  private pendingSteer: number | null = null;

  constructor(
    private readonly host: string,
    private readonly level: LevelId,
    private readonly challengeKind: ChallengeKind,
    private readonly skinId: SnakeSkinId = "classic",
    private readonly room: string = ARENA_ROOM,
  ) {}

  start(name: string): void {
    this.name = name || "Jogador";
    this.socket = new PartySocket({ host: this.host, room: this.room });

    this.socket.addEventListener("open", () =>
      this.send({
        t: "join",
        name: this.name,
        level: this.level,
        challengeKind: this.challengeKind,
        skinId: this.skinId,
      }),
    );
    this.socket.addEventListener("message", (ev: MessageEvent) => this.onMessage(ev));
  }

  private onMessage(ev: MessageEvent): void {
    let msg: ServerMessage;
    try {
      msg = JSON.parse(ev.data as string) as ServerMessage;
    } catch {
      return;
    }
    if (msg.t === "welcome") {
      for (const cb of this.readyListeners) {
        cb({ selfId: msg.selfId, level: msg.level, config: msg.config });
      }
    } else if (msg.t === "snap") {
      for (const cb of this.snapListeners) cb(msg.snap);
    }
  }

  onReady(listener: (info: SessionInfo) => void): void {
    this.readyListeners.push(listener);
  }

  onSnapshot(listener: SnapshotListener): void {
    this.snapListeners.push(listener);
  }

  sendSteer(angle: number): void {
    if (this.paused) return;
    // Coalesce to one steer per outgoing flush; steering is "latest wins".
    this.pendingSteer = angle;
    this.flushSteer();
  }

  private flushSteer(): void {
    if (this.pendingSteer === null) return;
    this.send({ t: "steer", angle: this.pendingSteer });
    this.pendingSteer = null;
  }

  fire(): void {
    if (this.paused) return;
    this.send({ t: "fire" });
  }

  ray(): void {
    if (this.paused) return;
    this.send({ t: "ray" });
  }

  boost(): void {
    if (this.paused) return;
    this.send({ t: "boost" });
  }

  answer(answerId: number): void {
    if (this.paused) return;
    this.send({ t: "answer", answerId });
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  respawn(): void {
    this.send({ t: "respawn" });
  }

  quit(): void {
    this.send({ t: "quit" });
  }

  update(_dtMs: number): void {
    // Server-authoritative: nothing to step locally.
  }

  stop(): void {
    this.snapListeners = [];
    this.readyListeners = [];
    this.socket?.close();
    this.socket = null;
  }

  private send(msg: ClientMessage): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(msg));
    }
  }
}
