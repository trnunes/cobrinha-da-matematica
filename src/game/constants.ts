/**
 * constants.ts — single place to tune the game and the palette (§15).
 * Pure data + a SimConfig builder. No Phaser imports, so the core may read it.
 */

import type { ChallengeKind, CollisionConfig, LevelId, SimConfig } from "../core/WorldState";
import type { DeviceKind } from "./types";

/** Camera viewport (logical) — the world itself is much bigger (WORLD_*). */
export const LOGICAL_WIDTH = 960;
export const LOGICAL_HEIGHT = 640;

/** Friendly rounded font stack; falls back to safe system fonts (no web fonts). */
export const FONT_FAMILY =
  '"Baloo 2", "Nunito", "Trebuchet MS", "Segoe UI", system-ui, sans-serif';

export const PALETTE = {
  bgTop: 0xdcebff,
  bgBottom: 0xe7e0ff,
  grid: 0xc9d8f0,
  decor: 0xb9c9e8,
  snake: 0x34d399,
  snakeEdge: 0x10b981,
  snakeBelly: 0xa7f3d0,
  eye: 0xffffff,
  pupil: 0x1f2937,
  bubble: [0xff9f1c, 0x00b4d8, 0x9b5de5, 0xff4d6d] as const,
  food: [0xff9f1c, 0x00b4d8, 0x9b5de5, 0xff4d6d, 0x32d74b] as const,
  bubbleRing: 0xffffff,
  number: 0x0f172a,
  starFill: 0xffc93c,
  starEdge: 0xe0a100,
  sparkle: 0xffd166,
  primary: 0x34d399,
  primaryDark: 0x059669,
  onPrimary: 0xffffff,
  warn: 0xf59e0b,
  danger: 0xf472b6,
  textDark: 0x0f172a,
  textSoft: 0x475569,
  panel: 0xffffff,
  white: 0xffffff,
} as const;

export const css = (n: number): string => "#" + (n & 0xffffff).toString(16).padStart(6, "0");

export const TEXTURE = {
  bg: "bg",
  gridTile: "grid-tile",
  food: "food",
  snakeHead: "snake-head",
  snakeBody: "snake-body",
  snakeHeadBase: "snake-head-base", // neutral white head, tinted per snake
  snakeBodyBase: "snake-body-base", // neutral white body, tinted per snake
  snakeEyes: "snake-eyes", // untinted eyes/smile overlay drawn on the head
  orangeSnakeHead: "snake-head-orange-drawing",
  orangeSnakeBody: "snake-body-orange-drawing",
  greenSnakeHead: "snake-head-green-drawing",
  greenSnakeBody: "snake-body-green-drawing",
  colorfulSnakeHead: "snake-head-colorful-drawing",
  colorfulSnakeBody: "snake-body-colorful-drawing",
  colorfulSnakeAccent: "snake-body-colorful-accent-drawing",
  colorfulSnakeTail: "snake-tail-colorful-drawing",
  armsSnakeHead: "snake-head-arms-drawing",
  armsSnakeBody: "snake-body-arms-drawing",
  armsSnakeTail: "snake-tail-arms-drawing",
  armsSnakeAccessory: "snake-accessory-arms-drawing",
  bubble: ["bubble-0", "bubble-1", "bubble-2", "bubble-3"] as const,
  particle: "particle",
  star: "star",
  pause: "pause",
  touchRing: "touch-ring",
  projectile: "projectile",
  fireButton: "fire-button",
  rayButton: "ray-button",
  mushroomButton: "mushroom-button",
  shield: "shield",
} as const;

/** Distinct snake colours (head + body tint), one per colorIndex (mod length). */
export const SNAKE_PALETTE = [
  0x34d399, // green
  0x00b4d8, // blue
  0x9b5de5, // purple
  0xff4d6d, // red-pink
  0xff9f1c, // orange
  0x22d3ee, // cyan
  0xf472b6, // rose
  0xfacc15, // yellow
] as const;

export const DEPTH = {
  bg: 0,
  worldBorder: 2,
  food: 8,
  deathFood: 9,
  answer: 12,
  snakeBody: 20,
  snakeAccessory: 58,
  snakeHead: 60,
  snakeEyes: 61,
  selfRing: 19,
  nameTag: 62,
  shield: 63, // armor ring drawn on top of a protected head
  projectile: 66, // bolts fly above snakes
  ray: 67,
  touchRing: 70,
  particle: 80,
  floatingText: 90,
  hud: 200,
  pauseButton: 210,
  pausePanel: 250,
  overlay: 300,
} as const;

export interface LevelMeta {
  id: LevelId;
  label: string;
  desc: string;
  blurb: string;
}

