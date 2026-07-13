/**
 * challenge.ts — the periodic challenge, now PER SNAKE (arena edition).
 *
 *   idle  ──(interval elapses)──▶  active (this snake's answer orbs ring its head)
 *   active ──(its timeout elapses)──▶ idle
 *
 * Every snake runs its own challenge on its own clock, generated for its own age:
 * a 4-year-old gets vowel-picture questions while a 7-year-old gets math — in the
 * SAME shared arena. Only the snake that eats its correct orb is boosted.
 * Deterministic via the threaded Rng.
 */

import { Rng } from "../rng";
import type { ArenaState, SnakeState } from "../WorldState";
import { generateEnglishChallenge } from "./EnglishChallenge";
import { generateChallenge } from "./MathChallenge";
import { generateLetterChallenge } from "./LetterChallenge";
import { spawnAnswersForSnake } from "./spawning";
import { streakMultiplier } from "./scoring";

/** Begin this snake's challenge: generate its question and ring it with orbs. */
export function startSnakeChallenge(arena: ArenaState, snake: SnakeState, rng: Rng): void {
  snake.challenge =
    snake.challengeKind === "letters"
      ? generateLetterChallenge(rng, snake.level)
      : snake.challengeKind === "english"
        ? generateEnglishChallenge(snake.level, rng)
      : generateChallenge(snake.level, rng);
  snake.challengePhase = "active";
  snake.challengeTimer = arena.config.challengeTimeoutSeconds;
  snake.answered = false;
  spawnAnswersForSnake(arena, snake, rng);
  arena.events.push({ type: "challengeStart", id: snake.id });
}

/** End this snake's challenge and schedule its next one. */
export function endSnakeChallenge(arena: ArenaState, snake: SnakeState, delaySeconds = arena.config.challengeIntervalSeconds): void {
  snake.challengePhase = "idle";
  snake.challenge = null;
  snake.challengeTimer = delaySeconds;
  snake.answers = [];
  snake.answered = false;
}

/** Advance one snake's challenge clock; may start or expire its challenge. */
export function updateSnakeChallenge(arena: ArenaState, snake: SnakeState, dt: number, rng: Rng): void {
  snake.challengeTimer -= dt;
  if (snake.challengeTimer > 0) return;

  if (snake.challengePhase === "idle") {
    startSnakeChallenge(arena, snake, rng);
  } else {
    endSnakeChallenge(arena, snake);
    arena.events.push({ type: "challengeExpire", id: snake.id });
  }
}

/**
 * Resolve one snake eating one of its own answer orbs. Scores that snake only and
 * marks it answered (its orbs are cleared); its question rotates on its own timer.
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
    snake.pendingItemRolls.push({ timer: cfg.itemRollDelaySeconds, x: orb.x, y: orb.y });
    snake.challengeShield = Math.max(snake.challengeShield, cfg.challengeShieldSeconds);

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
    arena.events.push({
      type: "itemRoll",
      id: snake.id,
      x: orb.x,
      y: orb.y,
      duration: cfg.itemRollDelaySeconds,
    });
  } else {
    snake.streak = 0;
    snake.multiplier = 1;
    snake.segmentCount = Math.max(cfg.minSegments, snake.segmentCount - cfg.wrongShrinkSegments);
    arena.events.push({
      type: "wrong",
      id: snake.id,
      correctValue: snake.challenge?.answerLabel ?? orb.label,
      x: orb.x,
      y: orb.y,
    });
  }

  endSnakeChallenge(arena, snake, cfg.challengeAnswerDelaySeconds);
}
