/**
 * Simulation — authoritative, headless arena core (PRD §7.1).
 *
 *   stepArena(arena, dtSeconds, steers) advances an ArenaState by one tick.
 *
 * Many snakes (human + bot) share one big world: roam, eat food to grow, answer a
 * shared periodic math challenge for a boost, and kill each other on contact
 * (head→body kills the body's owner; head→head, the longer survives). Dead snakes
 * scatter into death-food. Pure TypeScript, deterministic, NO Phaser / NO DOM.
 */

import { Rng } from "./rng";
import type { SteerInputs, FireInputs } from "./commands";
import type {
  ArenaState,
  ChallengeKind,
  DeathReason,
  LevelId,
  Projectile,
  SimConfig,
  SnakeState,
} from "./WorldState";
import { advanceSnake, pushTrail, recomputeSegments, seedTrail } from "./rules/movement";
import {
  findEatenAnswer,
  findEatenDeathFood,
  findEatenOrb,
  handleWalls,
  isSelfHit,
  projectileHitsSnake,
  resolveSnakeCollisions,
} from "./rules/collision";
import { ensureFood, scatterDeathFood } from "./rules/spawning";
import { resolveAnswer, updateSnakeChallenge } from "./rules/challenge";
import { updateBots } from "./rules/bots";

const SNAKE_COLORS = 8; // render maps colorIndex → palette; keep in sync loosely
const DEATH_FOOD_CAP = 800; // drop oldest death-food beyond this to bound memory
const BOT_NAMES = [
  "Zé", "Boptota", "Nina", "Pingo", "Lola", "Bolt", "Maya", "Tito",
  "Fiona", "Cacau", "Pixel", "Juju", "Rex", "Mel", "Dado", "Kiko",
];

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createArena(config: SimConfig, level: LevelId, seed: number): ArenaState {
  const rng = new Rng(seed);
  const arena: ArenaState = {
    config,
    level,
    snakes: [],
    food: [],
    deathFood: [],
    projectiles: [],
    nextOrbId: 1,
    botSeq: 0,
    elapsed: 0,
    tick: 0,
    rngState: rng.state,
    events: [],
  };
  ensureFood(arena, rng);
  manageBots(arena, rng);
  arena.rngState = rng.state;
  return arena;
}

type Spawn = { x: number; y: number; heading: number };

/** Distance from (x,y) to the nearest living head, squared (Infinity if none). */
function nearestHeadDist2(arena: ArenaState, x: number, y: number): number {
  let min = Infinity;
  for (const s of arena.snakes) {
    if (!s.alive) continue;
    const dx = x - s.headX;
    const dy = y - s.headY;
    min = Math.min(min, dx * dx + dy * dy);
  }
  return min;
}

/** Pick a spawn point anywhere in the world with a clear-ish neighbourhood (bots). */
function randomSpawn(arena: ArenaState, rng: Rng): Spawn {
  const cfg = arena.config;
  const margin = 220;
  let x = cfg.worldWidth / 2;
  let y = cfg.worldHeight / 2;
  for (let attempt = 0; attempt < 16; attempt++) {
    x = rng.float(margin, cfg.worldWidth - margin);
    y = rng.float(margin, cfg.worldHeight - margin);
    if (nearestHeadDist2(arena, x, y) >= 300 * 300) break;
  }
  return { x, y, heading: rng.float(-Math.PI, Math.PI) };
}

/**
 * Humans spawn *near each other* so friends land in the same neighbourhood and
 * can see one another immediately (the world is far larger than the view). The
 * first human spawns near the world centre; later humans spawn in a ring around
 * an existing human — close enough to share an AOI, far enough to avoid an
 * instant collision.
 */
