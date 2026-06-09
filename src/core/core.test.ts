/**
 * core.test.ts — proves the two properties the §7 architecture depends on:
 *   1. Determinism: same seed + same commands ⇒ identical WorldState.
 *   2. The §4 math rules (never negative, no division, correct ranges,
 *      well-formed distractors).
 * Plus scoring, soft walls, and the gentle-failure floors.
 *
 * Self-contained: defines its own SimConfig so the core is tested in isolation
 * from the game layer.
 */

import { describe, expect, it } from "vitest";

import { Rng } from "./rng";
import { createWorld, Simulation, stepWorld } from "./Simulation";
import type { Command } from "./commands";
import type { LevelId, SimConfig, WorldState } from "./WorldState";
import { generateAnswerValues, generateChallenge } from "./rules/MathChallenge";
import { computeStars, streakMultiplier } from "./rules/scoring";
import { findEatenBubble } from "./rules/collision";

const CONFIG: SimConfig = {
  arenaWidth: 960,
  arenaHeight: 640,
  runDuration: 60,
  simTickHz: 30,
  snakeRadius: 11,
  startSegments: 6,
  minSegments: 4,
  segmentSpacing: 11,
  turnRate: 8,
  correctGrowth: 2,
  wrongShrink: 1,
  correctBaseScore: 10,
  wrongPenalty: 2,
  bubbleCount: 4,
  bubbleRadius: 44,
  speeds: {
    comecando: { base: 105, max: 125 },
    praticando: { base: 120, max: 145 },
    desafio: { base: 135, max: 165 },
  },
  speedIncreaseEvery: 5,
  speedIncreaseAmount: 4,
  hudHeight: 110,
  bottomMargin: 24,
  sideMargin: 24,
  minBubbleFromHead: 120,
  bubbleSeparationPad: 28,
};

const DT = 1 / CONFIG.simTickHz;
const LEVELS: LevelId[] = ["comecando", "praticando", "desafio"];

function scriptedCommands(i: number): Command[] {
  // A varied but deterministic steer pattern.
  return [{ type: "steer", angle: Math.sin(i * 0.13) * Math.PI }];
}

function run(world: WorldState, steps: number): void {
  for (let i = 0; i < steps; i++) stepWorld(world, DT, scriptedCommands(i));
}

