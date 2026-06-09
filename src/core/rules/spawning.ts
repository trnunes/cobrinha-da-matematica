/**
 * spawning.ts — placement for plain food orbs (scattered across the world) and
 * math answer orbs (always near the snake). Deterministic via the threaded Rng.
 */

import { Rng } from "../rng";
import type { AnswerOrb, Orb, WorldState } from "../WorldState";
import { generateAnswerValues } from "./MathChallenge";

/** Spawn a single plain food orb somewhere in the world, away from the head. */
function spawnFoodOrb(world: WorldState, rng: Rng): Orb {
  const cfg = world.config;
  const margin = cfg.foodRadius + 8;
  const minX = margin;
  const maxX = cfg.worldWidth - margin;
  const minY = margin;
  const maxY = cfg.worldHeight - margin;
  const headMin2 = cfg.foodMinFromHead * cfg.foodMinFromHead;

  let x = rng.float(minX, maxX);
  let y = rng.float(minY, maxY);
  for (let attempt = 0; attempt < 8; attempt++) {
    const dx = x - world.headX;
    const dy = y - world.headY;
    if (dx * dx + dy * dy >= headMin2) break;
    x = rng.float(minX, maxX);
    y = rng.float(minY, maxY);
  }

  return {
    id: world.nextOrbId++,
    x,
    y,
    radius: cfg.foodRadius,
    colorIndex: rng.int(0, 4),
  };
}

/** Top the food field back up to the target count. */
export function ensureFood(world: WorldState, rng: Rng): void {
  while (world.orbs.length < world.config.foodTarget) {
    world.orbs.push(spawnFoodOrb(world, rng));
  }
}

/** Place the answer orbs in a ring around the head (always reachable). */
export function spawnAnswersNearSnake(world: WorldState, rng: Rng): AnswerOrb[] {
  const cfg = world.config;
  if (!world.challenge) return [];

  const values = generateAnswerValues(world.challenge, cfg.answerCount, rng);
  const margin = cfg.answerRadius + 6;
  const minX = margin;
  const maxX = cfg.worldWidth - margin;
  const minY = margin;
  const maxY = cfg.worldHeight - margin;
  const minDist = Math.min(cfg.answerSpawnRadius * 0.5, cfg.answerSpawnRadius - cfg.answerRadius);
  const sep2 = cfg.answerMinSeparation * cfg.answerMinSeparation;

  const placed: AnswerOrb[] = [];
  for (let i = 0; i < values.length; i++) {
    let px = world.headX;
    let py = world.headY;
    for (let attempt = 0; attempt < 60; attempt++) {
      const angle = rng.float(0, Math.PI * 2);
      const dist = rng.float(minDist, cfg.answerSpawnRadius);
      const x = world.headX + Math.cos(angle) * dist;
      const y = world.headY + Math.sin(angle) * dist;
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
    // Clamp the fallback inside the world just in case.
    px = Math.max(minX, Math.min(maxX, px));
    py = Math.max(minY, Math.min(maxY, py));

    placed.push({
      id: world.nextOrbId++,
      x: px,
      y: py,
      radius: cfg.answerRadius,
      colorIndex: i % 4,
      value: values[i],
      isCorrect: values[i] === world.challenge.answer,
    });
  }
  return placed;
}