export const LEVELS: LevelMeta[] = [
  { id: "comecando", label: "Começando", desc: "+ e − até 10", blurb: "Vitórias rápidas!" },
  { id: "praticando", label: "Praticando", desc: "+ e − até 20", blurb: "Cálculo mental." },
  { id: "desafio", label: "Desafio", desc: "+, − e × fáceis", blurb: "Um pouco mais difícil." },
];

export const STORAGE_KEY = "cobrinha-matematica-progress";

// ── Tuning ────────────────────────────────────────────────────────────────────
export const SIM_TICK_HZ = 30;

// World (much larger than the viewport — camera follows the snake).
export const WORLD_WIDTH = 2600;
export const WORLD_HEIGHT = 2600;

// Snake
export const SNAKE_RADIUS = 12;
export const SEGMENT_SPACING = 12;
export const TURN_RATE = 8; // rad/s
export const START_SNAKE_SEGMENTS = 8;
export const MIN_SNAKE_SEGMENTS = 5;

export const SPEEDS: Record<LevelId, { base: number; max: number }> = {
  comecando: { base: 110, max: 135 },
  praticando: { base: 125, max: 155 },
  desafio: { base: 140, max: 175 },
};
export const SPEED_INCREASE_EVERY_CORRECT = 3;
export const SPEED_INCREASE_AMOUNT = 4;

// Collisions (configurable — chosen on the start screen, §"A/B test")
export const NECK_GRACE_SEGMENTS = 8;
export const DEFAULT_COLLISION: CollisionConfig = {
  wallMode: "deadly",
  selfCollision: false,
  neckGraceSegments: NECK_GRACE_SEGMENTS,
};

// Food — flavour + a tiny score, but NOT how you grow. Math is the only real
// engine of length now (see CORRECT_BOOST_SEGMENTS), so grazing can't out-pace
// answering questions. Plenty of orbs still dot the world to keep it lively.
export const FOOD_TARGET = 140;
export const FOOD_RADIUS = 9;
export const FOOD_GROWTH = 0; // grazing no longer lengthens the snake
export const FOOD_SCORE = 1;
export const FOOD_MIN_FROM_HEAD = 60;

// Math challenge — the protagonist. A correct answer is the dominant source of
// length (and therefore of who eats whom), dwarfing food and rivalling a kill.
export const CHALLENGE_INTERVAL_SECONDS = 12;
export const CHALLENGE_ANSWER_DELAY_SECONDS = 3;
export const CHALLENGE_FIRST_DELAY_SECONDS = 5;
export const CHALLENGE_TIMEOUT_SECONDS = 18; // doubled — the countdown was stressing kids
export const ANSWER_COUNT = 4;
export const ENGLISH_MIN_ANSWER_COUNT = 3;
export const ENGLISH_MAX_ANSWER_COUNT = 6;
export const ENGLISH_CORRECTS_PER_EXTRA_OPTION = 2;
export const ANSWER_SPAWN_RADIUS = 240;
export const CORRECT_BOOST_SEGMENTS = 8; // big, deliberate growth for thinking
export const CORRECT_BASE_SCORE = 10;
export const WRONG_SHRINK_SEGMENTS = 1;

// A freshly spawned or respawned snake can't be eaten for this long, so a small
// snake gets a moment to find its footing (and answer) before a big one strikes.
export const SPAWN_GRACE_SECONDS = 3;

// Item roulette: a correct answer reveals one combat/escape item after a short delay.
// Shots trim grown snakes and only finish snakes already back at their original size.
export const SHOTS_PER_CORRECT = 1;
export const MAX_SHOTS = 3; // stockpile cap — earn, then spend
export const SHOT_DAMAGE_FRACTION = 0.3;
export const RAYS_PER_CORRECT = 1;
export const MAX_RAYS = 2;
export const RAY_SHRINK_SECONDS = 10;
export const RAY_SPEED_MULTIPLIER = 0.8;
export const RAY_RANGE = 640;
export const ITEM_ROLL_DELAY_SECONDS = 1;
export const MUSHROOMS_PER_REWARD = 1;
export const MAX_MUSHROOMS = 2;
export const MUSHROOM_TURBO_SECONDS = 3.5;
export const MUSHROOM_TURBO_SPEED_MULTIPLIER = 2.175;
export const CHALLENGE_SHIELD_SECONDS = 2;
export const PROJECTILE_SPEED = 520; // px/s
export const PROJECTILE_RADIUS = 9;
export const PROJECTILE_RANGE_SECONDS = 1.1; // ~570px of reach before it fizzles

