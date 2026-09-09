/**
 * WorldState — plain, serializable game state (PRD §7.2), multiplayer arena.
 *
 * The world is now an ARENA: many snakes (human + bot) roam one large field
 * eating plain food to grow. A single SHARED math challenge appears on a global
 * timer; each snake gets its own ring of answer orbs around its head, and only
 * the snake that eats the correct orb is boosted. Snakes can kill each other:
 * when a head touches another snake's body the body's owner dies and its mass is
 * scattered as "death food"; head-on, the longer snake survives (tie = both die).
 *
 * Hard rules for this file: no Phaser, no DOM, no methods inside the stored shape.
 * Everything here is structuredClone-able so it can travel over the wire.
 */

export type LevelId = "comecando" | "praticando" | "desafio";
export type Operator = "+" | "-" | "×";
/** What kind of question the periodic challenge poses. */
export type ChallengeKind = "math" | "letters" | "english";
/** Visual appearance only; it never changes simulation or collision behavior. */
export const SNAKE_SKIN_IDS = ["classic", "orange", "green", "colorful", "arms"] as const;
export type SnakeSkinId = (typeof SNAKE_SKIN_IDS)[number];
export type WallMode = "soft" | "deadly";
export type DeathReason = "wall" | "self" | "snake" | "quit" | "shot";
export type ChallengePhase = "idle" | "active";
export type RewardItem = "shot" | "ray" | "mushroom";

export interface CollisionConfig {
  wallMode: WallMode;
  /** If true, the head dies on hitting its own body (beyond the neck grace). */
  selfCollision: boolean;
  /** Number of segments right behind the head that are safe (so tight turns are ok). */
  neckGraceSegments: number;
}

/**
 * All gameplay tuning lives here and is passed *into* the core, never imported
 * from the game layer. Comes from game/constants.ts.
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

  // Plain food orbs (scattered over the whole arena)
  foodTarget: number; // how many to keep in the world
  foodRadius: number;
  foodGrowth: number; // segments gained per food orb
  foodScore: number;
  foodMinFromHead: number; // don't spawn food right on a head

  // Periodic challenge
  challengeKind: ChallengeKind; // "math" (default), "letters" (phonics), or "english"
  challengeIntervalSeconds: number; // idle gap between challenges
  challengeAnswerDelaySeconds: number; // short gap after a resolved answer
  challengeFirstDelaySeconds: number;
  challengeTimeoutSeconds: number; // time to answer before the orbs fade
  answerCount: number;
  englishMinAnswerCount: number;
  englishMaxAnswerCount: number;
  englishCorrectsPerExtraOption: number;
  answerRadius: number;
  answerSpawnRadius: number; // answer orbs spawn within this distance of the head
  answerMinSeparation: number;
  correctBoostSegments: number; // big growth for a correct answer
  correctBaseScore: number;
  wrongShrinkSegments: number; // gentle penalty

  // Item roulette: a correct answer reveals one of these rewards after a delay.
  itemRollDelaySeconds: number;
  shotsPerCorrect: number; // ammo granted per correct answer
  maxShots: number; // stockpile cap (can't hoard)
  shotDamageFraction: number; // fraction of body lost when a bolt hits a grown snake
  raysPerCorrect: number; // shrink-ray charges granted per correct answer
  maxRays: number; // stockpile cap for shrink rays
  rayShrinkSeconds: number; // how long the ray keeps the snake at screw-size
  raySpeedMultiplier: number; // movement multiplier while the ray effect is active
  rayRange: number; // max distance for instant shrink ray target selection
  mushroomsPerReward: number; // turbo mushrooms granted by one roulette result
  maxMushrooms: number; // stockpile cap for turbo mushrooms
  mushroomTurboSeconds: number; // short escape window
  mushroomTurboSpeedMultiplier: number; // movement multiplier while turbo is active
  projectileSpeed: number; // px/s (well above snake speed so it catches up)
  projectileRadius: number;
  projectileRangeSeconds: number; // lifetime before it fizzles (range = speed × this)
  challengeShieldSeconds: number; // correct-answer protection duration

  // Multiplayer arena
  botTarget: number; // keep at least this many snakes alive (humans + bots)
  maxSnakes: number; // hard cap on total snakes
  aoiRadius: number; // server only sends snakes whose head is within this of you
  deathFoodSpacing: number; // sample a dead snake's body every N px into food
  deathFoodGrowth: number; // segments gained per death-food orb
  deathFoodScore: number;
  respawnAfterDeath: boolean; // bots respawn; humans choose
  spawnGraceSeconds: number; // fresh/respawned snakes can't be eaten for this long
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
  label: string; // what the orb shows: a number ("5") or a letter ("A")
  isCorrect: boolean;
}

/** Special food dropped by a dead snake — worth more growth than plain food. */
export interface DeathFood extends Orb {
  growth: number;
  sourceId?: string; // when set, that snake cannot eat this mass back
  availableTick?: number; // lets newly dropped mass appear before it can be eaten
}

/** A flying shot earned by the item roulette. */
export interface Projectile {
  id: number;
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  ttl: number; // seconds of life left; fizzles at 0
}

