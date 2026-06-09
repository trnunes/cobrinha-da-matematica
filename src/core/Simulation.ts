/**
 * Simulation — the authoritative, headless game core (PRD §7.1).
 *
 *   step(dtSeconds, commands[]) advances a WorldState.
 *
 * Pure TypeScript, deterministic, NO Phaser / NO DOM. In single-player the
 * "server" is just a local instance of this running in the same tab; in v2 the
 * exact same code runs on Node behind a SocketTransport.
 */

import { Rng } from "./rng";
import type { Command } from "./commands";
import type { LevelId, SimConfig, WorldState } from "./WorldState";
import { generateChallenge } from "./rules/MathChallenge";
import { advanceSnake, pushTrail, recomputeSegments, seedTrail } from "./rules/movement";
import { clampToArena, findEatenBubble } from "./rules/collision";
import { spawnBubbles } from "./rules/spawning";
import { streakMultiplier } from "./rules/scoring";

/** Build a fresh world for a level. Deterministic given `seed`. */
export function createWorld(config: SimConfig, level: LevelId, seed: number): WorldState {
  const rng = new Rng(seed);
  const speeds = config.speeds[level];

  const world: WorldState = {
    config,
    level,
    headX: config.arenaWidth / 2,
    headY: config.arenaHeight * 0.62,
    heading: -Math.PI / 2, // start gliding upward, away from the bottom wall
    targetHeading: -Math.PI / 2,
    speed: speeds.base,
    maxSpeed: speeds.max,
    snakeRadius: config.snakeRadius,
    segmentCount: config.startSegments,
    trail: [],
    segments: [],
    challenge: generateChallenge(level, rng),
    bubbles: [],
    nextBubbleId: 1,
    score: 0,
    streak: 0,
    bestStreak: 0,
    multiplier: 1,
    correct: 0,
    attempts: 0,
    timeRemaining: config.runDuration,
    phase: "playing",
    tick: 0,
    rngState: rng.state,
    events: [],
  };

  seedTrail(world);
  recomputeSegments(world);
  world.bubbles = spawnBubbles(world, rng);
  world.rngState = rng.state;

  return world;
}

function resolveEat(world: WorldState, index: number): void {
  const cfg = world.config;
  const rng = new Rng(world.rngState);
  const bubble = world.bubbles[index];
  world.attempts++;

  if (bubble.isCorrect) {
    world.correct++;
    world.streak++;
    if (world.streak > world.bestStreak) world.bestStreak = world.streak;
    world.multiplier = streakMultiplier(world.streak);
    const gained = cfg.correctBaseScore * world.multiplier;
    world.score += gained;
    world.segmentCount += cfg.correctGrowth;

    if (world.correct % cfg.speedIncreaseEvery === 0) {
      const next = Math.min(world.maxSpeed, world.speed + cfg.speedIncreaseAmount);
      if (next !== world.speed) {
        world.speed = next;
        world.events.push({ type: "speedUp", speed: next });
      }
    }

    world.events.push({
      type: "correct",
      gained,
      multiplier: world.multiplier,
      streak: world.streak,
      x: bubble.x,
      y: bubble.y,
      value: bubble.value,
    });
  } else {
    world.score = Math.max(0, world.score - cfg.wrongPenalty);
    world.streak = 0;
    world.multiplier = 1;
    world.segmentCount = Math.max(cfg.minSegments, world.segmentCount - cfg.wrongShrink);
    world.events.push({
      type: "wrong",
      correctValue: world.challenge.answer,
      x: bubble.x,
      y: bubble.y,
    });
  }

  // Always move on to a fresh question.
  world.challenge = generateChallenge(world.level, rng);
  world.bubbles = spawnBubbles(world, rng);
  world.events.push({ type: "newChallenge" });
  world.rngState = rng.state;
}

/** Advance the world by `dt` seconds, applying `commands` for this tick. */
export function stepWorld(world: WorldState, dt: number, commands: Command[]): void {
  if (world.phase !== "playing") return;

  world.events = [];

  // Apply the latest steer; boost is reserved (ignored) in the MVP.
  for (const cmd of commands) {
    if (cmd.type === "steer") world.targetHeading = cmd.angle;
  }

  advanceSnake(world, dt);
  clampToArena(world);
  pushTrail(world);
  recomputeSegments(world);

  const eaten = findEatenBubble(world);
  if (eaten >= 0) resolveEat(world, eaten);

  world.timeRemaining -= dt;
  if (world.timeRemaining <= 0) {
    world.timeRemaining = 0;
    world.phase = "ended";
    world.events.push({ type: "ended" });
  }

  world.tick++;
}

/**
 * Thin OO wrapper used by the transport. Holds one WorldState, steps it, and
 * hands out plain serializable snapshots.
 */
export class Simulation {
  state: WorldState;

  constructor(config: SimConfig, level: LevelId, seed: number) {
    this.state = createWorld(config, level, seed);
  }

  step(dt: number, commands: Command[]): void {
    stepWorld(this.state, dt, commands);
  }

  /** Deep, decoupled copy of the current state (a "snapshot" / wire message). */
  snapshot(): WorldState {
    return structuredClone(this.state);
  }
}
