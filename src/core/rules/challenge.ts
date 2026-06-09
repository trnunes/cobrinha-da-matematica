/**
 * challenge.ts — the periodic math-challenge state machine (redesign).
 *
 *   idle  ──(interval elapses)──▶  active (answer orbs near the snake)
 *   active ──(eat an answer / time out)──▶ idle
 *
 * A correct answer gives a big growth boost; a wrong one is gentle; ignoring it
 * just lets the orbs fade with no penalty. Deterministic via the threaded Rng.
 */

import { Rng } from "../rng";
import type { WorldState } from "../WorldState";
import { generateChallenge } from "./MathChallenge";
import { spawnAnswersNearSnake } from "./spawning";
import { streakMultiplier } from "./scoring";

export function startChallenge(world: WorldState, rng: Rng): void {
  world.challenge = generateChallenge(world.level, rng);
  world.answers = spawnAnswersNearSnake(world, rng);
  world.challengePhase = "active";
  world.challengeTimer = world.config.challengeTimeoutSeconds;
  world.events.push({ type: "challengeStart" });
}

/** Return to idle and schedule the next challenge. */
export function endChallenge(world: WorldState): void {
  world.challengePhase = "idle";
  world.challenge = null;
  world.answers = [];
  world.challengeTimer = world.config.challengeIntervalSeconds;
}

/** Advance the challenge clock; may start a challenge or expire the current one. */
export function updateChallenge(world: WorldState, dt: number, rng: Rng): void {
  world.challengeTimer -= dt;
  if (world.challengeTimer > 0) return;

  if (world.challengePhase === "idle") {
    startChallenge(world, rng);
  } else {
    endChallenge(world);
    world.events.push({ type: "challengeExpire" });
  }
}

/** Resolve eating an answer orb. Ends the challenge afterwards. */
export function resolveAnswer(world: WorldState, index: number): void {
  const cfg = world.config;
  const orb = world.answers[index];
  world.attempts++;

  if (orb.isCorrect) {
    world.correct++;
    world.streak++;
    if (world.streak > world.bestStreak) world.bestStreak = world.streak;
    world.multiplier = streakMultiplier(world.streak);
    const gained = cfg.correctBaseScore * world.multiplier;
    world.score += gained;
    world.segmentCount += cfg.correctBoostSegments;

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
      boost: cfg.correctBoostSegments,
      multiplier: world.multiplier,
      streak: world.streak,
      x: orb.x,
      y: orb.y,
      value: orb.value,
    });
  } else {
    world.streak = 0;
    world.multiplier = 1;
    world.segmentCount = Math.max(cfg.minSegments, world.segmentCount - cfg.wrongShrinkSegments);
    world.events.push({
      type: "wrong",
      correctValue: world.challenge?.answer ?? orb.value,
      x: orb.x,
      y: orb.y,
    });
  }

  endChallenge(world);
}
