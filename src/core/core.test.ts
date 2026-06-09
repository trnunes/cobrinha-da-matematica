/**
 * core.test.ts — proves the properties the §7 architecture depends on for the
 * slither redesign: determinism, the §4 math rules, scoring, food growth, the
 * math-challenge boost, and the configurable collisions.
 */

import { describe, expect, it } from "vitest";

import { Rng } from "./rng";
import { createWorld, quitRun, Simulation, stepWorld } from "./Simulation";
import type { Command } from "./commands";
import type { LevelId, SimConfig, WorldState } from "./WorldState";
import { generateAnswerValues, generateChallenge } from "./rules/MathChallenge";
import { computeStars, streakMultiplier } from "./rules/scoring";
import { isSelfHit } from "./rules/collision";

const BASE: SimConfig = {
  worldWidth: 1200,
  worldHeight: 1200,
  simTickHz: 30,
  snakeRadius: 12,
  startSegments: 8,
  minSegments: 5,
  segmentSpacing: 12,
  turnRate: 8,
  speeds: {
    comecando: { base: 110, max: 135 },
    praticando: { base: 125, max: 155 },
    desafio: { base: 140, max: 175 },
  },
  speedIncreaseEvery: 3,
  speedIncreaseAmount: 4,
  collision: { wallMode: "deadly", selfCollision: false, neckGraceSegments: 8 },
  foodTarget: 40,
  foodRadius: 9,
  foodGrowth: 1,
  foodScore: 1,
  foodMinFromHead: 60,
  challengeIntervalSeconds: 12,
  challengeFirstDelaySeconds: 2,
  challengeTimeoutSeconds: 9,
  answerCount: 4,
  answerRadius: 44,
  answerSpawnRadius: 180,
  answerMinSeparation: 118,
  correctBoostSegments: 6,
  correctBaseScore: 10,
  wrongShrinkSegments: 1,
};

const SOFT: SimConfig = {
  ...BASE,
  collision: { wallMode: "soft", selfCollision: false, neckGraceSegments: 8 },
};

const DT = 1 / BASE.simTickHz;
const LEVELS: LevelId[] = ["comecando", "praticando", "desafio"];

function scripted(i: number): Command[] {
  return [{ type: "steer", angle: Math.sin(i * 0.13) * Math.PI }];
}

function run(world: WorldState, steps: number, cmd: (i: number) => Command[] = scripted): void {
  for (let i = 0; i < steps; i++) stepWorld(world, DT, cmd(i));
}

function runUntil(world: WorldState, pred: (w: WorldState) => boolean, max = 3000): boolean {
  for (let i = 0; i < max; i++) {
    stepWorld(world, DT, []);
    if (pred(world)) return true;
    if (world.phase !== "playing") return false;
  }
  return false;
}