export interface Challenge {
  kind: ChallengeKind;
  text: string; // prompt line: the math question, or the word in letters mode
  emoji: string | null; // letters mode: the picture; math: null
  answerLabel: string; // the correct answer as shown ("5" or "A")
  // math-only details (letters mode fills harmless defaults):
  operator: Operator;
  a: number;
  b: number;
  answer: number;
}

export interface DeathDebugSnake {
  id: string;
  name: string;
  isBot: boolean;
  length: number;
  shielded: boolean;
  headDistance: number;
  nearestBodySegmentIndex: number | null;
  nearestBodySegmentDistance: number | null;
  nearestBodySegment: Point | null;
  overlapMargin: number | null;
}

export interface DeathDebugProjectile {
  id: number;
  ownerId: string;
  x: number;
  y: number;
  distance: number;
  overlapMargin: number;
  ttl: number;
}

export interface DeathDebug {
  reason: DeathReason;
  tick: number;
  x: number;
  y: number;
  heading: number;
  speed: number;
  length: number;
  wall: {
    left: number;
    right: number;
    top: number;
    bottom: number;
    nearest: number;
  };
  nearestSnake: DeathDebugSnake | null;
  nearestProjectile: DeathDebugProjectile | null;
}

export interface PendingItemRoll {
  timer: number;
  x: number;
  y: number;
}

/**
 * One snake in the arena. Each is fully self-contained (own trail, scoring and
 * answer orbs) so a snake can be added/removed without touching the others.
 */
export interface SnakeState {
  id: string;
  name: string;
  isBot: boolean;
  colorIndex: number;
  skinId: SnakeSkinId;

  // Kinematics — authoritative.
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

  // Life.
  alive: boolean;
  deathReason: DeathReason | null;
  deathDebug: DeathDebug | null;
  spawnGrace: number; // seconds of spawn protection remaining (0 = vulnerable)
  challengeShield: number; // seconds of correct-answer shield remaining (0 = vulnerable)
  shots: number; // roulette ammo, ready to fire
  rays: number; // roulette shrink-ray charges, ready to use
  mushrooms: number; // earned turbo mushrooms, ready to use
  rayShrinkTimer: number; // seconds left in the temporary shrink effect
  rayRestoreSegments: number | null; // size to restore to when the effect ends
  raySpeedMultiplier: number; // speed multiplier while the temporary shrink effect is active
  mushroomTurboTimer: number; // seconds left in the temporary escape turbo

  // Scoring (per snake).
  score: number;
  streak: number;
  bestStreak: number;
  multiplier: number;
  correct: number;
  attempts: number;
  kills: number;

  // Per-snake challenge: each player answers questions for THEIR own age/kind,
  // on their own clock, while sharing one arena with everyone else.
  level: LevelId; // math difficulty for this snake
  challengeKind: ChallengeKind; // "math", "letters", or "english"
  challenge: Challenge | null;
  challengePhase: ChallengePhase; // idle (waiting) or active (answer orbs out)
  challengeTimer: number; // idle: time to next; active: time left to answer
  answers: AnswerOrb[]; // this snake's answer ring for its current challenge
  answered: boolean; // already resolved this challenge round?
  pendingItemRolls: PendingItemRoll[]; // Mario-Kart-style rewards waiting to reveal

  // Bot steering memory (deterministic; unused for humans).
  botTimer: number;
  botWanderHeading: number;
}

export type SimEvent =
  | { type: "food"; id: string; x: number; y: number }
  | { type: "challengeStart"; id: string }
  | {
      type: "correct";
      id: string;
      gained: number;
      boost: number;
      multiplier: number;
      streak: number;
      x: number;
      y: number;
    }
  | { type: "wrong"; id: string; correctValue: string; x: number; y: number }
  | { type: "challengeExpire"; id: string }
  | { type: "speedUp"; id: string; speed: number }
  | { type: "itemRoll"; id: string; x: number; y: number; duration: number }
  | { type: "itemAwarded"; id: string; item: RewardItem; x: number; y: number }
  | { type: "mushroomTurbo"; id: string; x: number; y: number; duration: number }
  | { type: "kill"; killerId: string; victimId: string; x: number; y: number }
  | { type: "fire"; id: string; x: number; y: number; heading: number }
  | { type: "shotHit"; shooterId: string; victimId: string; x: number; y: number; lost: number; killed: boolean }
  | { type: "shotBlocked"; shooterId: string; victimId: string; x: number; y: number }
  | {
      type: "rayHit";
      shooterId: string;
      victimId: string;
      fromX: number;
      fromY: number;
      x: number;
      y: number;
      lost: number;
    }
  | {
      type: "rayBlocked";
      shooterId: string;
      victimId: string;
      fromX: number;
      fromY: number;
      x: number;
      y: number;
    }
  | { type: "dead"; id: string; reason: DeathReason; x: number; y: number; debug: DeathDebug };

export interface ArenaState {
  config: SimConfig;
  level: LevelId;

  snakes: SnakeState[];

  // Plain food field + special death food.
  food: Orb[];
  deathFood: DeathFood[];
  projectiles: Projectile[]; // math-shot bolts in flight
  nextOrbId: number;

  // Challenges are per-snake now (see SnakeState); `level` here is just the
  // default difficulty for bots and the speed profile.

  botSeq: number; // per-arena counter for deterministic bot ids/names
  elapsed: number; // seconds the arena has been running
  tick: number;

  rngState: number;
  events: SimEvent[];
}