// Multiplayer arena
export const BOT_TARGET = 10; // keep ~this many snakes alive (humans + bots)
export const MAX_SNAKES = 24; // hard cap on total snakes in the arena
export const AOI_RADIUS = 1500; // only snakes/food within this of you are sent
export const DEATH_FOOD_SPACING = 26; // sample a dead snake's body every N px
export const DEATH_FOOD_GROWTH = 2; // segments gained per death-food orb
export const DEATH_FOOD_SCORE = 3;
export const RESPAWN_AFTER_DEATH = true;

/** Answer-orb radius by device (§13). */
export const BUBBLE_RADIUS_BY_DEVICE: Record<DeviceKind, number> = {
  desktop: 42,
  tablet: 46,
  phone: 50,
};

export const MIN_TOUCH_BUTTON_SIZE = 56;
export const PAUSE_BUTTON_SIZE = 56;
export const HUD_HEIGHT = 112; // top band for the challenge banner / HUD

/** Build the SimConfig handed to the core. */
export function makeSimConfig(
  collision: CollisionConfig,
  answerRadius: number,
  challengeKind: ChallengeKind = "math",
): SimConfig {
  return {
    challengeKind,
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    simTickHz: SIM_TICK_HZ,
    snakeRadius: SNAKE_RADIUS,
    startSegments: START_SNAKE_SEGMENTS,
    minSegments: MIN_SNAKE_SEGMENTS,
    segmentSpacing: SEGMENT_SPACING,
    turnRate: TURN_RATE,
    speeds: SPEEDS,
    speedIncreaseEvery: SPEED_INCREASE_EVERY_CORRECT,
    speedIncreaseAmount: SPEED_INCREASE_AMOUNT,
    collision,
    foodTarget: FOOD_TARGET,
    foodRadius: FOOD_RADIUS,
    foodGrowth: FOOD_GROWTH,
    foodScore: FOOD_SCORE,
    foodMinFromHead: FOOD_MIN_FROM_HEAD,
    challengeIntervalSeconds: CHALLENGE_INTERVAL_SECONDS,
    challengeAnswerDelaySeconds: CHALLENGE_ANSWER_DELAY_SECONDS,
    challengeFirstDelaySeconds: CHALLENGE_FIRST_DELAY_SECONDS,
    challengeTimeoutSeconds: CHALLENGE_TIMEOUT_SECONDS,
    answerCount: ANSWER_COUNT,
    englishMinAnswerCount: ENGLISH_MIN_ANSWER_COUNT,
    englishMaxAnswerCount: ENGLISH_MAX_ANSWER_COUNT,
    englishCorrectsPerExtraOption: ENGLISH_CORRECTS_PER_EXTRA_OPTION,
    answerRadius,
    answerSpawnRadius: ANSWER_SPAWN_RADIUS,
    answerMinSeparation: answerRadius * 2 + 30,
    correctBoostSegments: CORRECT_BOOST_SEGMENTS,
    correctBaseScore: CORRECT_BASE_SCORE,
    wrongShrinkSegments: WRONG_SHRINK_SEGMENTS,
    itemRollDelaySeconds: ITEM_ROLL_DELAY_SECONDS,
    shotsPerCorrect: SHOTS_PER_CORRECT,
    maxShots: MAX_SHOTS,
    shotDamageFraction: SHOT_DAMAGE_FRACTION,
    raysPerCorrect: RAYS_PER_CORRECT,
    maxRays: MAX_RAYS,
    rayShrinkSeconds: RAY_SHRINK_SECONDS,
    raySpeedMultiplier: RAY_SPEED_MULTIPLIER,
    rayRange: RAY_RANGE,
    mushroomsPerReward: MUSHROOMS_PER_REWARD,
    maxMushrooms: MAX_MUSHROOMS,
    mushroomTurboSeconds: MUSHROOM_TURBO_SECONDS,
    mushroomTurboSpeedMultiplier: MUSHROOM_TURBO_SPEED_MULTIPLIER,
    projectileSpeed: PROJECTILE_SPEED,
    projectileRadius: PROJECTILE_RADIUS,
    projectileRangeSeconds: PROJECTILE_RANGE_SECONDS,
    challengeShieldSeconds: CHALLENGE_SHIELD_SECONDS,
    botTarget: BOT_TARGET,
    maxSnakes: MAX_SNAKES,
    aoiRadius: AOI_RADIUS,
    deathFoodSpacing: DEATH_FOOD_SPACING,
    deathFoodGrowth: DEATH_FOOD_GROWTH,
    deathFoodScore: DEATH_FOOD_SCORE,
    respawnAfterDeath: RESPAWN_AFTER_DEATH,
    spawnGraceSeconds: SPAWN_GRACE_SECONDS,
  };
}
