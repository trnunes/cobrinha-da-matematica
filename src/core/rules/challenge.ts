/**
 * challenge.ts — the SHARED periodic math challenge (arena edition).
 *
 *   idle  ──(interval elapses)──▶  active (one question; answer orbs ring EACH snake)
 *   active ──(global timeout)──▶ idle
 *
 * The question is global: every snake answers the same one. But each snake gets
 * its OWN ring of answer orbs around its head, and only the snake that eats its
 * correct orb is boosted. Answering does NOT end the round for anyone else — the
 * question rotates purely on the global timer (the player's chosen lifecycle).
 * Deterministic via the threaded Rng.
 */

import { Rng } from "../rng";
import type { ArenaState, SnakeState } from "../WorldState";
import { generateChallenge } from "./MathChallenge";
import { generateLetterChallenge } from "./LetterChallenge";
import { spawnAnswersForSnake } from "./spawning";
import { streakMultiplier } from "./scoring";

export function startChallenge(arena: ArenaState, rng: Rng): void {
  arena.challenge =
    arena.config.challengeKind === "letters"
      ? generateLetterChallenge(rng)
      : generateChallenge(arena.level, rng);
  arena.challengePhase = "active";
  arena.challengeTimer = arena.config.challengeTimeoutSeconds;
  for (const s of arena.snakes) {
    if (!s.alive) continue;
    s.answered = false;
    spawnAnswersForSnake(arena, s, rng);
  }
  arena.events.push({ type: "challengeStart" });
}

/** Return to idle and schedule the next challenge. */
export function endChallenge(arena: ArenaState): void {
  arena.challengePhase = "idle";
  arena.challenge = null;
  arena.challengeTimer = arena.config.challengeIntervalSeconds;
  for (const s of arena.snakes) {
    s.answers = [];
    s.answered = false;
  }
}

/** Advance the shared challenge clock; may start a challenge or expire the current one. */
export function updateChallenge(arena: ArenaState, dt: number, rng: Rng): void {
  arena.challengeTimer -= dt;
  if (arena.challengeTimer > 0) return;

  if (arena.challengePhase === "idle") {
    startChallenge(arena, rng);
  } else {
    endChallenge(arena);
    arena.events.push({ type: "challengeExpire" });
  }
}

/**
 * Resolve one snake eating one of its own answer orbs. Scores that snake only and
 * marks it answered (its orbs are cleared); the shared round keeps running for
 * everyone else until the global timer expires.
 */
export function resolveAnswer(arena: ArenaState, snake: SnakeState, index: number): void {
  const cfg = arena.config;
  const orb = snake.answers[index];
  snake.attempts++;

  if (orb.isCorrect) {
    snake.correct++;
    snake.streak++;
    if (snake.streak > snake.bestStreak) snake.bestStreak = snake.streak;
    snake.multiplier = streakMultiplier(snake.streak);
    const gained = cfg.correctBaseScore * snake.multiplier;
    snake.score += gained;
    snake.segmentCount += cfg.correctBoostSegments;
    snake.shots = Math.min(cfg.maxShots, snake.shots + cfg.shotsPerCorrect);

    if (snake.correct % cfg.speedIncreaseEvery === 0) {
      const next = Math.min(snake.maxSpeed, snake.speed + cfg.speedIncreaseAmount);
      if (next !== snake.speed) {
        snake.speed = next;
        arena.events.push({ type: "speedUp", id: snake.id, speed: next });
      }
    }

    arena.events.push({
      type: "correct",
      id: snake.id,
      gained,
      boost: cfg.correctBoostSegments,
      multiplier: snake.multiplier,
      streak: snake.streak,
      x: orb.x,
      y: orb.y,
    });
  } else {
    snake.streak = 0;
    snake.multiplier = 1;
    snake.segmentCount = Math.max(cfg.minSegments, snake.segmentCount - cfg.wrongShrinkSegments);
    arena.events.push({
      type: "wrong",
      id: snake.id,
      correctValue: arena.challenge?.answerLabel ?? orb.label,
      x: orb.x,
      y: orb.y,
    });
  }

  snake.answered = true;
  snake.answers = [];
}
