/**
 * WorldState — plain, serializable game state (PRD §7.2).
 *
 * Slither-style redesign: the snake roams a large world eating plain food orbs to
 * grow steadily; periodically a math challenge appears (answer orbs spawn near the
 * snake) and a correct answer gives a big growth boost. Collisions are
 * configurable (soft/deadly walls, optional self-collision) so we can A/B test.
 *
 * Hard rules for this file: no Phaser, no DOM, no methods inside the stored shape.
 */

export type LevelId = "comecando" | "praticando" | "desafio";
export type Operator = "+" | "-" | "×";
export type Phase = "playing" | "dead";
export type WallMode = "soft" | "deadly";
export type DeathReason = "wall" | "self" | "quit";
export type ChallengePhase = "idle" | "active";

export interface CollisionConfig {
  wallMode: WallMode;
  /** If true, the head dies on hitting its own body (beyond the neck grace). */
  selfCollision: boolean;
  /** Number of segments right behind the head that are safe (so tight turns are ok). */
  neckGraceSegments: number;
}

/**
 * All gameplay tuning lives here and is passed *into* the core, never imported
 * from the game layer. Comes from game/constants.ts (§13, retuned for slither).
 */
export interface SimConfig {
  worldWidth: number;
  worldHeight: number;
  simTickHz: number;

  snakeRadius: number;
  startSegments: number;
  minSegments: number;
  segmentSpacing: number;
  turnRate: number; // rad/s

  speeds: Record<LevelId, { base: number; max: number }>;
  speedIncreaseEvery: number; // correct answers per speed bump
  speedIncreaseAmount: number;

  collision: CollisionConfig;

  // Plain food orbs
  foodTarget: number; // how many to keep in the world
  foodRadius: number;
  foodGrowth: number; // segments gained per food orb
  foodScore: number;
  foodMinFromHead: number; // don't spawn food right on the head

  // Math challenge
  challengeIntervalSeconds: number; // idle gap between challenges
  challengeFirstDelaySeconds: number;
  challengeTimeoutSeconds: number; // time to answer before the orbs fade
  answerCount: number;
  answerRadius: number;
  answerSpawnRadius: number; // answer orbs spawn within this distance of the head
  answerMinSeparation: number;
  correctBoostSegments: number; // big growth for a correct answer
  correctBaseScore: number;
  wrongShrinkSegments: number; // gentle penalty
}

export interface Point {
  x: number;
  y: number;
}

export interface Orb {
  id: number;
  x: number;
  y: number;
  radius: number;
  colorIndex: number;
}

export interface AnswerOrb extends Orb {
  value: number;
  isCorrect: boolean;
}

export interface Challenge {
  text: string;
  operator: Operator;
  a: number;
  b: number;
  answer: number;
}

export type SimEvent =
  | { type: "food"; x: number; y: number }
  | { type: "challengeStart" }
  | {
      type: "correct";
      gained: number;
      boost: number;
      multiplier: number;
      streak: number;
      x: number;
      y: number;
      value: number;
    }
  | { type: "wrong"; correctValue: number; x: number; y: number }
  | { type: "challengeExpire" }
  | { type: "speedUp"; speed: number }
  | { type: "dead"; reason: DeathReason; x: number; y: number };

export interface WorldState {
  config: SimConfig;
  level: LevelId;

  // Snake — authoritative.
  headX: number;
  headY: number;
  heading: number;
  targetHeading: number;
  speed: number;
  maxSpeed: number;
  snakeRadius: number;
  segmentCount: number;
  trail: Point[];
  segments: Point[];

  // Plain food field.
  orbs: Orb[];
  nextOrbId: number;

  // Math challenge state machine.
  challengePhase: ChallengePhase;
  challenge: Challenge | null;
  answers: AnswerOrb[];
  challengeTimer: number; // idle: time to next; active: time left to answer

  // Scoring.
  score: number;
  streak: number;
  bestStreak: number;
  multiplier: number;
  correct: number;
  attempts: number;

  // Run state.
  elapsed: number; // seconds played (for stats)
  phase: Phase;
  deathReason: DeathReason | null;
  tick: number;

  rngState: number;
  events: SimEvent[];
}
