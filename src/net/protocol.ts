/**
 * protocol.ts — the wire contract shared by client and server.
 *
 * Efficiency strategy: the server is authoritative for each snake's HEAD (x, y,
 * heading) and length; it does NOT ship the hundreds of body points. The client
 * reconstructs every body locally by accumulating head samples into a trail and
 * running the same arc-length placement the sim uses (movement.buildSegments).
 * Combined with area-of-interest (AOI) culling — only snakes/food near you are
 * sent — the per-tick payload stays small no matter how long snakes grow.
 *
 * `arenaView` projects the authoritative ArenaState into one player's ClientSnapshot.
 * Both LocalTransport (offline) and the PartyKit server use it, so the render path
 * is identical online and offline.
 */

import type {
  AnswerOrb,
  ArenaState,
  ChallengeKind,
  ChallengePhase,
  DeathDebug,
  DeathReason,
  LevelId,
  SimConfig,
  SimEvent,
  SnakeSkinId,
} from "../core/WorldState";

/** A snake as seen on the wire: head + length only; the client rebuilds the body. */
export interface NetSnake {
  id: string;
  name: string;
  isBot: boolean;
  colorIndex: number;
  /** Optional so a new client can still render snapshots from an older server. */
  skinId?: SnakeSkinId;
  alive: boolean;
  x: number;
  y: number;
  heading: number;
  length: number;
  radius: number;
  shielded: boolean; // combat-protected right now
  turboActive: boolean;
}

/** Compact orb (plain food or death-food). */
export interface NetOrb {
  id: number;
  x: number;
  y: number;
  r: number;
  c: number;
}

/** Compact bolt in flight: position + owner colour (for tint). */
export interface NetProjectile {
  id: number;
  x: number;
  y: number;
  c: number; // owner snake colorIndex
}

export interface SelfStats {
  id: string;
  score: number;
  length: number;
  streak: number;
  multiplier: number;
  correct: number;
  attempts: number;
  bestStreak: number;
  kills: number;
  shots: number; // roulette ammo, ready to fire
  rays: number; // roulette shrink-ray charges, ready to use
  mushrooms: number; // roulette turbo mushrooms, ready to use
  mushroomTurboTimer: number;
  alive: boolean;
  deathReason: DeathReason | null;
  deathDebug: DeathDebug | null;
}

export interface ChallengeView {
  phase: ChallengePhase;
  kind: ChallengeKind;
  text: string | null; // math question, or the word in letters mode
  emoji: string | null; // letters mode: the picture
  answerLabel: string | null; // the correct answer as shown ("5" or "A")
  timer: number;
  timeout: number;
}

export interface LeaderRow {
  id: string;
  name: string;
  length: number;
  score: number;
  isBot: boolean;
  isSelf: boolean;
  rank: number; // 1-based position among ALL snakes by length
}

/** Everything one client needs to render its view of the arena for one tick. */
export interface ClientSnapshot {
  selfId: string;
  tick: number;
  worldWidth: number;
  worldHeight: number;
  me: SelfStats | null;
  challenge: ChallengeView;
  answers: AnswerOrb[]; // this player's own answer ring
  snakes: NetSnake[]; // self + AOI-visible others (head only)
  food: NetOrb[]; // AOI-visible plain food
  deathFood: NetOrb[]; // AOI-visible death-food
  projectiles: NetProjectile[]; // AOI-visible bolts in flight
  events: SimEvent[]; // global + nearby events, for FX
  leaderboard: LeaderRow[];
}

// ── messages ──────────────────────────────────────────────────────────────────

export type ClientMessage =
  | { t: "join"; name: string; level: LevelId; challengeKind: ChallengeKind; skinId?: SnakeSkinId }
  | { t: "steer"; angle: number }
  | { t: "fire" }
  | { t: "ray" }
  | { t: "boost" }
  | { t: "answer"; answerId: number }
  | { t: "respawn" }
  | { t: "quit" };

export type ServerMessage =
  | { t: "welcome"; selfId: string; level: LevelId; config: SimConfig; snapshotHz?: number }
  | { t: "snap"; snap: ClientSnapshot };

// ── projection ──────────────────────────────────────────────────────────────────

const LEADERBOARD_SIZE = 8;

function near(x: number, y: number, cx: number, cy: number, r2: number): boolean {
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r2;
}

/**
 * Build one player's snapshot from the authoritative arena. `viewRadius` is the
 * AOI radius around the player's head (offline passes a generous value; the
 * server uses config.aoiRadius).
 */
