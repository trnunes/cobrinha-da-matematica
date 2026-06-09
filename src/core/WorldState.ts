/**
 * WorldState — the single, plain, serializable game state (PRD §7.2).
 *
 * Hard rules for this file:
 *  - No Phaser, no DOM, no classes-with-methods inside the stored shape.
 *  - Everything here is numbers / strings / arrays / plain objects, so a
 *    WorldState can be `structuredClone`d, JSON-stringified, snapshotted and
 *    (in v2) sent over the wire unchanged.
 */

export type LevelId = "comecando" | "praticando" | "desafio";
export type Operator = "+" | "-" | "×";
export type Phase = "playing" | "ended";

/**
 * All gameplay tuning lives in SimConfig and is *passed into* the core, never
 * imported from the game layer. This keeps `core/` fully decoupled (and in v2
 * lets a server own the config). Values come from game/constants.ts (§13).
 */
export interface SimConfig {
  arenaWidth: number;
  arenaHeight: number;
  runDuration: number; // seconds
  simTickHz: number;

  snakeRadius: number;
  startSegments: number;
  minSegments: number;
  segmentSpacing: number;
  turnRate: number; // radians per second

  correctGrowth: number;
  wrongShrink: number;
  correctBaseScore: number;
  wrongPenalty: number;

  bubbleCount: number;
  bubbleRadius: number; // device-dependent, chosen by the game layer

  speeds: Record<LevelId, { base: number; max: number }>;
  speedIncreaseEvery: number;
  speedIncreaseAmount: number;

  // Spawn region constraints
  hudHeight: number; // top band reserved for the question/HUD — no spawns here
  bottomMargin: number;
  sideMargin: number;
  minBubbleFromHead: number;
  bubbleSeparationPad: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Challenge {
  text: string; // "Quanto é 8 + 6?"
  operator: Operator;
  a: number;
  b: number;
  answer: number;
}

export interface Bubble {
  id: number;
  x: number;
  y: number;
  radius: number;
  value: number;
  isCorrect: boolean;
  colorIndex: number; // 0..3 — selects a fill from PALETTE.bubble
}

/**
 * Per-tick events the renderer reacts to (floating text, particles, sounds in
 * a later pass). They are produced deterministically and cleared each step.
 */
export type SimEvent =
  | {
      type: "correct";
      gained: number;
      multiplier: number;
      streak: number;
      x: number;
      y: number;
      value: number;
    }
  | { type: "wrong"; correctValue: number; x: number; y: number }
  | { type: "newChallenge" }
  | { type: "speedUp"; speed: number }
  | { type: "ended" };

export interface WorldState {
  config: SimConfig;
  level: LevelId;

  // Snake — authoritative position/heading.
  headX: number;
  headY: number;
  heading: number; // radians
  targetHeading: number; // radians (set by steer commands)
  speed: number;
  maxSpeed: number;
  snakeRadius: number;
  segmentCount: number;
  /** Recent head positions, newest first (index 0 ≈ current head). */
  trail: Point[];
  /** Rendered body chain along the trail; index 0 is the head. */
  segments: Point[];

  // Current question + answer bubbles.
  challenge: Challenge;
  bubbles: Bubble[];
  nextBubbleId: number;

  // Scoring.
  score: number;
  streak: number;
  bestStreak: number;
  multiplier: number;
  correct: number;
  attempts: number;

  // Time + phase.
  timeRemaining: number; // seconds
  phase: Phase;
  tick: number;

  // PRNG state (keeps the whole thing reproducible from a snapshot).
  rngState: number;

  // Ephemeral, regenerated every step (still plain data).
  events: SimEvent[];
}
