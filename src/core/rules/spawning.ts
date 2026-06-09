/**
 * spawning.ts — answer-bubble placement (§5, §9 Prompt E).
 *
 * Bubbles spawn inside the arena, never under the top HUD band, at least
 * `minBubbleFromHead` from the head, and separated from each other. Placement
 * uses deterministic rejection sampling with progressive relaxation so it
 * always succeeds without ever calling Math.random().
 */

import { Rng } from "../rng";
import type { Bubble, WorldState } from "../WorldState";
import { generateAnswerValues } from "./MathChallenge";

interface Region {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function spawnRegion(world: WorldState): Region {
  const cfg = world.config;
  const r = cfg.bubbleRadius;
  return {
    minX: cfg.sideMargin + r,
    maxX: cfg.arenaWidth - cfg.sideMargin - r,
    minY: cfg.hudHeight + r,
    maxY: cfg.arenaHeight - cfg.bottomMargin - r,
  };
}

function placeOne(
  world: WorldState,
  rng: Rng,
  region: Region,
  placed: Bubble[],
): { x: number; y: number } {
  const cfg = world.config;
  const sep = cfg.bubbleRadius * 2 + cfg.bubbleSeparationPad;
  const headMin2 = cfg.minBubbleFromHead * cfg.minBubbleFromHead;

  // Tiers relax constraints if the arena gets crowded (it rarely does).
  const tiers = [
    { head: true, sep: sep },
    { head: false, sep: sep },
    { head: false, sep: sep * 0.6 },
    { head: false, sep: 0 },
  ];

  for (const tier of tiers) {
    const sep2 = tier.sep * tier.sep;
    for (let attempt = 0; attempt < 120; attempt++) {
      const x = rng.float(region.minX, region.maxX);
      const y = rng.float(region.minY, region.maxY);

      if (tier.head) {
        const dhx = x - world.headX;
        const dhy = y - world.headY;
        if (dhx * dhx + dhy * dhy < headMin2) continue;
      }

      if (tier.sep > 0) {
        let ok = true;
        for (const b of placed) {
          const dx = x - b.x;
          const dy = y - b.y;
          if (dx * dx + dy * dy < sep2) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
      }

      return { x, y };
    }
  }

  // Guaranteed terminal fallback.
  return { x: rng.float(region.minX, region.maxX), y: rng.float(region.minY, region.maxY) };
}

/** Build a fresh set of answer bubbles for the world's current challenge. */
export function spawnBubbles(world: WorldState, rng: Rng): Bubble[] {
  const cfg = world.config;
  const values = generateAnswerValues(world.challenge, cfg.bubbleCount, rng);
  const region = spawnRegion(world);
  const bubbles: Bubble[] = [];

  for (let i = 0; i < values.length; i++) {
    const pos = placeOne(world, rng, region, bubbles);
    bubbles.push({
      id: world.nextBubbleId++,
      x: pos.x,
      y: pos.y,
      radius: cfg.bubbleRadius,
      value: values[i],
      isCorrect: values[i] === world.challenge.answer,
      colorIndex: i % 4,
    });
  }

  return bubbles;
}