function humanSpawn(arena: ArenaState, rng: Rng): Spawn {
  const cfg = arena.config;
  const margin = 220;
  const humans = arena.snakes.filter((s) => s.alive && !s.isBot);
  const anchor = humans.length > 0 ? humans[Math.floor(rng.next() * humans.length)] : null;
  const cx = anchor ? anchor.headX : cfg.worldWidth / 2;
  const cy = anchor ? anchor.headY : cfg.worldHeight / 2;
  const minR = anchor ? 200 : 0;
  const maxR = anchor ? 360 : 420;

  let x = cx;
  let y = cy;
  for (let attempt = 0; attempt < 24; attempt++) {
    const ang = rng.float(-Math.PI, Math.PI);
    const r = rng.float(minR, maxR);
    x = Math.max(margin, Math.min(cfg.worldWidth - margin, cx + Math.cos(ang) * r));
    y = Math.max(margin, Math.min(cfg.worldHeight - margin, cy + Math.sin(ang) * r));
    if (nearestHeadDist2(arena, x, y) >= 180 * 180) break;
  }
  return { x, y, heading: rng.float(-Math.PI, Math.PI) };
}

export function createSnake(
  arena: ArenaState,
  opts: {
    id: string;
    name: string;
    isBot: boolean;
    level?: LevelId;
    challengeKind?: ChallengeKind;
  },
  rng: Rng,
): SnakeState {
  const cfg = arena.config;
  const level = opts.level ?? arena.level;
  const challengeKind = opts.challengeKind ?? cfg.challengeKind;
  const speeds = cfg.speeds[level];
  const spawn = opts.isBot ? randomSpawn(arena, rng) : humanSpawn(arena, rng);

  const snake: SnakeState = {
    id: opts.id,
    name: opts.name,
    isBot: opts.isBot,
    colorIndex: hashId(opts.id) % SNAKE_COLORS,
    headX: spawn.x,
    headY: spawn.y,
    heading: spawn.heading,
    targetHeading: spawn.heading,
    speed: speeds.base,
    maxSpeed: speeds.max,
    snakeRadius: cfg.snakeRadius,
    segmentCount: cfg.startSegments,
    trail: [],
    segments: [],
    alive: true,
    deathReason: null,
    spawnGrace: cfg.spawnGraceSeconds,
    shots: 0,
    score: 0,
    streak: 0,
    bestStreak: 0,
    multiplier: 1,
    correct: 0,
    attempts: 0,
    kills: 0,
    level,
    challengeKind,
    challenge: null,
    challengePhase: "idle",
    challengeTimer: cfg.challengeFirstDelaySeconds,
    answers: [],
    answered: true,
    botTimer: rng.float(0, 1.5),
    botWanderHeading: spawn.heading,
  };
  seedTrail(snake, cfg);
  recomputeSegments(snake, cfg);
  return snake;
}

/** Add a human player (with its own age-appropriate challenge) and rebalance bots. */
export function addHuman(
  arena: ArenaState,
  id: string,
  name: string,
  level: LevelId = arena.level,
  challengeKind: ChallengeKind = arena.config.challengeKind,
): SnakeState {
  const rng = new Rng(arena.rngState);
  const snake = createSnake(arena, { id, name, isBot: false, level, challengeKind }, rng);
  arena.snakes.push(snake);
  manageBots(arena, rng);
  arena.rngState = rng.state;
  return snake;
}

export function removeSnake(arena: ArenaState, id: string): void {
  const i = arena.snakes.findIndex((s) => s.id === id);
  if (i >= 0) arena.snakes.splice(i, 1);
}

function die(arena: ArenaState, snake: SnakeState, reason: DeathReason, rng: Rng): void {
  if (!snake.alive) return;
  snake.alive = false;
  snake.deathReason = reason;
  scatterDeathFood(arena, snake, rng);
  arena.events.push({ type: "dead", id: snake.id, reason, x: snake.headX, y: snake.headY });
}

/** Spend one shot: launch a bolt from the head along the snake's heading. */
function fireShot(arena: ArenaState, snake: SnakeState): void {
  if (!snake.alive || snake.shots <= 0) return;
  const cfg = arena.config;
  snake.shots--;
  const dirX = Math.cos(snake.heading);
  const dirY = Math.sin(snake.heading);
  const offset = snake.snakeRadius + cfg.projectileRadius + 2; // clear of own head
  arena.projectiles.push({
    id: arena.nextOrbId++,
    ownerId: snake.id,
    x: snake.headX + dirX * offset,
    y: snake.headY + dirY * offset,
    vx: dirX * cfg.projectileSpeed,
    vy: dirY * cfg.projectileSpeed,
    radius: cfg.projectileRadius,
    ttl: cfg.projectileRangeSeconds,
  });
  arena.events.push({
    type: "fire",
    id: snake.id,
    x: snake.headX,
    y: snake.headY,
    heading: snake.heading,
  });
}

