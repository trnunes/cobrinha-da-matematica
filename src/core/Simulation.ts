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
import type { AnswerInputs, BoostInputs, FireInputs, RayInputs, SteerInputs } from "./commands";
import type {
  ArenaState,
  ChallengeKind,
  DeathDebug,
  DeathDebugProjectile,
  DeathDebugSnake,
  DeathReason,
  LevelId,
  Projectile,
  RewardItem,
  SimConfig,
  SnakeSkinId,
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
import { ensureFood, scatterDeathFood, scatterShotLossFood } from "./rules/spawning";
import { resolveAnswer, updateSnakeChallenge } from "./rules/challenge";
import { updateBots } from "./rules/bots";

const SNAKE_COLORS = 8; // render maps colorIndex → palette; keep in sync loosely
const DEATH_FOOD_CAP = 800; // drop oldest death-food beyond this to bound memory
const SPAWN_RECHECK_SECONDS = 0.25;
const SPAWN_MARGIN = 220;
const BOT_SPAWN_SAFE_DISTANCE = 360;
const HUMAN_SPAWN_SAFE_DISTANCE = 520;
const SPAWN_RELEASE_CLEARANCE = 220;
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

function minPointToSnakeDist2(x: number, y: number, snake: SnakeState, sampleStep = 1): number {
  let min = Infinity;
  const dx = x - snake.headX;
  const dy = y - snake.headY;
  min = Math.min(min, dx * dx + dy * dy);
  for (let i = 1; i < snake.segments.length; i += sampleStep) {
    const seg = snake.segments[i];
    const sx = x - seg.x;
    const sy = y - seg.y;
    min = Math.min(min, sx * sx + sy * sy);
  }
  return min;
}

/** Distance from (x,y) to the nearest living head/body segment, squared. */
function nearestSnakeDist2(arena: ArenaState, x: number, y: number, ignoreId: string | null = null): number {
  let min = Infinity;
  for (const s of arena.snakes) {
    if (!s.alive || s.id === ignoreId) continue;
    const step = Math.max(1, Math.floor(s.segments.length / 36));
    min = Math.min(min, minPointToSnakeDist2(x, y, s, step));
  }
  return min;
}

function spawnClearanceDist2(arena: ArenaState, x: number, y: number, heading: number): number {
  const cfg = arena.config;
  let min = Infinity;
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  for (let i = 0; i < cfg.startSegments; i++) {
    const px = x - cos * cfg.segmentSpacing * i;
    const py = y - sin * cfg.segmentSpacing * i;
    min = Math.min(min, nearestSnakeDist2(arena, px, py));
  }
  return min;
}

function currentSpawnClearanceDist2(arena: ArenaState, snake: SnakeState): number {
  let min = Infinity;
  for (const seg of snake.segments) {
    min = Math.min(min, nearestSnakeDist2(arena, seg.x, seg.y, snake.id));
  }
  return min;
}

function hasSpawnClearance(arena: ArenaState, snake: SnakeState): boolean {
  return currentSpawnClearanceDist2(arena, snake) > SPAWN_RELEASE_CLEARANCE * SPAWN_RELEASE_CLEARANCE;
}

function updateSpawnGrace(arena: ArenaState, snake: SnakeState, dt: number): void {
  if (snake.spawnGrace <= 0) return;
  snake.spawnGrace = Math.max(0, snake.spawnGrace - dt);
  if (snake.spawnGrace === 0 && !hasSpawnClearance(arena, snake)) {
    snake.spawnGrace = SPAWN_RECHECK_SECONDS;
  }
}

/** Pick a spawn point anywhere in the world with a clear-ish neighbourhood (bots). */
function randomSpawn(
  arena: ArenaState,
  rng: Rng,
  safeDistance = BOT_SPAWN_SAFE_DISTANCE,
  attempts = 64,
): Spawn {
  const cfg = arena.config;
  let best: { x: number; y: number; heading: number; d2: number } | null = null;
  const targetD2 = safeDistance * safeDistance;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const candidate = {
      x: rng.float(SPAWN_MARGIN, cfg.worldWidth - SPAWN_MARGIN),
      y: rng.float(SPAWN_MARGIN, cfg.worldHeight - SPAWN_MARGIN),
      heading: rng.float(-Math.PI, Math.PI),
      d2: 0,
    };
    candidate.d2 = spawnClearanceDist2(arena, candidate.x, candidate.y, candidate.heading);
    if (!best || candidate.d2 > best.d2) best = candidate;
    if (candidate.d2 >= targetD2) break;
  }
  if (!best) {
    best = { x: cfg.worldWidth / 2, y: cfg.worldHeight / 2, heading: rng.float(-Math.PI, Math.PI), d2: Infinity };
  }
  return { x: best.x, y: best.y, heading: best.heading };
}

