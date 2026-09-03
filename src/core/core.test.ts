/**
 * core.test.ts — proves the properties the §7 architecture depends on for the
 * multiplayer arena: determinism (incl. bots), the §4 math rules, scoring, food
 * growth, the SHARED math challenge with per-snake answer orbs, snake-vs-snake
 * collisions + death-to-food, and the configurable wall/self collisions.
 */

import { describe, expect, it } from "vitest";

import { Rng } from "./rng";
import {
  Arena,
  addHuman,
  createArena,
  createSnake,
  quitSnake,
  stepArena,
} from "./Simulation";
import type { SteerInputs } from "./commands";
import type { ArenaState, LevelId, SimConfig, SnakeState } from "./WorldState";
import { generateEnglishAnswers, generateEnglishChallenge } from "./rules/EnglishChallenge";
import { generateAnswerValues, generateChallenge } from "./rules/MathChallenge";
import { VOWELS, generateLetterAnswers, generateLetterChallenge } from "./rules/LetterChallenge";
import { computeStars, streakMultiplier } from "./rules/scoring";
import { isSelfHit, resolveSnakeCollisions } from "./rules/collision";
import { resolveAnswer, startSnakeChallenge } from "./rules/challenge";
import { recomputeSegments, seedTrail } from "./rules/movement";
import { answerCountForSnake } from "./rules/spawning";
import { updateBots } from "./rules/bots";
import { arenaView } from "../net/protocol";

function makeConfig(over: Partial<SimConfig> = {}): SimConfig {
  return {
    worldWidth: 1600,
    worldHeight: 1600,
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
    challengeKind: "math",
    challengeIntervalSeconds: 12,
    challengeAnswerDelaySeconds: 3,
    challengeFirstDelaySeconds: 2,
    challengeTimeoutSeconds: 9,
    answerCount: 4,
    englishMinAnswerCount: 3,
    englishMaxAnswerCount: 6,
    englishCorrectsPerExtraOption: 2,
    answerRadius: 44,
    answerSpawnRadius: 180,
    answerMinSeparation: 118,
    correctBoostSegments: 6,
    correctBaseScore: 10,
    wrongShrinkSegments: 1,
    itemRollDelaySeconds: 1,
    shotsPerCorrect: 1,
    maxShots: 3,
    shotDamageFraction: 0.3,
    raysPerCorrect: 1,
    maxRays: 2,
    rayShrinkSeconds: 10,
    raySpeedMultiplier: 0.8,
    rayRange: 640,
    mushroomsPerReward: 1,
    maxMushrooms: 2,
    mushroomTurboSeconds: 2.5,
    mushroomTurboSpeedMultiplier: 1.3,
    projectileSpeed: 520,
    projectileRadius: 9,
    projectileRangeSeconds: 1.1,
    challengeShieldSeconds: 2,
    botTarget: 0,
    maxSnakes: 24,
    aoiRadius: 1500,
    deathFoodSpacing: 26,
    deathFoodGrowth: 2,
    deathFoodScore: 3,
    respawnAfterDeath: true,
    spawnGraceSeconds: 0, // default off so collision tests stay direct; opt in per-test
    ...over,
  };
}

const SOLO = makeConfig({ collision: { wallMode: "soft", selfCollision: false, neckGraceSegments: 8 } });
const DT = 1 / SOLO.simTickHz;
const LEVELS: LevelId[] = ["comecando", "praticando", "desafio"];

function run(arena: ArenaState, steps: number, steers: SteerInputs = {}): void {
  for (let i = 0; i < steps; i++) stepArena(arena, DT, steers);
}

function runUntil(arena: ArenaState, pred: (a: ArenaState) => boolean, max = 3000): boolean {
  for (let i = 0; i < max; i++) {
    stepArena(arena, DT, {});
    if (pred(arena)) return true;
  }
  return false;
}

function minSnakeDistance2(a: SnakeState, b: SnakeState): number {
  let min = Infinity;
  for (const pa of a.segments) {
    for (const pb of b.segments) {
      const dx = pa.x - pb.x;
      const dy = pa.y - pb.y;
      min = Math.min(min, dx * dx + dy * dy);
    }
  }
  return min;
}