/**
 * Advance every bolt, expire it on lifetime/leaving the world, and kill the first
 * snake it hits (never its owner, never a spawn-protected snake). The owner gets
 * the kill credit; the victim dies like any other death (scatters death-food).
 */
function updateProjectiles(arena: ArenaState, dt: number, rng: Rng): void {
  const cfg = arena.config;
  const live: Projectile[] = [];
  for (const p of arena.projectiles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.ttl -= dt;
    if (p.ttl <= 0 || p.x < 0 || p.y < 0 || p.x > cfg.worldWidth || p.y > cfg.worldHeight) {
      continue; // fizzled
    }

    let hit = false;
    for (const s of arena.snakes) {
      if (!s.alive || s.id === p.ownerId || s.spawnGrace > 0) continue;
      if (!projectileHitsSnake(p, s, cfg)) continue;
      const owner = arena.snakes.find((o) => o.id === p.ownerId);
      if (owner && owner.alive) owner.kills++;
      arena.events.push({ type: "shotHit", shooterId: p.ownerId, victimId: s.id, x: p.x, y: p.y });
      die(arena, s, "shot", rng);
      hit = true;
      break;
    }
    if (!hit) live.push(p);
  }
  arena.projectiles = live;
}

/** Force one snake's run to end (e.g. a human tapped "Terminar"). */
export function quitSnake(arena: ArenaState, id: string): void {
  const snake = arena.snakes.find((s) => s.id === id);
  if (!snake || !snake.alive) return;
  const rng = new Rng(arena.rngState);
  die(arena, snake, "quit", rng);
  arena.rngState = rng.state;
}

/** Spawn/trim bots so there are ~botTarget snakes alive (bots yield to humans). */
function manageBots(arena: ArenaState, rng: Rng): void {
  const cfg = arena.config;
  const alive = arena.snakes.filter((s) => s.alive);
  const humans = alive.filter((s) => !s.isBot).length;
  const desiredBots = Math.max(0, Math.min(cfg.botTarget - humans, cfg.maxSnakes - humans));
  let aliveBots = alive.filter((s) => s.isBot);

  while (aliveBots.length < desiredBots && arena.snakes.length < cfg.maxSnakes) {
    const seq = arena.botSeq++;
    const name = BOT_NAMES[seq % BOT_NAMES.length];
    const bot = createSnake(arena, { id: `bot-${seq}`, name, isBot: true }, rng);
    arena.snakes.push(bot);
    aliveBots.push(bot);
  }

  // Trim surplus bots: drop the ones farthest from any human (off everyone's screen).
  if (aliveBots.length > desiredBots) {
    const humanSnakes = alive.filter((s) => !s.isBot);
    const farness = (b: SnakeState): number => {
      if (humanSnakes.length === 0) return 0;
      let min = Infinity;
      for (const h of humanSnakes) {
        const dx = b.headX - h.headX;
        const dy = b.headY - h.headY;
        min = Math.min(min, dx * dx + dy * dy);
      }
      return min;
    };
    aliveBots.sort((a, b) => farness(b) - farness(a));
    const toRemove = aliveBots.slice(0, aliveBots.length - desiredBots);
    for (const b of toRemove) removeSnake(arena, b.id);
  }
}

