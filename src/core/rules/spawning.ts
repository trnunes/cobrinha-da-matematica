/**
 * spawning.ts — placement for plain food (scattered across the arena), per-snake
 * math answer orbs (a ring around each snake), and death-food (a dead snake's
 * scattered mass). Deterministic via the threaded Rng.
 */

import { Rng } from "../rng";
import type { ArenaState, DeathFood, Orb, SnakeState } from "../WorldState";
import { generateAnswerValues } from "./MathChallenge";
import { generateLetterAnswers } from "./LetterChallenge";

const TWO_PI = Math.PI * 2;

/** True if (x,y) is at least `min` away from every living head. */
function clearOfHeads(arena: ArenaState, x: number, y: number, min: number): boolean {
  const min2 = min * min;
  for (const s of arena.snakes) {
    if (!s.alive) continue;
    const dx = x - s.headX;
    const dy = y - s.headY;
    if (dx * dx + dy * dy < min2) return false;
  }
  return true;
}

/** Spawn a single plain food orb somewhere in the world, away from heads. */
function spawnFoodOrb(arena: ArenaState, rng: Rng): Orb {
  const cfg = arena.config;
  const margin = cfg.foodRadius + 8;
  const minX = margin;
  const maxX = cfg.worldWidth - margin;
  const minY = margin;
  const maxY = cfg.worldHeight - margin;

  let x = rng.float(minX, maxX);
  let y = rng.float(minY, maxY);
  for (let attempt = 0; attempt < 8; attempt++) {
    if (clearOfHeads(arena, x, y, cfg.foodMinFromHead)) break;
    x = rng.float(minX, maxX);
    y = rng.float(minY, maxY);
  }

  return {
    id: arena.nextOrbId++,
    x,
    y,
    radius: cfg.foodRadius,
    colorIndex: rng.int(0, 4),
  };
}

/** Top the food field back up to the target count. */
export function ensureFood(arena: ArenaState, rng: Rng): void {
  while (arena.food.length < arena.config.foodTarget) {
    arena.food.push(spawnFoodOrb(arena, rng));
  }
}

/** Place this snake's answer orbs in a ring around its head (always reachable). */
export function spawnAnswersForSnake(arena: ArenaState, snake: SnakeState, rng: Rng): void {
  const cfg = arena.config;
  const challenge = snake.challenge;
  if (!challenge) {
    snake.answers = [];
    return;
  }

  const labels =
    challenge.kind === "letters"
      ? generateLetterAnswers(challenge, cfg.answerCount, rng)
      : generateAnswerValues(challenge, cfg.answerCount, rng).map(String);
  const margin = cfg.answerRadius + 6;
  const minX = margin;
  const maxX = cfg.worldWidth - margin;
  const minY = margin;
  const maxY = cfg.worldHeight - margin;
  const minDist = Math.min(cfg.answerSpawnRadius * 0.5, cfg.answerSpawnRadius - cfg.answerRadius);
  const sep2 = cfg.answerMinSeparation * cfg.answerMinSeparation;

  const placed = [];
  for (let i = 0; i < labels.length; i++) {
    let px = snake.headX;
    let py = snake.headY;
    for (let attempt = 0; attempt < 60; attempt++) {
      const angle = rng.float(0, TWO_PI);
      const d = rng.float(minDist, cfg.answerSpawnRadius);
      const x = snake.headX + Math.cos(angle) * d;
      const y = snake.headY + Math.sin(angle) * d;
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      let ok = true;
      for (const a of placed) {
        const dx = x - a.x;
        const dy = y - a.y;
        if (dx * dx + dy * dy < sep2) {
          ok = false;
          break;
        }
      }
      if (!ok && attempt < 50) continue;
      px = x;
      py = y;
      break;
    }
    px = Math.max(minX, Math.min(maxX, px));
    py = Math.max(minY, Math.min(maxY, py));

    placed.push({
      id: arena.nextOrbId++,
      x: px,
      y: py,
      radius: cfg.answerRadius,
      colorIndex: i % 4,
      label: labels[i],
      isCorrect: labels[i] === challenge.answerLabel,
    });
  }
  snake.answers = placed;
}

/**
 * Scatter a dead snake's body into death-food orbs (sampled along the body so a
 * long snake leaves a longer trail of food). Whoever eats them grows extra.
 */
export function scatterDeathFood(arena: ArenaState, snake: SnakeState, rng: Rng): void {
  const cfg = arena.config;
  const segs = snake.segments;
  if (segs.length === 0) return;

  const everyN = Math.max(1, Math.round(cfg.deathFoodSpacing / cfg.segmentSpacing));
  for (let i = 0; i < segs.length; i += everyN) {
    const jitterX = rng.float(-6, 6);
    const jitterY = rng.float(-6, 6);
    const orb: DeathFood = {
      id: arena.nextOrbId++,
      x: segs[i].x + jitterX,
      y: segs[i].y + jitterY,
      radius: cfg.foodRadius * 1.6,
      colorIndex: snake.colorIndex % 5,
      growth: cfg.deathFoodGrowth,
    };
    arena.deathFood.push(orb);
  }
}