describe("determinism (A2)", () => {
  it("same seed + same commands ⇒ identical WorldState", () => {
    const a = createWorld(CONFIG, "praticando", 12345);
    const b = createWorld(CONFIG, "praticando", 12345);
    run(a, 400);
    run(b, 400);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("Simulation snapshots match across two instances", () => {
    const a = new Simulation(CONFIG, "desafio", 999);
    const b = new Simulation(CONFIG, "desafio", 999);
    for (let i = 0; i < 300; i++) {
      a.step(DT, scriptedCommands(i));
      b.step(DT, scriptedCommands(i));
    }
    expect(JSON.stringify(a.snapshot())).toBe(JSON.stringify(b.snapshot()));
  });

  it("different seeds diverge", () => {
    const a = createWorld(CONFIG, "comecando", 1);
    const b = createWorld(CONFIG, "comecando", 2);
    run(a, 120);
    run(b, 120);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
  });

  it("challenge generation is reproducible from a seed", () => {
    const r1 = new Rng(7);
    const r2 = new Rng(7);
    for (let i = 0; i < 50; i++) {
      expect(generateChallenge("desafio", r1)).toEqual(generateChallenge("desafio", r2));
    }
  });
});

describe("math rules (§4)", () => {
  for (const level of LEVELS) {
    it(`${level}: results valid, no division, ranges respected`, () => {
      const rng = new Rng(level.length * 31 + 5);
      for (let i = 0; i < 2000; i++) {
        const c = generateChallenge(level, rng);
        // never negative, integers
        expect(c.answer).toBeGreaterThanOrEqual(0);
        expect(Number.isInteger(c.answer)).toBe(true);
        // allowed operators only, never division
        expect(["+", "-", "×"]).toContain(c.operator);
        // multiplication only in Desafio, only by allowed factors
        if (c.operator === "×") {
          expect(level).toBe("desafio");
          expect([2, 3, 4, 5, 10]).toContain(c.b);
          expect(c.answer).toBeLessThanOrEqual(30);
        }
        // per-level upper bounds for +/-
        if (level === "comecando" && c.operator !== "×") {
          expect(c.answer).toBeLessThanOrEqual(10);
        }
        if (level === "praticando" && c.operator !== "×") {
          expect(c.answer).toBeLessThanOrEqual(20);
        }
        if (level === "desafio" && c.operator !== "×") {
          expect(c.answer).toBeLessThanOrEqual(30);
        }
      }
    });
  }

  it("answer values: count, uniqueness, non-negative, correct present", () => {
    const rng = new Rng(42);
    for (const level of LEVELS) {
      for (let i = 0; i < 1000; i++) {
        const c = generateChallenge(level, rng);
        const values = generateAnswerValues(c, CONFIG.bubbleCount, rng);
        expect(values).toHaveLength(CONFIG.bubbleCount);
        expect(new Set(values).size).toBe(CONFIG.bubbleCount); // no duplicates
        expect(values.every((v) => v >= 0)).toBe(true);
        expect(values.filter((v) => v === c.answer)).toHaveLength(1); // exactly one correct
      }
    }
  });

  it("answer values handle a zero answer", () => {
    const rng = new Rng(3);
    const c = { text: "Quanto é 5 - 5?", operator: "-" as const, a: 5, b: 5, answer: 0 };
    const values = generateAnswerValues(c, 4, rng);
    expect(values).toHaveLength(4);
    expect(new Set(values).size).toBe(4);
    expect(values.every((v) => v >= 0)).toBe(true);
    expect(values).toContain(0);
  });
});

describe("scoring (§13)", () => {
  it("streak multiplier brackets", () => {
    expect([0, 1, 2].map(streakMultiplier)).toEqual([1, 1, 1]);
    expect([3, 4, 5].map(streakMultiplier)).toEqual([2, 2, 2]);
    expect([6, 7, 9].map(streakMultiplier)).toEqual([3, 3, 3]);
    expect([10, 25].map(streakMultiplier)).toEqual([4, 4]);
  });

  it("stars thresholds", () => {
    expect(computeStars(8, 8)).toBe(3); // 100%, 8 correct
    expect(computeStars(9, 10)).toBe(3); // 90%, 9 correct
    expect(computeStars(8, 10)).toBe(2); // 80% -> below 85%
    expect(computeStars(5, 7)).toBe(2); // ~71%, 5 correct
    expect(computeStars(3, 10)).toBe(1);
    expect(computeStars(0, 5)).toBe(0);
    expect(computeStars(0, 0)).toBe(0);
  });
});

/** Move the head onto a chosen bubble, then step once to trigger the eat. */
function eatBubble(world: WorldState, wantCorrect: boolean): void {
  const target = world.bubbles.find((b) => b.isCorrect === wantCorrect);
  if (!target) throw new Error("no matching bubble");
  world.headX = target.x;
  world.headY = target.y;
  world.targetHeading = world.heading; // don't steer away
  expect(findEatenBubble(world)).toBeGreaterThanOrEqual(0);
  stepWorld(world, DT, []);
}

describe("eat resolution + gentle failure (§5)", () => {
  it("correct answer grows the snake and scores", () => {
    const w = createWorld(CONFIG, "comecando", 55);
    const beforeSegments = w.segmentCount;
    eatBubble(w, true);
    expect(w.score).toBe(CONFIG.correctBaseScore); // streak 1 -> x1
    expect(w.correct).toBe(1);
    expect(w.streak).toBe(1);
    expect(w.segmentCount).toBe(beforeSegments + CONFIG.correctGrowth);
  });

  it("wrong answer penalises but floors score at 0 and length at min", () => {
    const w = createWorld(CONFIG, "comecando", 77);
    w.score = 1;
    w.segmentCount = CONFIG.minSegments;
    eatBubble(w, false);
    expect(w.score).toBe(0); // 1 - 2, floored
    expect(w.streak).toBe(0);
    expect(w.segmentCount).toBe(CONFIG.minSegments); // never below min
    expect(w.attempts).toBe(1);
    expect(w.correct).toBe(0);
  });

  it("round only ends on the timer", () => {
    const w = createWorld(CONFIG, "praticando", 5);
    const totalTicks = CONFIG.runDuration * CONFIG.simTickHz;
    run(w, totalTicks - 5);
    expect(w.phase).toBe("playing");
    run(w, 10); // cross the boundary with margin for fp rounding
    expect(w.phase).toBe("ended");
    expect(w.timeRemaining).toBe(0);
  });

  it("soft walls keep the head inside the arena", () => {
    const w = createWorld(CONFIG, "desafio", 8);
    // Drive hard toward the bottom-right corner for a while.
    for (let i = 0; i < 600; i++) stepWorld(w, DT, [{ type: "steer", angle: Math.PI / 4 }]);
    const r = w.snakeRadius;
    expect(w.headX).toBeGreaterThanOrEqual(r - 1e-6);
    expect(w.headX).toBeLessThanOrEqual(CONFIG.arenaWidth - r + 1e-6);
    expect(w.headY).toBeGreaterThanOrEqual(r - 1e-6);
    expect(w.headY).toBeLessThanOrEqual(CONFIG.arenaHeight - r + 1e-6);
  });
});
