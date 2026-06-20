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
import type { LevelId } from "../src/core/WorldState";
import { DEFAULT_COLLISION, makeSimConfig } from "../src/game/constants";

const LEVEL: LevelId = "praticando";
const SERVER_ANSWER_RADIUS = 44; // device-agnostic on the server; client sizes its own sprites

export default class ArenaServer implements Party.Server {
  // Hibernate between ticks is impossible with a live loop, so keep the JS instance warm
  // while anyone is connected; PartyKit evicts the DO once everyone leaves.
  options: Party.ServerOptions = { hibernate: false };

  private readonly config = makeSimConfig(DEFAULT_COLLISION, SERVER_ANSWER_RADIUS);
  private arena: Arena;
  private loop: ReturnType<typeof setInterval> | null = null;
  private joined = new Set<string>();
  private readonly stepMs: number;
  private readonly dtSeconds: number;

  constructor(readonly room: Party.Room) {
    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) | 0;
    this.arena = new Arena(this.config, LEVEL, seed);
    this.stepMs = 1000 / this.config.simTickHz;
    this.dtSeconds = 1 / this.config.simTickHz;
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
        if (!this.joined.has(sender.id)) {
          this.arena.addHuman(sender.id, sanitizeName(msg.name));
          this.joined.add(sender.id);
        }
        sender.send(
          JSON.stringify({ t: "welcome", selfId: sender.id, level: LEVEL, config: this.config }),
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
      case "respawn":
        this.arena.removeSnake(sender.id);
        this.arena.addHuman(sender.id, displayName(this.arena, sender.id));
        break;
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
    this.joined.delete(id);
    if (this.joined.size === 0) this.stopLoop();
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
    for (const conn of this.room.getConnections()) {
      if (!this.joined.has(conn.id)) continue;
      const snap = arenaView(this.arena.state, conn.id, this.config.aoiRadius);
      conn.send(JSON.stringify({ t: "snap", snap }));
    }
  }
}

function sanitizeName(name: unknown): string {
  const s = typeof name === "string" ? name.trim().slice(0, 16) : "";
  return s.length > 0 ? s : "Jogador";
}

function displayName(arena: Arena, id: string): string {
  return arena.state.snakes.find((s) => s.id === id)?.name ?? "Jogador";
}