/**
 * Humans prefer to spawn close enough to share the same AOI, but only if the
 * whole initial body has a safe corridor. If that neighbourhood is crowded, fall
 * back to the clearest global spot so existing players are not surprised by a
 * new body appearing in their path.
 */
function humanSpawn(arena: ArenaState, rng: Rng): Spawn {
  const cfg = arena.config;
  const humans = arena.snakes.filter((s) => s.alive && !s.isBot);
  const anchor = humans.length > 0 ? humans[Math.floor(rng.next() * humans.length)] : null;
  const cx = anchor ? anchor.headX : cfg.worldWidth / 2;
  const cy = anchor ? anchor.headY : cfg.worldHeight / 2;
  const minR = anchor ? HUMAN_SPAWN_SAFE_DISTANCE : 0;
  const maxR = anchor ? 840 : 520;

  let best: { x: number; y: number; heading: number; d2: number } | null = null;
  const targetD2 = HUMAN_SPAWN_SAFE_DISTANCE * HUMAN_SPAWN_SAFE_DISTANCE;
  for (let attempt = 0; attempt < 64; attempt++) {
    const ang = rng.float(-Math.PI, Math.PI);
    const r = rng.float(minR, maxR);
    const candidate = {
      x: Math.max(SPAWN_MARGIN, Math.min(cfg.worldWidth - SPAWN_MARGIN, cx + Math.cos(ang) * r)),
      y: Math.max(SPAWN_MARGIN, Math.min(cfg.worldHeight - SPAWN_MARGIN, cy + Math.sin(ang) * r)),
      heading: rng.float(-Math.PI, Math.PI),
      d2: 0,
    };
    candidate.d2 = spawnClearanceDist2(arena, candidate.x, candidate.y, candidate.heading);
    if (!best || candidate.d2 > best.d2) best = candidate;
    if (candidate.d2 >= targetD2) break;
  }

  if (!best || best.d2 < targetD2) {
    const global = randomSpawn(arena, rng, HUMAN_SPAWN_SAFE_DISTANCE, 128);
    const globalD2 = spawnClearanceDist2(arena, global.x, global.y, global.heading);
    if (!best || globalD2 > best.d2) {
      best = { ...global, d2: globalD2 };
    }
  }

  if (!best) {
    best = { x: cx, y: cy, heading: rng.float(-Math.PI, Math.PI), d2: Infinity };
  }
  return { x: best.x, y: best.y, heading: best.heading };
}