describe("determinism (A2)", () => {
  it("same seed + same commands ⇒ identical arena (with bots)", () => {
    const cfg = makeConfig({ botTarget: 6 });
    const a = createArena(cfg, "praticando", 12345);
    const b = createArena(cfg, "praticando", 12345);
    run(a, 300);
    run(b, 300);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("Arena snapshots match across two instances", () => {
    const cfg = makeConfig({ botTarget: 4 });
    const a = new Arena(cfg, "desafio", 999);
    const b = new Arena(cfg, "desafio", 999);
    a.addHuman("p1", "A");
    b.addHuman("p1", "A");
    for (let i = 0; i < 250; i++) {
      const angle = Math.sin(i * 0.13) * Math.PI;
      a.setSteer("p1", angle);
      b.setSteer("p1", angle);
      a.step(DT);
      b.step(DT);
    }
    expect(JSON.stringify(a.snapshot())).toBe(JSON.stringify(b.snapshot()));
  });

  it("different seeds diverge", () => {
    const cfg = makeConfig({ botTarget: 4 });
    const a = createArena(cfg, "comecando", 1);
    const b = createArena(cfg, "comecando", 2);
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
        const values = generateAnswerValues(c, SOLO.answerCount, rng);
        expect(values).toHaveLength(SOLO.answerCount);
        expect(new Set(values).size).toBe(SOLO.answerCount);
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
    const arena = createArena(SOLO, "comecando", 7);
    expect(arena.food).toHaveLength(SOLO.foodTarget);
  });

  it("eating food grows the snake and refills the field", () => {
    const arena = createArena(SOLO, "comecando", 7);
    const snake = addHuman(arena, "p1", "Eu");
    snake.speed = 0; // freeze so we control the eat
    const target = arena.food[0];
    snake.headX = target.x;
    snake.headY = target.y;
    snake.targetHeading = snake.heading;
    const before = snake.segmentCount;
    stepArena(arena, DT, {});
    expect(snake.segmentCount).toBe(before + SOLO.foodGrowth);
    expect(snake.score).toBe(SOLO.foodScore);
    expect(arena.food).toHaveLength(SOLO.foodTarget); // refilled
  });
});

describe("snake skins", () => {
  it("defaults to the classic skin", () => {
    const arena = createArena(makeConfig({ botTarget: 0, foodTarget: 0 }), "comecando", 4);
    const snake = addHuman(arena, "classic-player", "Clássico");
    expect(snake.skinId).toBe("classic");
  });

  it("keeps the selected skin in authoritative state and network snapshots", () => {
    const cfg = makeConfig({ botTarget: 0, foodTarget: 0 });
    const arena = createArena(cfg, "praticando", 5);
    const snake = addHuman(arena, "green-player", "Verdinha", "praticando", "math", "green");

    expect(snake.skinId).toBe("green");
    const view = arenaView(arena, snake.id, cfg.aoiRadius);
    expect(view.snakes.find((item) => item.id === snake.id)?.skinId).toBe("green");
  });
});

describe("per-snake challenge", () => {
  it("each alive snake gets its own answer ring when its challenge starts", () => {
    const arena = createArena(makeConfig({ botTarget: 3 }), "praticando", 3);
    const me = addHuman(arena, "p1", "Eu");
    const ok = runUntil(arena, () => me.challengePhase === "active");
    expect(ok).toBe(true);
    expect(me.challenge).not.toBeNull();
    expect(me.answers).toHaveLength(SOLO.answerCount);
    // exactly one correct, matching this snake's question
    expect(me.answers.filter((a) => a.isCorrect)).toHaveLength(1);
    for (const a of me.answers) {
      const d = Math.hypot(a.x - me.headX, a.y - me.headY);
      expect(d).toBeLessThanOrEqual(SOLO.answerSpawnRadius + 1);
    }
  });

  it("mixed ages share one arena: each gets its own challenge kind", () => {
    const cfg = makeConfig({ botTarget: 0, foodTarget: 0 });
    const arena = createArena(cfg, "praticando", 9);
    const seven = addHuman(arena, "seven", "Sete", "praticando", "math");
    const four = addHuman(arena, "four", "Quatro", "comecando", "letters");

    runUntil(arena, () => seven.challengePhase === "active" && four.challengePhase === "active");

    // Same arena, side by side…
    expect(arena.snakes).toContain(seven);
    expect(arena.snakes).toContain(four);
    // …but different, age-appropriate challenges.
    expect(seven.challenge?.kind).toBe("math");
    expect(four.challenge?.kind).toBe("letters");
    expect(four.answers.every((a) => /^[AEIOU]$/.test(a.label))).toBe(true);
    expect(seven.answers.every((a) => /^\d+$/.test(a.label))).toBe(true);
  });

  it("correct answer boosts only the snake that ate it; wrong is gentle", () => {
    const arena = createArena(SOLO, "praticando", 3);
    const snake = addHuman(arena, "p1", "Eu");
    runUntil(arena, () => snake.challengePhase === "active");
    arena.food = []; // isolate from food
    snake.speed = 0;
    const correct = snake.answers.find((a) => a.isCorrect)!;
    const before = snake.segmentCount;
    snake.headX = correct.x;
    snake.headY = correct.y;
    stepArena(arena, DT, {});
    expect(snake.segmentCount).toBe(before + SOLO.correctBoostSegments);
    expect(snake.challengeShield).toBe(SOLO.challengeShieldSeconds);
    expect(snake.correct).toBe(1);
    expect(snake.score).toBe(SOLO.correctBaseScore);
    expect(snake.challengePhase).toBe("idle");
    expect(snake.challengeTimer).toBeCloseTo(SOLO.challengeAnswerDelaySeconds, 1);
    expect(snake.answers).toHaveLength(0);

    const arena2 = createArena(SOLO, "praticando", 4);
    const s2 = addHuman(arena2, "p1", "Eu");
    runUntil(arena2, () => s2.challengePhase === "active");
    arena2.food = [];
    s2.speed = 0;
    const wrong = s2.answers.find((a) => !a.isCorrect)!;
    s2.headX = wrong.x;
    s2.headY = wrong.y;
    stepArena(arena2, DT, {});
    expect(s2.attempts).toBe(1);
    expect(s2.correct).toBe(0);
    expect(s2.streak).toBe(0);
    expect(s2.segmentCount).toBe(SOLO.startSegments - SOLO.wrongShrinkSegments);
    expect(s2.challengePhase).toBe("idle");
    expect(s2.challengeTimer).toBeCloseTo(SOLO.challengeAnswerDelaySeconds, 1);
  });

  it("a resolved answer schedules the next challenge after a short delay", () => {
    const arena = createArena(SOLO, "praticando", 13);
    const snake = addHuman(arena, "p1", "Eu");
    runUntil(arena, () => snake.challengePhase === "active");
    arena.food = [];
    snake.speed = 0;
    const correct = snake.answers.find((a) => a.isCorrect)!;
    snake.headX = correct.x;
    snake.headY = correct.y;
    stepArena(arena, DT, {});

    expect(snake.challengePhase).toBe("idle");
    expect(snake.challengeTimer).toBeCloseTo(SOLO.challengeAnswerDelaySeconds, 1);

    run(arena, Math.ceil(SOLO.challengeAnswerDelaySeconds / DT) + 1);
    expect(snake.challengePhase).toBe("active");
    expect(snake.answers).toHaveLength(SOLO.answerCount);
  });

  it("a clicked answer resolves directly without driving into the orb", () => {
    const arena = createArena(SOLO, "praticando", 21);
    const snake = addHuman(arena, "p1", "Eu");
    runUntil(arena, () => snake.challengePhase === "active");
    arena.food = [];
    snake.speed = 0;
    const correct = snake.answers.find((a) => a.isCorrect)!;
    const before = snake.segmentCount;
    const startX = snake.headX;
    const startY = snake.headY;

    stepArena(arena, DT, {}, new Set(), new Set(), new Map([["p1", correct.id]]));

    expect(snake.headX).toBe(startX);
    expect(snake.headY).toBe(startY);
    expect(snake.segmentCount).toBe(before + SOLO.correctBoostSegments);
    expect(snake.correct).toBe(1);
    expect(snake.challengePhase).toBe("idle");
  });
});

describe("letters challenge (phonics)", () => {
  it("generates a vowel picture challenge", () => {
    const rng = new Rng(7);
    for (let i = 0; i < 50; i++) {
      const c = generateLetterChallenge(rng);
      expect(c.kind).toBe("letters");
      expect(c.emoji).not.toBeNull();
      expect(c.text.length).toBeGreaterThan(0);
      expect(VOWELS).toContain(c.answerLabel);
    }
  });

  it("offers distinct vowel answers including the correct one", () => {
    const rng = new Rng(11);
    const c = generateLetterChallenge(rng);
    const labels = generateLetterAnswers(c, 4, rng);
    expect(labels).toHaveLength(4);
    expect(new Set(labels).size).toBe(4); // distinct
    expect(labels).toContain(c.answerLabel);
    for (const l of labels) expect(VOWELS).toContain(l);
  });

  it("letters mode: orbs carry letters and the correct one boosts + starts item roulette", () => {
    const cfg = makeConfig({ challengeKind: "letters", botTarget: 0 });
    const arena = createArena(cfg, "comecando", 5);
    const snake = addHuman(arena, "p1", "Eu");
    runUntil(arena, () => snake.challengePhase === "active");
    expect(snake.challenge?.kind).toBe("letters");
    arena.food = [];
    snake.speed = 0;
    const correct = snake.answers.find((a) => a.isCorrect)!;
    expect(VOWELS).toContain(correct.label);
    const before = snake.segmentCount;
    snake.headX = correct.x;
    snake.headY = correct.y;
    stepArena(arena, DT, {});
    expect(snake.correct).toBe(1);
    expect(snake.segmentCount).toBe(before + cfg.correctBoostSegments);
    expect(snake.shots).toBe(0);
    expect(snake.rays).toBe(0);
    expect(snake.mushrooms).toBe(0);
    expect(snake.pendingItemRolls).toHaveLength(1);
  });
});

describe("english challenge", () => {
  it("generates Portuguese prompts with distinct English options", () => {
    const rng = new Rng(31);
    for (const level of LEVELS) {
      for (let i = 0; i < 50; i++) {
        const c = generateEnglishChallenge(level, rng);
        expect(c.kind).toBe("english");
        expect(c.text).toContain("inglês");
        expect(c.answerLabel.length).toBeGreaterThan(0);
        const labels = generateEnglishAnswers(c, 6, rng);
        expect(labels).toHaveLength(6);
        expect(new Set(labels).size).toBe(6);
        expect(labels).toContain(c.answerLabel);
      }
    }
  });

  it("starts with 3 options and adds one every 2 correct answers up to 6", () => {
    const cfg = makeConfig({ challengeKind: "english", botTarget: 0, foodTarget: 0 });
    const arena = createArena(cfg, "praticando", 32);
    const snake = addHuman(arena, "p1", "Eu", "praticando", "english");

    snake.streak = 0;
    expect(answerCountForSnake(snake, cfg)).toBe(3);
    snake.streak = 1;
    expect(answerCountForSnake(snake, cfg)).toBe(3);
    snake.streak = 2;
    expect(answerCountForSnake(snake, cfg)).toBe(4);
    snake.streak = 4;
    expect(answerCountForSnake(snake, cfg)).toBe(5);
    snake.streak = 6;
    expect(answerCountForSnake(snake, cfg)).toBe(6);
    snake.streak = 20;
    expect(answerCountForSnake(snake, cfg)).toBe(6);
  });

  it("english mode uses progressive option count and starts item roulette", () => {
    const cfg = makeConfig({ challengeKind: "english", botTarget: 0, foodTarget: 0 });
    const arena = createArena(cfg, "praticando", 33);
    const snake = addHuman(arena, "p1", "Eu", "praticando", "english");
    const rng = new Rng(arena.rngState);

    startSnakeChallenge(arena, snake, rng);
    expect(snake.challenge?.kind).toBe("english");
    expect(snake.answers).toHaveLength(3);

    const correctIndex = snake.answers.findIndex((a) => a.isCorrect);
    const before = snake.segmentCount;
    resolveAnswer(arena, snake, correctIndex);

    expect(snake.correct).toBe(1);
    expect(snake.segmentCount).toBe(before + cfg.correctBoostSegments);
    expect(snake.shots).toBe(0);
    expect(snake.rays).toBe(0);
    expect(snake.mushrooms).toBe(0);
    expect(snake.pendingItemRolls).toHaveLength(1);

    snake.streak = 4;
    startSnakeChallenge(arena, snake, rng);
    expect(snake.answers).toHaveLength(5);
  });

  it("wrong english answer resets the next challenge back to 3 options", () => {
    const cfg = makeConfig({ challengeKind: "english", botTarget: 0, foodTarget: 0 });
    const arena = createArena(cfg, "praticando", 34);
    const snake = addHuman(arena, "p1", "Eu", "praticando", "english");
    const rng = new Rng(arena.rngState);

    snake.streak = 4;
    startSnakeChallenge(arena, snake, rng);
    expect(snake.answers).toHaveLength(5);
    const wrongIndex = snake.answers.findIndex((a) => !a.isCorrect);

    resolveAnswer(arena, snake, wrongIndex);
    expect(snake.streak).toBe(0);

    startSnakeChallenge(arena, snake, rng);
    expect(snake.answers).toHaveLength(3);
  });
});

describe("snake-vs-snake collisions", () => {
  it("a snake that rams another's body dies (no eating, size-independent)", () => {
    const arena = createArena(SOLO, "comecando", 8);
    const rng = new Rng(arena.rngState);
    const a = createSnake(arena, { id: "a", name: "A", isBot: false }, rng);
    const b = createSnake(arena, { id: "b", name: "B", isBot: false }, rng);
    a.segmentCount = 10; // small
    b.segmentCount = 30; // big
    arena.snakes.push(a, b);
    // Small A's head rams big B's mid-body → A (the rammer) dies. No beneficiary.
    const seg = b.segments[5];
    a.headX = seg.x;
    a.headY = seg.y;
    const kills = resolveSnakeCollisions(arena);
    expect(kills).toHaveLength(1);
    expect(kills[0].victim.id).toBe("a");
    expect(kills[0].killer).toBeNull();
  });

  it("a BIGGER snake ramming a smaller one's body still dies (no eating)", () => {
    const arena = createArena(SOLO, "comecando", 8);
    const rng = new Rng(arena.rngState);
    const a = createSnake(arena, { id: "a", name: "A", isBot: false }, rng);
    const b = createSnake(arena, { id: "b", name: "B", isBot: false }, rng);
    a.segmentCount = 30; // big
    b.segmentCount = 10; // small
    arena.snakes.push(a, b);
    // Big A's head rams small B's body → A dies anyway; being bigger earns nothing.
    const seg = b.segments[5];
    a.headX = seg.x;
    a.headY = seg.y;
    const kills = resolveSnakeCollisions(arena);
    expect(kills).toHaveLength(1);
    expect(kills[0].victim.id).toBe("a"); // the rammer, not the smaller snake
    expect(kills[0].killer).toBeNull();
  });

  it("head → head: both die, regardless of length", () => {
    const arena = createArena(SOLO, "comecando", 8);
    const rng = new Rng(arena.rngState);
    const a = createSnake(arena, { id: "a", name: "A", isBot: false }, rng);
    const b = createSnake(arena, { id: "b", name: "B", isBot: false }, rng);
    a.segmentCount = 30;
    b.segmentCount = 10;
    b.headX = a.headX;
    b.headY = a.headY;
    arena.snakes.push(a, b);
    const kills = resolveSnakeCollisions(arena);
    expect(kills).toHaveLength(2);
    expect(kills.every((k) => k.killer === null)).toBe(true);
  });

  it("head → head tie: both die", () => {
    const arena = createArena(SOLO, "comecando", 8);
    const rng = new Rng(arena.rngState);
    const a = createSnake(arena, { id: "a", name: "A", isBot: false }, rng);
    const b = createSnake(arena, { id: "b", name: "B", isBot: false }, rng);
    b.headX = a.headX;
    b.headY = a.headY;
    arena.snakes.push(a, b);
    const kills = resolveSnakeCollisions(arena);
    expect(kills).toHaveLength(2);
    expect(kills.every((k) => k.killer === null)).toBe(true);
  });

  it("spawn grace stays active until a fresh snake is clear of other snakes", () => {
    // A just-spawned snake parked against a stationary snake's body must not
    // become lethal as soon as its timer reaches zero. Protection remains until
    // the fresh snake is physically clear.
    const cfg = makeConfig({ spawnGraceSeconds: 3, foodTarget: 0, botTarget: 0 });
    const arena = createArena(cfg, "comecando", 8);
    const rng = new Rng(arena.rngState);
    const wall = createSnake(arena, { id: "wall", name: "W", isBot: false }, rng);
    const fresh = createSnake(arena, { id: "fresh", name: "F", isBot: false }, rng);
    arena.snakes.push(wall, fresh);

    // 'wall' is a long, stationary, horizontal snake.
    wall.speed = 0;
    wall.headX = 1000;
    wall.headY = 1000;
    wall.heading = 0;
    wall.targetHeading = 0;
    wall.segmentCount = 30;
    wall.spawnGrace = 0;
    seedTrail(wall, cfg);
    recomputeSegments(wall, cfg);

    // 'fresh' rams the wall's mid-body; its own body trails away (heading 0).
    const target = wall.segments[5];
    fresh.speed = 0;
    fresh.heading = 0;
    fresh.targetHeading = 0;
    fresh.spawnGrace = 3;
    fresh.headX = target.x;
    fresh.headY = target.y;
    seedTrail(fresh, cfg);
    recomputeSegments(fresh, cfg);

    const pin = (): void => {
      const seg = wall.segments[5];
      fresh.headX = seg.x;
      fresh.headY = seg.y;
    };

    pin();
    stepArena(arena, DT, {});
    expect(fresh.alive).toBe(true); // protected

    for (let i = 0; i < Math.ceil(3 / DT) + 2; i++) {
      pin();
      stepArena(arena, DT, {});
    }
    expect(fresh.alive).toBe(true);
    expect(wall.alive).toBe(true); // it never rammed anyone
    expect(fresh.spawnGrace).toBeGreaterThan(0);

    fresh.headX = 1400;
    fresh.headY = 1400;
    seedTrail(fresh, cfg);
    recomputeSegments(fresh, cfg);
    for (let i = 0; i < Math.ceil(0.3 / DT) + 2; i++) stepArena(arena, DT, {});
    expect(fresh.alive).toBe(true);
    expect(fresh.spawnGrace).toBe(0);
  });

  it("a spawn-protected snake cannot kill another snake by appearing too close", () => {
    const cfg = makeConfig({ spawnGraceSeconds: 3, foodTarget: 0, botTarget: 0 });
    const arena = createArena(cfg, "comecando", 8);
    const rng = new Rng(arena.rngState);
    const existing = createSnake(arena, { id: "existing", name: "E", isBot: false }, rng);
    const fresh = createSnake(arena, { id: "fresh", name: "F", isBot: false }, rng);
    arena.snakes.push(existing, fresh);

    existing.speed = 0;
    existing.spawnGrace = 0;
    existing.headX = 1000;
    existing.headY = 1000;
    existing.heading = 0;
    existing.targetHeading = 0;
    seedTrail(existing, cfg);
    recomputeSegments(existing, cfg);

    fresh.speed = 0;
    fresh.spawnGrace = 3;
    fresh.headX = existing.headX;
    fresh.headY = existing.headY;
    fresh.heading = Math.PI;
    fresh.targetHeading = Math.PI;
    seedTrail(fresh, cfg);
    recomputeSegments(fresh, cfg);

    stepArena(arena, DT, {});

    expect(existing.alive).toBe(true);
    expect(fresh.alive).toBe(true);
  });

  it("human spawn chooses a safe gap away from existing snakes when there is room", () => {
    const cfg = makeConfig({
      worldWidth: 2200,
      worldHeight: 2200,
      spawnGraceSeconds: 3,
      foodTarget: 0,
      botTarget: 0,
    });
    const arena = createArena(cfg, "comecando", 18);
    const rng = new Rng(arena.rngState);
    const existing = createSnake(arena, { id: "existing", name: "E", isBot: false }, rng);
    arena.snakes.push(existing);

    existing.spawnGrace = 0;
    existing.headX = 1100;
    existing.headY = 1100;
    existing.heading = 0;
    existing.targetHeading = 0;
    existing.segmentCount = 90;
    seedTrail(existing, cfg);
    recomputeSegments(existing, cfg);

    const fresh = addHuman(arena, "fresh", "F");
    const distance = Math.sqrt(minSnakeDistance2(fresh, existing));

    expect(distance).toBeGreaterThanOrEqual(360);
  });

  it("spawn grace stays active while a fresh snake is near but not overlapping", () => {
    const cfg = makeConfig({ spawnGraceSeconds: 3, foodTarget: 0, botTarget: 0 });
    const arena = createArena(cfg, "comecando", 8);
    const rng = new Rng(arena.rngState);
    const existing = createSnake(arena, { id: "existing", name: "E", isBot: false }, rng);
    const fresh = createSnake(arena, { id: "fresh", name: "F", isBot: false }, rng);
    arena.snakes.push(existing, fresh);

    existing.speed = 0;
    existing.spawnGrace = 0;
    existing.headX = 1000;
    existing.headY = 1000;
    existing.heading = 0;
    existing.targetHeading = 0;
    seedTrail(existing, cfg);
    recomputeSegments(existing, cfg);

    fresh.speed = 0;
    fresh.spawnGrace = 3;
    fresh.headX = 1180;
    fresh.headY = 1000;
    fresh.heading = 0;
    fresh.targetHeading = 0;
    seedTrail(fresh, cfg);
    recomputeSegments(fresh, cfg);

    run(arena, Math.ceil(3 / DT) + 2);
    expect(fresh.spawnGrace).toBeGreaterThan(0);

    fresh.headX = 1400;
    fresh.headY = 1400;
    seedTrail(fresh, cfg);
    recomputeSegments(fresh, cfg);
    run(arena, Math.ceil(0.3 / DT) + 2);
    expect(fresh.spawnGrace).toBe(0);
  });

  it("a dead snake scatters into death-food", () => {
    const arena = createArena(makeConfig(), "comecando", 8); // deadly walls, no bots
    const snake = addHuman(arena, "p1", "Eu");
    // Drive straight into the right wall.
    for (let i = 0; i < 3000 && snake.alive; i++) stepArena(arena, DT, { p1: 0 });
    expect(snake.alive).toBe(false);
    expect(snake.deathReason).toBe("wall");
    expect(snake.deathDebug?.reason).toBe("wall");
    expect(snake.deathDebug?.wall.nearest).toBeLessThanOrEqual(0);
    expect(arena.deathFood.length).toBeGreaterThan(0);
  });
});

describe("math shooting", () => {
  it("a correct answer schedules one roulette item after 1 second", () => {
    const arena = createArena(SOLO, "comecando", 1);
    const rng = new Rng(arena.rngState);
    const s = createSnake(arena, { id: "a", name: "A", isBot: false }, rng);
    arena.snakes.push(s);
    s.challenge = {
      kind: "math",
      text: "1 + 1",
      emoji: null,
      answerLabel: "2",
      operator: "+",
      a: 1,
      b: 1,
      answer: 2,
    };

    const eatCorrect = (): void => {
      s.answers = [{ id: 1, x: 0, y: 0, radius: 10, colorIndex: 0, label: "2", isCorrect: true }];
      s.answered = false;
      resolveAnswer(arena, s, 0);
    };

    eatCorrect();
    expect(s.shots).toBe(0);
    expect(s.rays).toBe(0);
    expect(s.mushrooms).toBe(0);
    expect(s.pendingItemRolls).toHaveLength(1);
    expect(arena.events).toContainEqual(
      expect.objectContaining({ type: "itemRoll", id: "a", duration: SOLO.itemRollDelaySeconds }),
    );

    run(arena, Math.ceil(SOLO.itemRollDelaySeconds / DT) + 1);
    expect(s.pendingItemRolls).toHaveLength(0);
    expect(s.shots + s.rays + s.mushrooms).toBe(1);
    expect(arena.events).toContainEqual(expect.objectContaining({ type: "itemAwarded", id: "a" }));
  });

  it("roulette avoids capped items", () => {
    const arena = createArena(SOLO, "comecando", 91);
    const s = addHuman(arena, "a", "A");
    s.speed = 0;
    s.shots = SOLO.maxShots;
    s.rays = SOLO.maxRays;
    s.pendingItemRolls.push({ timer: 0, x: s.headX, y: s.headY });

    stepArena(arena, DT, {});

    expect(s.shots).toBe(SOLO.maxShots);
    expect(s.rays).toBe(SOLO.maxRays);
    expect(s.mushrooms).toBe(1);
    expect(arena.events).toContainEqual(expect.objectContaining({ type: "itemAwarded", item: "mushroom" }));
  });

  it("firing spends a shot and launches a bolt; no ammo does nothing", () => {
    const arena = createArena(makeConfig({ botTarget: 0, foodTarget: 0 }), "comecando", 2);
    const a = addHuman(arena, "a", "A");
    a.speed = 0;

    stepArena(arena, DT, {}, new Set(["a"])); // no ammo
    expect(arena.projectiles).toHaveLength(0);
    expect(a.shots).toBe(0);

    a.shots = 2;
    stepArena(arena, DT, {}, new Set(["a"]));
    expect(arena.projectiles).toHaveLength(1);
    expect(a.shots).toBe(1); // one spent
  });

  it("a turbo mushroom gives a short escape speed boost", () => {
    const cfg = makeConfig({
      botTarget: 0,
      foodTarget: 0,
      spawnGraceSeconds: 0,
      challengeFirstDelaySeconds: 999,
      challengeIntervalSeconds: 999,
      collision: { wallMode: "soft", selfCollision: false, neckGraceSegments: 8 },
    });
    const arena = createArena(cfg, "comecando", 92);
    const a = addHuman(arena, "a", "A");
    a.speed = 100;
    a.heading = 0;
    a.targetHeading = 0;
    a.mushrooms = 1;
    const beforeX = a.headX;

    stepArena(arena, DT, {}, new Set(), new Set(), new Map(), new Set(["a"]));

    expect(a.mushrooms).toBe(0);
    expect(a.mushroomTurboTimer).toBeGreaterThan(cfg.mushroomTurboSeconds - DT - 0.001);
    expect(a.headX - beforeX).toBeCloseTo(a.speed * cfg.mushroomTurboSpeedMultiplier * DT, 6);
    expect(arena.events).toContainEqual(
      expect.objectContaining({ type: "mushroomTurbo", id: "a", duration: cfg.mushroomTurboSeconds }),
    );

    run(arena, Math.ceil(cfg.mushroomTurboSeconds / DT) + 1);
    expect(a.mushroomTurboTimer).toBe(0);
  });

  it("a ray shrinks the nearest enemy to screw-size and restores after 10s", () => {
    const cfg = makeConfig({
      botTarget: 0,
      foodTarget: 0,
      spawnGraceSeconds: 0,
      challengeFirstDelaySeconds: 999,
      challengeIntervalSeconds: 999,
      collision: { wallMode: "soft", selfCollision: false, neckGraceSegments: 8 },
    });
    const arena = createArena(cfg, "comecando", 12);
    const rng = new Rng(arena.rngState);
    const a = createSnake(arena, { id: "a", name: "A", isBot: false }, rng);
    const b = createSnake(arena, { id: "b", name: "B", isBot: false }, rng);
    arena.snakes.push(a, b);
    a.speed = 0;
    b.speed = 120;
    a.spawnGrace = 0;
    b.spawnGrace = 0;
    a.headX = 1000;
    a.headY = 1000;
    b.headX = 1200;
    b.headY = 1000;
    b.heading = 0;
    b.targetHeading = 0;
    b.segmentCount = 20;
    seedTrail(b, cfg);
    recomputeSegments(b, cfg);
    a.rays = 1;
    const beforeX = b.headX;

    stepArena(arena, DT, {}, new Set(), new Set(["a"]));

    expect(a.rays).toBe(0);
    expect(b.alive).toBe(true);
    expect(b.segmentCount).toBe(cfg.minSegments);
    expect(b.raySpeedMultiplier).toBe(cfg.raySpeedMultiplier);
    expect(b.headX - beforeX).toBeCloseTo(b.speed * cfg.raySpeedMultiplier * DT, 6);
    expect(b.rayShrinkTimer).toBeGreaterThan(cfg.rayShrinkSeconds - DT - 0.001);
    expect(b.rayShrinkTimer).toBeLessThanOrEqual(cfg.rayShrinkSeconds);
    expect(b.rayRestoreSegments).toBe(20);
    expect(arena.events).toContainEqual(
      expect.objectContaining({
        type: "rayHit",
        shooterId: "a",
        victimId: "b",
        lost: 15,
        fromX: expect.any(Number),
        fromY: expect.any(Number),
      }),
    );

    run(arena, Math.ceil(cfg.rayShrinkSeconds / DT) + 1);
    expect(b.segmentCount).toBe(20);
    expect(b.rayShrinkTimer).toBe(0);
    expect(b.rayRestoreSegments).toBeNull();
    expect(b.raySpeedMultiplier).toBe(1);
  });

  it("a ray does not spend a charge when there is no target in range", () => {
    const cfg = makeConfig({ botTarget: 0, foodTarget: 0, spawnGraceSeconds: 0 });
    const arena = createArena(cfg, "comecando", 13);
    const rng = new Rng(arena.rngState);
    const a = createSnake(arena, { id: "a", name: "A", isBot: false }, rng);
    arena.snakes.push(a);
    a.speed = 0;
    a.spawnGrace = 0;
    a.headX = 1000;
    a.headY = 1000;
    a.rays = 1;

    stepArena(arena, DT, {}, new Set(), new Set(["a"]));

    expect(a.rays).toBe(1);
    expect(arena.events.some((e) => e.type === "rayHit" || e.type === "rayBlocked")).toBe(false);
  });

  it("a shield blocks a ray and consumes the charge", () => {
    const cfg = makeConfig({ botTarget: 0, foodTarget: 0, spawnGraceSeconds: 0 });
    const arena = createArena(cfg, "comecando", 14);
    const rng = new Rng(arena.rngState);
    const a = createSnake(arena, { id: "a", name: "A", isBot: false }, rng);
    const b = createSnake(arena, { id: "b", name: "B", isBot: false }, rng);
    arena.snakes.push(a, b);
    for (const s of [a, b]) {
      s.speed = 0;
      s.spawnGrace = 0;
    }
    a.headX = 1000;
    a.headY = 1000;
    b.headX = 1200;
    b.headY = 1000;
    b.heading = 0;
    b.targetHeading = 0;
    b.segmentCount = 20;
    b.challengeShield = cfg.challengeShieldSeconds;
    seedTrail(b, cfg);
    recomputeSegments(b, cfg);
    a.rays = 1;

    stepArena(arena, DT, {}, new Set(), new Set(["a"]));

    expect(a.rays).toBe(0);
    expect(b.alive).toBe(true);
    expect(b.segmentCount).toBe(20);
    expect(arena.events).toContainEqual(
      expect.objectContaining({
        type: "rayBlocked",
        shooterId: "a",
        victimId: "b",
        fromX: expect.any(Number),
        fromY: expect.any(Number),
      }),
    );
  });

  it("a bolt trims 30% from a grown enemy and scatters the lost mass near the shooter", () => {
    const cfg = makeConfig({ botTarget: 0, foodTarget: 0, spawnGraceSeconds: 0 });
    const arena = createArena(cfg, "comecando", 3);
    const rng = new Rng(arena.rngState);
    const a = createSnake(arena, { id: "a", name: "A", isBot: false }, rng);
    const b = createSnake(arena, { id: "b", name: "B", isBot: false }, rng);
    arena.snakes.push(a, b);
    for (const s of [a, b]) {
      s.speed = 0;
      s.spawnGrace = 0;
    }
    a.headX = 1000;
    a.headY = 1000;
    a.heading = 0; // facing +x, straight at b
    b.headX = 1300;
    b.headY = 1000;
    b.heading = 0;
    b.targetHeading = 0;
    b.segmentCount = 20;
    seedTrail(b, cfg);
    recomputeSegments(b, cfg);
    a.shots = 1;

    stepArena(arena, DT, {}, new Set(["a"]));
    for (let i = 0; i < 40 && b.segmentCount === 20; i++) stepArena(arena, DT, {});

    expect(b.alive).toBe(true);
    expect(b.deathReason).toBeNull();
    expect(b.segmentCount).toBe(14);
    expect(a.alive).toBe(true);
    expect(a.kills).toBe(0);
    expect(arena.deathFood.reduce((sum, o) => sum + o.growth, 0)).toBe(6);
    expect(arena.deathFood.every((o) => o.sourceId === "b")).toBe(true);
    expect(arena.deathFood.every((o) => o.availableTick !== undefined && o.availableTick <= arena.tick)).toBe(true);
    expect(
      arena.deathFood.every(
        (o) =>
          Math.hypot(o.x - a.headX, o.y - a.headY) <
            Math.hypot(o.x - b.headX, o.y - b.headY) &&
          Math.hypot(o.x - b.headX, o.y - b.headY) > cfg.snakeRadius * 5,
      ),
    ).toBe(true);
    expect(arena.events).toContainEqual(
      expect.objectContaining({ type: "shotHit", shooterId: "a", victimId: "b", lost: 6, killed: false }),
    );
  });

  it("shot-trimmed mass is food for other snakes, not for the snake that lost it", () => {
    const cfg = makeConfig({ botTarget: 0, foodTarget: 0, spawnGraceSeconds: 0 });
    const arena = createArena(cfg, "comecando", 3);
    const rng = new Rng(arena.rngState);
    const a = createSnake(arena, { id: "a", name: "A", isBot: false }, rng);
    const b = createSnake(arena, { id: "b", name: "B", isBot: false }, rng);
    const c = createSnake(arena, { id: "c", name: "C", isBot: false }, rng);
    arena.snakes.push(a, b, c);
    for (const s of [a, b, c]) {
      s.speed = 0;
      s.spawnGrace = 0;
    }
    a.headX = 1000;
    a.headY = 1000;
    a.heading = 0;
    b.headX = 1300;
    b.headY = 1000;
    b.heading = 0;
    b.targetHeading = 0;
    b.segmentCount = 20;
    seedTrail(b, cfg);
    recomputeSegments(b, cfg);
    c.headX = 200;
    c.headY = 200;
    a.shots = 1;

    stepArena(arena, DT, {}, new Set(["a"]));
    for (let i = 0; i < 40 && arena.deathFood.length === 0; i++) stepArena(arena, DT, {});

    const dropped = arena.deathFood[0];
    expect(dropped.sourceId).toBe("b");

    b.headX = dropped.x;
    b.headY = dropped.y;
    stepArena(arena, DT, {});
    expect(arena.deathFood).toContain(dropped);
    expect(b.segmentCount).toBe(14);

    b.headX = 1500;
    b.headY = 1500;
    c.headX = dropped.x;
    c.headY = dropped.y;
    const before = c.segmentCount;
    stepArena(arena, DT, {});
    expect(arena.deathFood).not.toContain(dropped);
    expect(c.segmentCount).toBe(before + dropped.growth);
  });

  it("bots do not chase their own shot-trimmed mass", () => {
    const cfg = makeConfig({ botTarget: 0, foodTarget: 0 });
    const arena = createArena(cfg, "comecando", 6);
    const rng = new Rng(arena.rngState);
    const bot = createSnake(arena, { id: "bot", name: "Bot", isBot: true }, rng);
    arena.snakes.push(bot);
    bot.headX = 800;
    bot.headY = 800;
    bot.heading = 0;
    bot.targetHeading = 0;
    bot.botTimer = 999;
    bot.botWanderHeading = 1.23;
    arena.deathFood.push({
      id: arena.nextOrbId++,
      x: 900,
      y: 800,
      radius: cfg.foodRadius * 1.6,
      colorIndex: bot.colorIndex,
      growth: cfg.deathFoodGrowth,
      sourceId: bot.id,
      availableTick: arena.tick,
    });

    updateBots(arena, DT, rng);

    expect(bot.targetHeading).toBe(bot.botWanderHeading);
  });

  it("a bolt kills an enemy that is still at original size", () => {
    const cfg = makeConfig({ botTarget: 0, foodTarget: 0, spawnGraceSeconds: 0 });
    const arena = createArena(cfg, "comecando", 3);
    const rng = new Rng(arena.rngState);
    const a = createSnake(arena, { id: "a", name: "A", isBot: false }, rng);
    const b = createSnake(arena, { id: "b", name: "B", isBot: false }, rng);
    arena.snakes.push(a, b);
    for (const s of [a, b]) {
      s.speed = 0;
      s.spawnGrace = 0;
    }
    a.headX = 1000;
    a.headY = 1000;
    a.heading = 0;
    b.headX = 1300;
    b.headY = 1000;
    b.segmentCount = cfg.startSegments;
    seedTrail(b, cfg);
    recomputeSegments(b, cfg);
    a.shots = 1;

    stepArena(arena, DT, {}, new Set(["a"]));
    for (let i = 0; i < 40 && b.alive; i++) stepArena(arena, DT, {});

    expect(b.alive).toBe(false);
    expect(b.deathReason).toBe("shot");
    expect(b.deathDebug?.reason).toBe("shot");
    expect(b.deathDebug?.nearestProjectile?.ownerId).toBe("a");
    expect(a.kills).toBe(1);
    expect(arena.events).toContainEqual(
      expect.objectContaining({ type: "shotHit", shooterId: "a", victimId: "b", killed: true }),
    );
  });

  it("spawn grace blocks a bolt", () => {
    const cfg = makeConfig({ botTarget: 0, foodTarget: 0, spawnGraceSeconds: 0 });
    const arena = createArena(cfg, "comecando", 3);
    const rng = new Rng(arena.rngState);
    const a = createSnake(arena, { id: "a", name: "A", isBot: false }, rng);
    const b = createSnake(arena, { id: "b", name: "B", isBot: false }, rng);
    arena.snakes.push(a, b);
    for (const s of [a, b]) s.speed = 0;
    a.headX = 1000;
    a.headY = 1000;
    a.heading = 0;
    b.headX = 1300;
    b.headY = 1000;
    b.spawnGrace = 5; // freshly spawned: protected
    a.shots = 1;

    stepArena(arena, DT, {}, new Set(["a"]));
    for (let i = 0; i < 40; i++) stepArena(arena, DT, {});

    expect(b.alive).toBe(true); // shielded
    expect(a.kills).toBe(0);
  });

  it("challenge shield blocks a bolt and then expires", () => {
    const cfg = makeConfig({ botTarget: 0, foodTarget: 0, spawnGraceSeconds: 0 });
    const arena = createArena(cfg, "comecando", 3);
    const rng = new Rng(arena.rngState);
    const a = createSnake(arena, { id: "a", name: "A", isBot: false }, rng);
    const b = createSnake(arena, { id: "b", name: "B", isBot: false }, rng);
    arena.snakes.push(a, b);
    for (const s of [a, b]) s.speed = 0;
    a.headX = 1000;
    a.headY = 1000;
    a.heading = 0;
    b.headX = 1300;
    b.headY = 1000;
    b.segmentCount = 20;
    b.challengeShield = cfg.challengeShieldSeconds;
    seedTrail(b, cfg);
    recomputeSegments(b, cfg);
    a.shots = 1;

    stepArena(arena, DT, {}, new Set(["a"]));
    for (let i = 0; i < 40 && arena.projectiles.length > 0; i++) stepArena(arena, DT, {});

    expect(b.alive).toBe(true);
    expect(b.segmentCount).toBe(20);
    expect(a.kills).toBe(0);
    expect(arena.events).toContainEqual(
      expect.objectContaining({ type: "shotBlocked", shooterId: "a", victimId: "b" }),
    );

    run(arena, Math.ceil(cfg.challengeShieldSeconds / DT) + 1);
    expect(b.challengeShield).toBe(0);
  });

  it("a bolt fizzles after its range with no target", () => {
    const arena = createArena(makeConfig({ botTarget: 0, foodTarget: 0 }), "comecando", 5);
    const a = addHuman(arena, "a", "A");
    a.speed = 0;
    a.headX = 1000;
    a.headY = 1000;
    a.heading = 0;
    a.shots = 1;

    stepArena(arena, DT, {}, new Set(["a"]));
    expect(arena.projectiles).toHaveLength(1);

    const ticks = Math.ceil(SOLO.projectileRangeSeconds / DT) + 3;
    for (let i = 0; i < ticks; i++) stepArena(arena, DT, {});
    expect(arena.projectiles).toHaveLength(0); // expired by lifetime
  });
});

describe("configurable collisions (§5)", () => {
  it("deadly walls end the run", () => {
    const arena = createArena(makeConfig(), "comecando", 8);
    const snake = addHuman(arena, "p1", "Eu");
    for (let i = 0; i < 3000 && snake.alive; i++) stepArena(arena, DT, { p1: 0 });
    expect(snake.alive).toBe(false);
    expect(snake.deathReason).toBe("wall");
  });

  it("soft walls clamp and never kill", () => {
    const arena = createArena(SOLO, "comecando", 8);
    const snake = addHuman(arena, "p1", "Eu");
    for (let i = 0; i < 800; i++) stepArena(arena, DT, { p1: 0 });
    expect(snake.alive).toBe(true);
    expect(snake.headX).toBeLessThanOrEqual(SOLO.worldWidth - SOLO.snakeRadius + 1e-6);
  });

  it("self-collision respects the neck grace and the on/off flag", () => {
    const cfg = makeConfig();
    const arena = createArena(cfg, "comecando", 8);
    const snake = addHuman(arena, "p1", "Eu");

    const headOverlap = () => {
      snake.segments = [{ x: snake.headX, y: snake.headY }];
      for (let i = 1; i <= 12; i++) snake.segments.push({ x: snake.headX, y: snake.headY });
    };

    cfg.collision.selfCollision = false;
    headOverlap();
    expect(isSelfHit(snake, cfg)).toBe(false);

    cfg.collision.selfCollision = true;
    cfg.collision.neckGraceSegments = 8;
    snake.segments = [{ x: snake.headX, y: snake.headY }];
    for (let i = 1; i <= 6; i++) snake.segments.push({ x: snake.headX, y: snake.headY });
    expect(isSelfHit(snake, cfg)).toBe(false);

    headOverlap();
    expect(isSelfHit(snake, cfg)).toBe(true);
  });

  it("quit ends a snake's run with reason 'quit'", () => {
    const arena = createArena(SOLO, "comecando", 8);
    const snake = addHuman(arena, "p1", "Eu");
    run(arena, 30);
    quitSnake(arena, "p1");
    expect(snake.alive).toBe(false);
    expect(snake.deathReason).toBe("quit");
  });
});

describe("bot population", () => {
  it("backfills to botTarget and yields a slot when a human joins", () => {
    const arena = createArena(makeConfig({ botTarget: 8 }), "praticando", 5);
    expect(arena.snakes.filter((s) => s.alive)).toHaveLength(8);
    expect(arena.snakes.every((s) => s.isBot)).toBe(true);

    addHuman(arena, "p1", "Eu");
    const alive = arena.snakes.filter((s) => s.alive);
    expect(alive).toHaveLength(8); // 1 human + 7 bots
    expect(alive.filter((s) => !s.isBot)).toHaveLength(1);
  });
});