export function arenaView(
  arena: ArenaState,
  selfId: string,
  viewRadius: number,
): ClientSnapshot {
  const self = arena.snakes.find((s) => s.id === selfId) ?? null;
  const cx = self ? self.headX : arena.config.worldWidth / 2;
  const cy = self ? self.headY : arena.config.worldHeight / 2;
  const r2 = viewRadius * viewRadius;

  const snakes: NetSnake[] = [];
  for (const s of arena.snakes) {
    if (s !== self && !near(s.headX, s.headY, cx, cy, r2)) continue;
    snakes.push({
      id: s.id,
      name: s.name,
      isBot: s.isBot,
      colorIndex: s.colorIndex,
      skinId: s.skinId,
      alive: s.alive,
      x: s.headX,
      y: s.headY,
      heading: s.heading,
      length: s.segmentCount,
      radius: s.snakeRadius,
      shielded: s.spawnGrace > 0 || s.challengeShield > 0,
      turboActive: s.mushroomTurboTimer > 0,
    });
  }

  const food: NetOrb[] = [];
  for (const o of arena.food) {
    if (near(o.x, o.y, cx, cy, r2)) food.push({ id: o.id, x: o.x, y: o.y, r: o.radius, c: o.colorIndex });
  }
  const deathFood: NetOrb[] = [];
  for (const o of arena.deathFood) {
    if (near(o.x, o.y, cx, cy, r2)) {
      deathFood.push({ id: o.id, x: o.x, y: o.y, r: o.radius, c: o.colorIndex });
    }
  }

  const projectiles: NetProjectile[] = [];
  for (const p of arena.projectiles) {
    if (!near(p.x, p.y, cx, cy, r2)) continue;
    const owner = arena.snakes.find((s) => s.id === p.ownerId);
    projectiles.push({ id: p.id, x: p.x, y: p.y, c: owner?.colorIndex ?? 0 });
  }

  // Events: keep global (coordless) ones and those about self or near the view.
  const events: SimEvent[] = [];
  for (const e of arena.events) {
    if ("x" in e) {
      const isSelf = "id" in e && e.id === selfId;
      const isSelfKill =
        e.type === "kill" && (e.killerId === selfId || e.victimId === selfId);
      const isSelfShot =
        e.type === "shotHit" && (e.shooterId === selfId || e.victimId === selfId);
      const isSelfBlockedShot =
        e.type === "shotBlocked" && (e.shooterId === selfId || e.victimId === selfId);
      const isSelfRay =
        (e.type === "rayHit" || e.type === "rayBlocked") &&
        (e.shooterId === selfId || e.victimId === selfId);
      if (isSelf || isSelfKill || isSelfShot || isSelfBlockedShot || isSelfRay || near(e.x, e.y, cx, cy, r2)) {
        events.push(e);
      }
    } else if (!("id" in e) || e.id === selfId) {
      // Coordless events (e.g. this snake's challengeStart/expire) go only to it.
      events.push(e);
    }
  }

  // Rank ALL snakes by length, then show the top N plus every human (so players
  // always see themselves and each other, even when bots are longer). Tie-break
  // on id for a stable order.
  const ranked = arena.snakes
    .slice()
    .sort((a, b) => b.segmentCount - a.segmentCount || (a.id < b.id ? -1 : 1));
  const leaderboard: LeaderRow[] = ranked
    .map((s, i) => ({ s, rank: i + 1 }))
    .filter(({ s, rank }) => rank <= LEADERBOARD_SIZE || !s.isBot)
    .map(({ s, rank }) => ({
      id: s.id,
      name: s.name,
      length: s.segmentCount,
      score: s.score,
      isBot: s.isBot,
      isSelf: s.id === selfId,
      rank,
    }));

  return {
    selfId,
    tick: arena.tick,
    worldWidth: arena.config.worldWidth,
    worldHeight: arena.config.worldHeight,
    me: self
      ? {
          id: self.id,
          score: self.score,
          length: self.segmentCount,
          streak: self.streak,
          multiplier: self.multiplier,
          correct: self.correct,
          attempts: self.attempts,
          bestStreak: self.bestStreak,
          kills: self.kills,
          shots: self.shots,
          rays: self.rays,
          mushrooms: self.mushrooms,
          mushroomTurboTimer: self.mushroomTurboTimer,
          alive: self.alive,
          deathReason: self.deathReason,
          deathDebug: self.deathDebug,
        }
      : null,
    challenge: {
      phase: self?.challengePhase ?? "idle",
      kind: self?.challengeKind ?? "math",
      text: self?.challenge?.text ?? null,
      emoji: self?.challenge?.emoji ?? null,
      answerLabel: self?.challenge?.answerLabel ?? null,
      timer: self?.challengeTimer ?? 0,
      timeout: arena.config.challengeTimeoutSeconds,
    },
    answers: self ? self.answers.map((a) => ({ ...a })) : [],
    snakes,
    food,
    deathFood,
    projectiles,
    events,
    leaderboard,
  };
}