export function stepArena(
  arena: ArenaState,
  dt: number,
  steers: SteerInputs,
  fires: FireInputs = new Set(),
): void {
  arena.events = [];
  const rng = new Rng(arena.rngState);

  // 1. Decisions: bots choose headings, humans supply theirs.
  updateBots(arena, dt, rng);
  for (const id in steers) {
    const snake = arena.snakes.find((s) => s.id === id);
    if (snake && snake.alive) snake.targetHeading = steers[id];
  }

  const cfg = arena.config;

  // 1b. Fire intents: spend a shot (if any) and launch a bolt along the heading.
  for (const id of fires) {
    const snake = arena.snakes.find((s) => s.id === id);
    if (snake) fireShot(arena, snake);
  }

  // 2. Move every living snake; resolve walls + self-collision per snake.
  for (const snake of arena.snakes) {
    if (!snake.alive) continue;
    if (snake.spawnGrace > 0) snake.spawnGrace = Math.max(0, snake.spawnGrace - dt);
    advanceSnake(snake, cfg, dt);
    const wallDied = handleWalls(snake, cfg);
    pushTrail(snake, cfg);
    recomputeSegments(snake, cfg);
    if (wallDied) die(arena, snake, "wall", rng);
    else if (isSelfHit(snake, cfg)) die(arena, snake, "self", rng);
  }

  // 3. Snake-vs-snake. No eating: the snake that rams another dies (head→head,
  //    both). Spawn-protected snakes can't die from a collision either, so a
  //    just-spawned snake has a moment of safety.
  for (const kill of resolveSnakeCollisions(arena)) {
    if (kill.victim.spawnGrace > 0) continue;
    die(arena, kill.victim, "snake", rng);
  }

  // 3b. Bolts: advance, expire, and resolve shot kills.
  updateProjectiles(arena, dt, rng);

  // 4. Eating: plain food, death-food, and (during a challenge) answer orbs.
  for (const snake of arena.snakes) {
    if (!snake.alive) continue;

    const orbIdx = findEatenOrb(snake, arena.food);
    if (orbIdx >= 0) {
      const orb = arena.food[orbIdx];
      arena.food.splice(orbIdx, 1);
      snake.segmentCount += cfg.foodGrowth;
      snake.score += cfg.foodScore;
      arena.events.push({ type: "food", id: snake.id, x: orb.x, y: orb.y });
      ensureFood(arena, rng);
    }

    const deathIdx = findEatenDeathFood(snake, arena.deathFood);
    if (deathIdx >= 0) {
      const orb = arena.deathFood[deathIdx];
      arena.deathFood.splice(deathIdx, 1);
      snake.segmentCount += orb.growth;
      snake.score += cfg.deathFoodScore;
      arena.events.push({ type: "food", id: snake.id, x: orb.x, y: orb.y });
    }

    if (snake.challengePhase === "active" && !snake.answered) {
      const ansIdx = findEatenAnswer(snake);
      if (ansIdx >= 0) resolveAnswer(arena, snake, ansIdx);
    }
  }

  // 5. Per-snake challenge clocks (each player on their own age-appropriate cadence).
  for (const snake of arena.snakes) {
    if (snake.alive) updateSnakeChallenge(arena, snake, dt, rng);
  }

  // 6. Housekeeping: drop dead bots, bound death-food, backfill population.
  for (let i = arena.snakes.length - 1; i >= 0; i--) {
    const s = arena.snakes[i];
    if (s.isBot && !s.alive) arena.snakes.splice(i, 1);
  }
  if (arena.deathFood.length > DEATH_FOOD_CAP) {
    arena.deathFood.splice(0, arena.deathFood.length - DEATH_FOOD_CAP);
  }
  manageBots(arena, rng);

  arena.elapsed += dt;
  arena.rngState = rng.state;
  arena.tick++;
}

/**
 * Arena — thin stateful wrapper over the pure functions. Holds the latest steer
 * per snake (persisted across ticks until changed) so the server/local transport
 * just funnels input in and reads snapshots out.
 */
export class Arena {
  state: ArenaState;
  private steers: SteerInputs = {};
  private fires = new Set<string>(); // snake ids that requested a shot this tick

  constructor(config: SimConfig, level: LevelId, seed: number) {
    this.state = createArena(config, level, seed);
  }

  addHuman(id: string, name: string, level?: LevelId, challengeKind?: ChallengeKind): SnakeState {
    return addHuman(this.state, id, name, level, challengeKind);
  }

  removeSnake(id: string): void {
    removeSnake(this.state, id);
    delete this.steers[id];
    this.fires.delete(id);
  }

  setSteer(id: string, angle: number): void {
    this.steers[id] = angle;
  }

  /** Queue a shot for the next step (edge-triggered: one press = one bolt). */
  requestFire(id: string): void {
    this.fires.add(id);
  }

  quit(id: string): void {
    quitSnake(this.state, id);
  }

  step(dt: number): void {
    stepArena(this.state, dt, this.steers, this.fires);
    this.fires.clear();
  }

  snapshot(): ArenaState {
    return structuredClone(this.state);
  }
}
