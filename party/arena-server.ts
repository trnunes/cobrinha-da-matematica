/**
 * arena-server.ts — the authoritative multiplayer arena, as a PartyKit server.
 *
 * One PartyKit room = one arena (backed by a Cloudflare Durable Object, so it's
 * a single stateful instance with no server to manage). It runs the SAME
 * deterministic Arena sim used offline, ticks it at a fixed rate, and sends each
 * connection only its own AOI-culled snapshot. Clients send "join"/"steer"/etc.
 *
 * Local dev:  npx partykit dev          (workerd on 127.0.0.1:1999)
 * LAN test:   npx partykit dev --host   (bind all interfaces; reach from phones)
 * Deploy:     npx partykit deploy
 */

import type * as Party from "partykit/server";

import { Arena } from "../src/core/Simulation";
import { arenaView } from "../src/net/protocol";
import type { ClientMessage } from "../src/net/protocol";
import { SNAKE_SKIN_IDS, type ChallengeKind, type LevelId, type SnakeSkinId } from "../src/core/WorldState";
import { DEFAULT_COLLISION, makeSimConfig } from "../src/game/constants";

const LEVEL: LevelId = "praticando"; // arena default (bots + speed profile)
const SERVER_ANSWER_RADIUS = 44; // device-agnostic on the server; client sizes its own sprites
// The simulation remains at 30 Hz for collision accuracy, while state is sent
// at a steady 15 Hz. The client interpolates the missing visual frames. This
// halves JSON/AOI work and follows Cloudflare's 50-100 ms batching guidance for
// high-frequency WebSocket state.
export const SERVER_SNAPSHOT_HZ = 15;

const LEVELS: LevelId[] = ["comecando", "praticando", "desafio"];
const KINDS: ChallengeKind[] = ["math", "letters", "english"];
const SKINS: readonly SnakeSkinId[] = SNAKE_SKIN_IDS;

interface Player {
  name: string;
  level: LevelId;
  kind: ChallengeKind;
  skinId: SnakeSkinId;
}

export default class ArenaServer implements Party.Server {
  // Hibernate between ticks is impossible with a live loop, so keep the JS instance warm
  // while anyone is connected; PartyKit evicts the DO once everyone leaves.
  options: Party.ServerOptions = { hibernate: false };

  private readonly config = makeSimConfig(DEFAULT_COLLISION, SERVER_ANSWER_RADIUS);
  private arena: Arena;
  private loop: ReturnType<typeof setInterval> | null = null;
  private players = new Map<string, Player>(); // per-connection age/kind, kept for respawn
  private readonly stepMs: number;
  private readonly dtSeconds: number;
  private readonly ticksPerSnapshot: number;
  private ticksSinceSnapshot = 0;

  constructor(readonly room: Party.Room) {
    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) | 0;
    this.arena = new Arena(this.config, LEVEL, seed);
    this.stepMs = 1000 / this.config.simTickHz;
    this.dtSeconds = 1 / this.config.simTickHz;
    this.ticksPerSnapshot = this.config.simTickHz / SERVER_SNAPSHOT_HZ;
    if (!Number.isInteger(this.ticksPerSnapshot)) {
      throw new Error("SERVER_SNAPSHOT_HZ must divide simTickHz evenly");
    }
  }

  onMessage(raw: string, sender: Party.Connection): void {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      return;
    }

    switch (msg.t) {
      case "join": {
        const player: Player = {
          name: sanitizeName(msg.name),
          level: LEVELS.includes(msg.level) ? msg.level : LEVEL,
          kind: KINDS.includes(msg.challengeKind) ? msg.challengeKind : "math",
          skinId: msg.skinId && SKINS.includes(msg.skinId) ? msg.skinId : "classic",
        };
        if (!this.players.has(sender.id)) {
          this.arena.addHuman(sender.id, player.name, player.level, player.kind, player.skinId);
          this.players.set(sender.id, player);
        }
        const me = this.players.get(sender.id) ?? player;
        sender.send(
          JSON.stringify({
            t: "welcome",
            selfId: sender.id,
            level: me.level,
            config: this.config,
            snapshotHz: SERVER_SNAPSHOT_HZ,
          }),
        );
        this.ensureLoop();
        break;
      }
      case "steer":
        if (Number.isFinite(msg.angle)) this.arena.setSteer(sender.id, msg.angle);
        break;
      case "fire":
        this.arena.requestFire(sender.id);
        break;
      case "ray":
        this.arena.requestRay(sender.id);
        break;
      case "boost":
        this.arena.requestBoost(sender.id);
        break;
      case "answer":
        if (Number.isFinite(msg.answerId)) this.arena.requestAnswer(sender.id, msg.answerId);
        break;
      case "respawn": {
        const me = this.players.get(sender.id);
        if (me) {
          this.arena.removeSnake(sender.id);
          this.arena.addHuman(sender.id, me.name, me.level, me.kind, me.skinId);
        }
        break;
      }
      case "quit":
        this.arena.quit(sender.id);
        break;
    }
  }

  onClose(conn: Party.Connection): void {
    this.dropConnection(conn.id);
  }

  onError(conn: Party.Connection): void {
    this.dropConnection(conn.id);
  }

  private dropConnection(id: string): void {
    this.arena.removeSnake(id);
    this.players.delete(id);
    if (this.players.size === 0) this.stopLoop();
  }

  private ensureLoop(): void {
    if (this.loop) return;
    this.loop = setInterval(() => this.tick(), this.stepMs);
  }

  private stopLoop(): void {
    if (!this.loop) return;
    clearInterval(this.loop);
    this.loop = null;
  }

  private tick(): void {
    this.arena.step(this.dtSeconds);
    this.ticksSinceSnapshot++;
    if (this.ticksSinceSnapshot < this.ticksPerSnapshot) return;
    this.ticksSinceSnapshot = 0;
    for (const conn of this.room.getConnections()) {
      if (!this.players.has(conn.id)) continue;
      const snap = arenaView(this.arena.state, conn.id, this.config.aoiRadius);
      conn.send(JSON.stringify({ t: "snap", snap }));
    }
  }
}

function sanitizeName(name: unknown): string {
  const s = typeof name === "string" ? name.trim().slice(0, 16) : "";
  return s.length > 0 ? s : "Jogador";
}