describe("determinism (A2)", () => {
  it("same seed + same commands ⇒ identical WorldState", () => {
    const a = createWorld(SOFT, "praticando", 12345);
    const b = createWorld(SOFT, "praticando", 12345);
    run(a, 300);
    run(b, 300);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("Simulation snapshots match across two instances", () => {
    const a = new Simulation(SOFT, "desafio", 999);
    const b = new Simulation(SOFT, "desafio", 999);
    for (let i = 0; i < 250; i++) {
      a.step(DT, scripted(i));
      b.step(DT, scripted(i));
    }
    expect(JSON.stringify(a.snapshot())).toBe(JSON.stringify(b.snapshot()));
  });

  it("different seeds diverge", () => {
    const a = createWorld(SOFT, "comecando", 1);
    const b = createWorld(SOFT, "comecando", 2);
    run(a, 150);
    run(b, 150);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
  });
});

describe("math rules (§4)", () => {
  for (const level of LEVELS) {
    it(`${level}: results valid, no division, ranges respected`, () => {
      const rng = new Rng(level.length * 31 + 5);
      for (let i = 0; i < 2000; i++) {
        const c = generateChallenge(level, rng);
        expect(c.answer).toBeGreaterThanOrEqual(0);
        expect(Number.isInteger(c.answer)).toBe(true);
        expect(["+", "-", "×"]).toContain(c.operator);
        if (c.operator === "×") {
          expect(level).toBe("desafio");
          expect([2, 3, 4, 5, 10]).toContain(c.b);
          expect(c.answer).toBeLessThanOrEqual(30);
        }
        if (level === "comecando" && c.operator !== "×") expect(c.answer).toBeLessThanOrEqual(10);
        if (level === "praticando" && c.operator !== "×") expect(c.answer).toBeLessThanOrEqual(20);
        if (level === "desafio" && c.operator !== "×") expect(c.answer).toBeLessThanOrEqual(30);
      }
    });
  }

  it("answer values: count, uniqueness, non-negative, correct present", () => {
    const rng = new Rng(42);
    for (const level of LEVELS) {
      for (let i = 0; i < 1000; i++) {
        const c = generateChallenge(level, rng);
        const values = generateAnswerValues(c, BASE.answerCount, rng);
        expect(values).toHaveLength(BASE.answerCount);
        expect(new Set(values).size).toBe(BASE.answerCount);
        expect(values.every((v) => v >= 0)).toBe(true);
        expect(values.filter((v) => v === c.answer)).toHaveLength(1);
      }
    }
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
    expect(computeStars(8, 8)).toBe(3);
    expect(computeStars(9, 10)).toBe(3);
    expect(computeStars(8, 10)).toBe(2);
    expect(computeStars(5, 7)).toBe(2);
    expect(computeStars(3, 10)).toBe(1);
    expect(computeStars(0, 5)).toBe(0);
  });
});

describe("food (steady growth)", () => {
  it("starts with a full food field", () => {
    const w = createWorld(SOFT, "comecando", 7);
    expect(w.orbs).toHaveLength(SOFT.foodTarget);
  });

  it("eating food grows the snake and refills the field", () => {
    const w = createWorld(SOFT, "comecando", 7);
    const target = w.orbs[0];
    w.headX = target.x;
    w.headY = target.y;
    w.targetHeading = w.heading;
    stepWorld(w, DT, []);
    expect(w.segmentCount).toBe(SOFT.startSegments + SOFT.foodGrowth);
    expect(w.score).toBe(SOFT.foodScore);
    expect(w.orbs).toHaveLength(SOFT.foodTarget); // refilled
  });
});

describe("math challenge boost", () => {
  it("a challenge appears with answer orbs near the snake", () => {
    const w = createWorld(SOFT, "praticando", 3);
    const ok = runUntil(w, (s) => s.challengePhase === "active");
    expect(ok).toBe(true);
    expect(w.answers).toHaveLength(SOFT.answerCount);
    expect(w.challenge).not.toBeNull();
    for (const a of w.answers) {
      const d = Math.hypot(a.x - w.headX, a.y - w.headY);
      expect(d).toBeLessThanOrEqual(SOFT.answerSpawnRadius + 1);
    }
  });

  it("correct answer gives a big boost; wrong is gentle", () => {
    const wc = createWorld(SOFT, "praticando", 3);
    runUntil(wc, (s) => s.challengePhase === "active");
    wc.orbs = []; // isolate from food
    const correct = wc.answers.find((a) => a.isCorrect)!;
    const before = wc.segmentCount;
    wc.headX = correct.x;
    wc.headY = correct.y;
    stepWorld(wc, DT, []);
    expect(wc.segmentCount).toBe(before + SOFT.correctBoostSegments);
    expect(wc.correct).toBe(1);
    expect(wc.score).toBe(SOFT.correctBaseScore);
    expect(wc.challengePhase).toBe("idle");

    const ww = createWorld(SOFT, "praticando", 4);
    runUntil(ww, (s) => s.challengePhase === "active");
    ww.orbs = [];
    const wrong = ww.answers.find((a) => !a.isCorrect)!;
    ww.headX = wrong.x;
    ww.headY = wrong.y;
    stepWorld(ww, DT, []);
    expect(ww.attempts).toBe(1);
    expect(ww.correct).toBe(0);
    expect(ww.streak).toBe(0);
    expect(ww.segmentCount).toBe(SOFT.startSegments - SOFT.wrongShrinkSegments);
  });
});

describe("configurable collisions (§5)", () => {
  it("deadly walls end the run", () => {
    const w = createWorld(BASE, "comecando", 8);
    for (let i = 0; i < 2000 && w.phase === "playing"; i++) {
      stepWorld(w, DT, [{ type: "steer", angle: 0 }]); // drive right into the wall
    }
    expect(w.phase).toBe("dead");
    expect(w.deathReason).toBe("wall");
  });

  it("soft walls clamp and never kill", () => {
    const w = createWorld(SOFT, "comecando", 8);
    for (let i = 0; i < 800; i++) stepWorld(w, DT, [{ type: "steer", angle: 0 }]);
    expect(w.phase).toBe("playing");
    expect(w.headX).toBeLessThanOrEqual(SOFT.worldWidth - SOFT.snakeRadius + 1e-6);
  });

  it("self-collision respects the neck grace and the on/off flag", () => {
    const w = createWorld(BASE, "comecando", 8);
    // Place a body segment exactly on the head.
    const headOverlap = () => {
      w.segments = [{ x: w.headX, y: w.headY }];
      for (let i = 1; i <= 12; i++) w.segments.push({ x: w.headX, y: w.headY });
    };

    // Flag off ⇒ never a hit.
    w.config.collision.selfCollision = false;
    headOverlap();
    expect(isSelfHit(w)).toBe(false);

    // Flag on, but only neck segments overlap ⇒ no hit.
    w.config.collision.selfCollision = true;
    w.config.collision.neckGraceSegments = 8;
    w.segments = [{ x: w.headX, y: w.headY }];
    for (let i = 1; i <= 6; i++) w.segments.push({ x: w.headX, y: w.headY }); // within neck
    expect(isSelfHit(w)).toBe(false);

    // A far body segment overlapping the head ⇒ hit.
    headOverlap();
    expect(isSelfHit(w)).toBe(true);
  });

  it("quit ends the run with reason 'quit'", () => {
    const w = createWorld(SOFT, "comecando", 8);
    run(w, 30);
    quitRun(w);
    expect(w.phase).toBe("dead");
    expect(w.deathReason).toBe("quit");
  });
});
