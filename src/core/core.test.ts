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
import type { ArenaState, LevelId, SimConfig } from "./WorldState";
import { generateAnswerValues, generateChallenge } from "./rules/MathChallenge";
import { VOWELS, generateLetterAnswers, generateLetterChallenge } from "./rules/LetterChallenge";
import { computeStars, streakMultiplier } from "./rules/scoring";
import { isSelfHit, resolveSnakeCollisions } from "./rules/collision";
import { resolveAnswer } from "./rules/challenge";
import { recomputeSegments, seedTrail } from "./rules/movement";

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
    challengeFirstDelaySeconds: 2,
    challengeTimeoutSeconds: 9,
    answerCount: 4,
    answerRadius: 44,
    answerSpawnRadius: 180,
    answerMinSeparation: 118,
    correctBoostSegments: 6,
    correctBaseScore: 10,
    wrongShrinkSegments: 1,
    shotsPerCorrect: 1,
    maxShots: 3,
    projectileSpeed: 520,
    projectileRadius: 9,
    projectileRangeSeconds: 1.1,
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
    expect(snake.correct).toBe(1);
    expect(snake.score).toBe(SOLO.correctBaseScore);
    expect(snake.answered).toBe(true);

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

  it("letters mode: orbs carry letters and the correct one boosts + earns a shot", () => {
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
    expect(snake.shots).toBe(cfg.shotsPerCorrect);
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

  it("spawn grace protects a fresh snake from collisions, then expires", () => {
    // A just-spawned snake parked against a stationary snake's body: while its
    // grace is active stepArena must not kill it (even though its head is ramming);
    // once grace lapses, the collision death lands. Zero the speeds + re-seed the
    // bodies so the geometry is stable and predictable each tick.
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

    for (let i = 0; i < Math.ceil(3 / DT) + 2 && fresh.alive; i++) {
      pin();
      stepArena(arena, DT, {});
    }
    expect(fresh.alive).toBe(false); // grace lapsed → collision kills the rammer
    expect(wall.alive).toBe(true); // it never rammed anyone
  });

  it("a dead snake scatters into death-food", () => {
    const arena = createArena(makeConfig(), "comecando", 8); // deadly walls, no bots
    const snake = addHuman(arena, "p1", "Eu");
    // Drive straight into the right wall.
    for (let i = 0; i < 3000 && snake.alive; i++) stepArena(arena, DT, { p1: 0 });
    expect(snake.alive).toBe(false);
    expect(snake.deathReason).toBe("wall");
    expect(arena.deathFood.length).toBeGreaterThan(0);
  });
});

describe("math shooting", () => {
  it("a correct answer earns a shot, capped at maxShots", () => {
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
    expect(s.shots).toBe(SOLO.shotsPerCorrect);
    for (let i = 0; i < 10; i++) eatCorrect();
    expect(s.shots).toBe(SOLO.maxShots); // can't hoard past the cap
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

  it("a bolt kills an enemy and credits the shooter, never its owner", () => {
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
    a.shots = 1;

    stepArena(arena, DT, {}, new Set(["a"]));
    for (let i = 0; i < 40 && b.alive; i++) stepArena(arena, DT, {});

    expect(b.alive).toBe(false);
    expect(b.deathReason).toBe("shot");
    expect(a.alive).toBe(true);
    expect(a.kills).toBe(1);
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