export function createSnake(
  arena: ArenaState,
  opts: {
    id: string;
    name: string;
    isBot: boolean;
    level?: LevelId;
    challengeKind?: ChallengeKind;
    skinId?: SnakeSkinId;
  },
  rng: Rng,
): SnakeState {
  const cfg = arena.config;
  const level = opts.level ?? arena.level;
  const challengeKind = opts.challengeKind ?? cfg.challengeKind;
  const skinId = opts.skinId ?? "classic";
  const speeds = cfg.speeds[level];
  const spawn = opts.isBot ? randomSpawn(arena, rng) : humanSpawn(arena, rng);

  const snake: SnakeState = {
    id: opts.id,
    name: opts.name,
    isBot: opts.isBot,
    colorIndex: skinId === "orange" ? 4 : skinId === "green" ? 0 : hashId(opts.id) % SNAKE_COLORS,
    skinId,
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
    deathDebug: null,
    spawnGrace: cfg.spawnGraceSeconds,
    challengeShield: 0,
    shots: 0,
    rays: 0,
    mushrooms: 0,
    rayShrinkTimer: 0,
    rayRestoreSegments: null,
    raySpeedMultiplier: 1,
    mushroomTurboTimer: 0,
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
    pendingItemRolls: [],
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
  skinId: SnakeSkinId = "classic",
): SnakeState {
  const rng = new Rng(arena.rngState);
  const snake = createSnake(arena, { id, name, isBot: false, level, challengeKind, skinId }, rng);
  arena.snakes.push(snake);
  manageBots(arena, rng);
  arena.rngState = rng.state;
  return snake;
}

export function removeSnake(arena: ArenaState, id: string): void {
  const i = arena.snakes.findIndex((s) => s.id === id);
  if (i >= 0) arena.snakes.splice(i, 1);
}

function buildDeathDebug(arena: ArenaState, snake: SnakeState, reason: DeathReason): DeathDebug {
  const cfg = arena.config;
  const wall = {
    left: snake.headX - snake.snakeRadius,
    right: cfg.worldWidth - snake.snakeRadius - snake.headX,
    top: snake.headY - snake.snakeRadius,
    bottom: cfg.worldHeight - snake.snakeRadius - snake.headY,
    nearest: 0,
  };
  wall.nearest = Math.min(wall.left, wall.right, wall.top, wall.bottom);

  return {
    reason,
    tick: arena.tick,
    x: snake.headX,
    y: snake.headY,
    heading: snake.heading,
    speed: effectiveSpeed(arena, snake),
    length: snake.segmentCount,
    wall,
    nearestSnake: nearestSnakeDebug(arena, snake),
    nearestProjectile: nearestProjectileDebug(arena, snake),
  };
}

function effectiveSpeed(arena: ArenaState, snake: SnakeState): number {
  const turbo = snake.mushroomTurboTimer > 0 ? arena.config.mushroomTurboSpeedMultiplier : 1;
  return snake.speed * snake.raySpeedMultiplier * turbo;
}

function nearestSnakeDebug(arena: ArenaState, snake: SnakeState): DeathDebugSnake | null {
  let best: { distance: number; debug: DeathDebugSnake } | null = null;

  for (const other of arena.snakes) {
    if (other === snake || !other.alive) continue;

    const headDistance = Math.hypot(other.headX - snake.headX, other.headY - snake.headY);
    let nearestBodySegmentIndex: number | null = null;
    let nearestBodySegmentDistance: number | null = null;
    let nearestBodySegment = null;

    for (let i = 1; i < other.segments.length; i++) {
      const seg = other.segments[i];
      const d = Math.hypot(seg.x - snake.headX, seg.y - snake.headY);
      if (nearestBodySegmentDistance === null || d < nearestBodySegmentDistance) {
        nearestBodySegmentDistance = d;
        nearestBodySegmentIndex = i;
        nearestBodySegment = { x: seg.x, y: seg.y };
      }
    }

    const touchDistance = snake.snakeRadius + other.snakeRadius;
    const bodyDistance = nearestBodySegmentDistance ?? Infinity;
    const distance = Math.min(headDistance, bodyDistance);
    const debug: DeathDebugSnake = {
      id: other.id,
      name: other.name,
      isBot: other.isBot,
      length: other.segmentCount,
      shielded: isProtected(other),
      headDistance,
      nearestBodySegmentIndex,
      nearestBodySegmentDistance,
      nearestBodySegment,
      overlapMargin: nearestBodySegmentDistance === null ? null : touchDistance - nearestBodySegmentDistance,
    };

    if (!best || distance < best.distance) best = { distance, debug };
  }

  return best?.debug ?? null;
}

function nearestProjectileDebug(arena: ArenaState, snake: SnakeState): DeathDebugProjectile | null {
  let best: DeathDebugProjectile | null = null;
  let bestDistance = Infinity;

  for (const p of arena.projectiles) {
    if (p.ownerId === snake.id) continue;
    const distance = Math.hypot(p.x - snake.headX, p.y - snake.headY);
    if (distance >= bestDistance) continue;
    bestDistance = distance;
    best = {
      id: p.id,
      ownerId: p.ownerId,
      x: p.x,
      y: p.y,
      distance,
      overlapMargin: p.radius + snake.snakeRadius - distance,
      ttl: p.ttl,
    };
  }

  return best;
}

function die(arena: ArenaState, snake: SnakeState, reason: DeathReason, rng: Rng): void {
  if (!snake.alive) return;
  const debug = buildDeathDebug(arena, snake, reason);
  snake.alive = false;
  snake.deathReason = reason;
  snake.deathDebug = debug;
  snake.rayShrinkTimer = 0;
  snake.rayRestoreSegments = null;
  snake.raySpeedMultiplier = 1;
  snake.mushroomTurboTimer = 0;
  snake.pendingItemRolls = [];
  scatterDeathFood(arena, snake, rng);
  arena.events.push({ type: "dead", id: snake.id, reason, x: snake.headX, y: snake.headY, debug });
}

function isProtected(snake: SnakeState): boolean {
  return snake.spawnGrace > 0 || snake.challengeShield > 0;
}

function applyShotDamage(
  arena: ArenaState,
  snake: SnakeState,
  shooter: SnakeState | null,
  rng: Rng,
): { lost: number; killed: boolean } {
  const cfg = arena.config;
  if (snake.segmentCount <= cfg.startSegments) {
    return { lost: snake.segmentCount, killed: true };
  }

  const rawLoss = Math.max(1, Math.floor(snake.segmentCount * cfg.shotDamageFraction));
  const nextLength = Math.max(cfg.startSegments, snake.segmentCount - rawLoss);
  const lost = snake.segmentCount - nextLength;
  scatterShotLossFood(arena, snake, lost, shooter ? { x: shooter.headX, y: shooter.headY } : null, rng);
  snake.segmentCount = nextLength;
  recomputeSegments(snake, cfg);
  return { lost, killed: false };
}

function dist2(a: SnakeState, b: SnakeState): number {
  const dx = a.headX - b.headX;
  const dy = a.headY - b.headY;
  return dx * dx + dy * dy;
}

function findRayTarget(arena: ArenaState, shooter: SnakeState): SnakeState | null {
  const cfg = arena.config;
  const range2 = cfg.rayRange * cfg.rayRange;
  let best: SnakeState | null = null;
  let bestD = range2;
  for (const s of arena.snakes) {
    if (!s.alive || s.id === shooter.id) continue;
    const d = dist2(shooter, s);
    if (d <= bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

function applyRayShrink(arena: ArenaState, target: SnakeState): number {
  const cfg = arena.config;
  const before = target.segmentCount;
  target.rayRestoreSegments = Math.max(target.rayRestoreSegments ?? 0, before);
  target.segmentCount = Math.min(before, cfg.minSegments);
  target.rayShrinkTimer = cfg.rayShrinkSeconds;
  target.raySpeedMultiplier = cfg.raySpeedMultiplier;
  recomputeSegments(target, cfg);
  return before - target.segmentCount;
}

function restoreRayShrink(arena: ArenaState, snake: SnakeState): void {
  const cfg = arena.config;
  if (snake.rayRestoreSegments !== null) {
    snake.segmentCount = Math.max(snake.rayRestoreSegments, snake.segmentCount);
    snake.rayRestoreSegments = null;
    recomputeSegments(snake, cfg);
  }
  snake.rayShrinkTimer = 0;
  snake.raySpeedMultiplier = 1;
}

function fireRay(arena: ArenaState, shooter: SnakeState): void {
  if (!shooter.alive || shooter.rays <= 0) return;
  const target = findRayTarget(arena, shooter);
  if (!target) return;

  shooter.rays--;
  const startOffset = shooter.snakeRadius + 8;
  const fromX = shooter.headX + Math.cos(shooter.heading) * startOffset;
  const fromY = shooter.headY + Math.sin(shooter.heading) * startOffset;
  const x = target.headX;
  const y = target.headY;
  if (isProtected(target)) {
    arena.events.push({
      type: "rayBlocked",
      shooterId: shooter.id,
      victimId: target.id,
      fromX,
      fromY,
      x,
      y,
  });
    return;
  }

  const lost = applyRayShrink(arena, target);
  arena.events.push({
    type: "rayHit",
    shooterId: shooter.id,
    victimId: target.id,
    fromX,
    fromY,
    x,
    y,
    lost,
  });
}

function availableRewardItems(snake: SnakeState, cfg: SimConfig): RewardItem[] {
  const items: RewardItem[] = [];
  if (snake.shots < cfg.maxShots) items.push("shot");
  if (snake.rays < cfg.maxRays) items.push("ray");
  if (snake.mushrooms < cfg.maxMushrooms) items.push("mushroom");
  return items;
}

function grantRewardItem(arena: ArenaState, snake: SnakeState, rng: Rng): void {
  if (!snake.alive) return;
  const cfg = arena.config;
  const items = availableRewardItems(snake, cfg);
  if (items.length === 0) return;

  const item = rng.pick(items);
  if (item === "shot") {
    snake.shots = Math.min(cfg.maxShots, snake.shots + cfg.shotsPerCorrect);
  } else if (item === "ray") {
    snake.rays = Math.min(cfg.maxRays, snake.rays + cfg.raysPerCorrect);
  } else {
    snake.mushrooms = Math.min(cfg.maxMushrooms, snake.mushrooms + cfg.mushroomsPerReward);
  }
  arena.events.push({ type: "itemAwarded", id: snake.id, item, x: snake.headX, y: snake.headY });
}

function updateItemRolls(arena: ArenaState, snake: SnakeState, dt: number, rng: Rng): void {
  if (snake.pendingItemRolls.length === 0) return;
  const pending: SnakeState["pendingItemRolls"] = [];
  for (const roll of snake.pendingItemRolls) {
    const next = { ...roll, timer: roll.timer - dt };
    if (next.timer <= 0) grantRewardItem(arena, snake, rng);
    else pending.push(next);
  }
  snake.pendingItemRolls = pending;
}

function useMushroomTurbo(arena: ArenaState, snake: SnakeState): void {
  if (!snake.alive || snake.mushrooms <= 0 || snake.mushroomTurboTimer > 0) return;
  snake.mushrooms--;
  snake.mushroomTurboTimer = arena.config.mushroomTurboSeconds;
  arena.events.push({
    type: "mushroomTurbo",
    id: snake.id,
    x: snake.headX,
    y: snake.headY,
    duration: arena.config.mushroomTurboSeconds,
  });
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

/** Advance every bolt, then block, damage, or kill the first snake it hits. */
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
      if (!s.alive || s.id === p.ownerId) continue;
      if (!projectileHitsSnake(p, s, cfg)) continue;
      const owner = arena.snakes.find((o) => o.id === p.ownerId);
      if (isProtected(s)) {
        arena.events.push({ type: "shotBlocked", shooterId: p.ownerId, victimId: s.id, x: p.x, y: p.y });
        hit = true;
        break;
      }

      const damage = applyShotDamage(arena, s, owner ?? null, rng);
      arena.events.push({
        type: "shotHit",
        shooterId: p.ownerId,
        victimId: s.id,
        x: p.x,
        y: p.y,
        lost: damage.lost,
        killed: damage.killed,
      });
      if (damage.killed) {
        if (owner && owner.alive) owner.kills++;
        die(arena, s, "shot", rng);
      }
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
  rays: RayInputs = new Set(),
  answers: AnswerInputs = new Map(),
  boosts: BoostInputs = new Set(),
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

  for (const id of rays) {
    const snake = arena.snakes.find((s) => s.id === id);
    if (snake) fireRay(arena, snake);
  }

  for (const id of boosts) {
    const snake = arena.snakes.find((s) => s.id === id);
    if (snake) useMushroomTurbo(arena, snake);
  }

  for (const snake of arena.snakes) {
    if (snake.alive) updateItemRolls(arena, snake, dt, rng);
  }

  for (const [id, answerId] of answers) {
    const snake = arena.snakes.find((s) => s.id === id);
    if (!snake || !snake.alive || snake.challengePhase !== "active" || snake.answered) continue;
    const ansIdx = snake.answers.findIndex((a) => a.id === answerId);
    if (ansIdx >= 0) resolveAnswer(arena, snake, ansIdx);
  }

  // 2. Move every living snake; resolve walls + self-collision per snake.
  for (const snake of arena.snakes) {
    if (!snake.alive) continue;
    updateSpawnGrace(arena, snake, dt);
    if (snake.challengeShield > 0) snake.challengeShield = Math.max(0, snake.challengeShield - dt);
    if (snake.rayShrinkTimer > 0) {
      snake.rayShrinkTimer = Math.max(0, snake.rayShrinkTimer - dt);
      if (snake.rayShrinkTimer === 0) restoreRayShrink(arena, snake);
    }
    if (snake.mushroomTurboTimer > 0) {
      snake.mushroomTurboTimer = Math.max(0, snake.mushroomTurboTimer - dt);
    }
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
    if (kill.killer && isProtected(kill.killer)) continue;
    if (isProtected(kill.victim)) continue;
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

    const deathIdx = findEatenDeathFood(snake, arena.deathFood, arena.tick);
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
  private rays = new Set<string>(); // snake ids that requested a shrink ray this tick
  private boosts = new Set<string>(); // snake ids that used a turbo mushroom this tick
  private answers = new Map<string, number>(); // snake id -> clicked answer id

  constructor(config: SimConfig, level: LevelId, seed: number) {
    this.state = createArena(config, level, seed);
  }

  addHuman(
    id: string,
    name: string,
    level?: LevelId,
    challengeKind?: ChallengeKind,
    skinId?: SnakeSkinId,
  ): SnakeState {
    return addHuman(this.state, id, name, level, challengeKind, skinId);
  }

  removeSnake(id: string): void {
    removeSnake(this.state, id);
    delete this.steers[id];
    this.fires.delete(id);
    this.rays.delete(id);
    this.boosts.delete(id);
    this.answers.delete(id);
  }

  setSteer(id: string, angle: number): void {
    this.steers[id] = angle;
  }

  /** Queue a shot for the next step (edge-triggered: one press = one bolt). */
  requestFire(id: string): void {
    this.fires.add(id);
  }

  requestRay(id: string): void {
    this.rays.add(id);
  }

  requestBoost(id: string): void {
    this.boosts.add(id);
  }

  requestAnswer(id: string, answerId: number): void {
    this.answers.set(id, answerId);
  }

  quit(id: string): void {
    quitSnake(this.state, id);
  }

  step(dt: number): void {
    stepArena(this.state, dt, this.steers, this.fires, this.rays, this.answers, this.boosts);
    this.fires.clear();
    this.rays.clear();
    this.boosts.clear();
    this.answers.clear();
  }

  snapshot(): ArenaState {
    return structuredClone(this.state);
  }
}
