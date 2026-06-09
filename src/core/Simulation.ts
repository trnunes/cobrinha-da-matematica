/**
 * Simulation — authoritative, headless game core (PRD §7.1).
 *
 *   step(dtSeconds, commands[]) advances a WorldState.
 *
 * Slither-style loop: roam a big world, eat food to grow, answer periodic math
 * challenges for a boost; collisions (configurable) can end the run. Pure
 * TypeScript, deterministic, NO Phaser / NO DOM.
 */

import { Rng } from "./rng";
import type { Command } from "./commands";
import type { DeathReason, LevelId, SimConfig, WorldState } from "./WorldState";
import { advanceSnake, pushTrail, recomputeSegments, seedTrail } from "./rules/movement";
import { findEatenAnswer, findEatenOrb, handleWalls, isSelfHit } from "./rules/collision";
import { ensureFood } from "./rules/spawning";
import { resolveAnswer, updateChallenge } from "./rules/challenge";

export function createWorld(config: SimConfig, level: LevelId, seed: number): WorldState {
  const rng = new Rng(seed);
  const speeds = config.speeds[level];

  const world: WorldState = {
    config,
    level,
    headX: config.worldWidth / 2,
    headY: config.worldHeight / 2,
    heading: -Math.PI / 2,
    targetHeading: -Math.PI / 2,
    speed: speeds.base,
    maxSpeed: speeds.max,
    snakeRadius: config.snakeRadius,
    segmentCount: config.startSegments,
    trail: [],
    segments: [],
    orbs: [],
    nextOrbId: 1,
    challengePhase: "idle",
    challenge: null,
    answers: [],
    challengeTimer: config.challengeFirstDelaySeconds,
    score: 0,
    streak: 0,
    bestStreak: 0,
    multiplier: 1,
    correct: 0,
    attempts: 0,
    elapsed: 0,
    phase: "playing",
    deathReason: null,
    tick: 0,
    rngState: rng.state,
    events: [],
  };

  seedTrail(world);
  recomputeSegments(world);
  ensureFood(world, rng);
  world.rngState = rng.state;
  return world;
}

function die(world: WorldState, reason: DeathReason): void {
  world.phase = "dead";
  world.deathReason = reason;
  world.events.push({ type: "dead", reason, x: world.headX, y: world.headY });
}

export function stepWorld(world: WorldState, dt: number, commands: Command[]): void {
  if (world.phase !== "playing") return;

  world.events = [];
  const rng = new Rng(world.rngState);

  for (const cmd of commands) {
    if (cmd.type === "steer") world.targetHeading = cmd.angle;
  }

  advanceSnake(world, dt);
  const wallDied = handleWalls(world); // soft clamps; deadly reports a hit
  pushTrail(world);
  recomputeSegments(world);
  const selfDied = !wallDied && isSelfHit(world);

  if (wallDied || selfDied) {
    die(world, wallDied ? "wall" : "self");
    world.rngState = rng.state;
    world.tick++;
    return;
  }

  // Eat plain food → small steady growth.
  const orbIdx = findEatenOrb(world);
  if (orbIdx >= 0) {
    const orb = world.orbs[orbIdx];
    world.orbs.splice(orbIdx, 1);
    world.segmentCount += world.config.foodGrowth;
    world.score += world.config.foodScore;
    world.events.push({ type: "food", x: orb.x, y: orb.y });
    ensureFood(world, rng);
  }

  // Eat an answer (check before advancing the clock so last-moment eats count).
  if (world.challengePhase === "active") {
    const ansIdx = findEatenAnswer(world);
    if (ansIdx >= 0) resolveAnswer(world, ansIdx);
  }
  updateChallenge(world, dt, rng);

  world.elapsed += dt;
  world.rngState = rng.state;
  world.tick++;
}

/** Force the run to end (e.g. the player taps "Terminar"). */
export function quitRun(world: WorldState): void {
  if (world.phase !== "playing") return;
  world.events = [];
  die(world, "quit");
}

export class Simulation {
  state: WorldState;

  constructor(config: SimConfig, level: LevelId, seed: number) {
    this.state = createWorld(config, level, seed);
  }

  step(dt: number, commands: Command[]): void {
    stepWorld(this.state, dt, commands);
  }

  quit(): void {
    quitRun(this.state);
  }

  snapshot(): WorldState {
    return structuredClone(this.state);
  }
}
