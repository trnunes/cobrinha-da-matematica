/**
 * constants.ts — single place to tune the game (§13) and the palette (§15).
 * Pure data + a SimConfig builder. No Phaser imports, so the core may read it.
 */

import type { LevelId, SimConfig } from "../core/WorldState";
import type { DeviceKind } from "./types";

export const LOGICAL_WIDTH = 960;
export const LOGICAL_HEIGHT = 640;

/** Friendly rounded font stack; falls back to safe system fonts (no web fonts). */
export const FONT_FAMILY =
  '"Baloo 2", "Nunito", "Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Palette (§15). Numbers for Phaser fills; use css() for text/style strings. */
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
  bubble: [0xfdb44b, 0x5ac8fa, 0xa78bfa, 0xff8fa3] as const,
  bubbleRing: 0xffffff,
  number: 0x0f172a,
  starFill: 0xffc93c,
  starEdge: 0xe0a100,
  sparkle: 0xffd166,
  primary: 0x34d399,
  primaryDark: 0x059669,
  onPrimary: 0xffffff,
  warn: 0xf59e0b,
  textDark: 0x0f172a,
  textSoft: 0x475569,
  panel: 0xffffff,
  white: 0xffffff,
} as const;

/** 0xRRGGBB → "#rrggbb" for text styles / CSS gradients. */
export const css = (n: number): string => "#" + (n & 0xffffff).toString(16).padStart(6, "0");

export const TEXTURE = {
  bg: "bg",
  snakeHead: "snake-head",
  snakeBody: "snake-body",
  bubble: ["bubble-0", "bubble-1", "bubble-2", "bubble-3"] as const,
  particle: "particle",
  star: "star",
  pause: "pause",
  touchRing: "touch-ring",
} as const;

/** Render z-order. */
export const DEPTH = {
  bg: 0,
  bubble: 10,
  snakeBody: 20,
  snakeHead: 60,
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

// ── §13 constants ────────────────────────────────────────────────────────────
export const RUN_DURATION_SECONDS = 60;
export const CORRECT_BASE_SCORE = 10;
export const WRONG_SCORE_PENALTY = 2;
export const CORRECT_GROWTH_SEGMENTS = 2;
export const WRONG_SHRINK_SEGMENTS = 1;
export const MIN_SNAKE_SEGMENTS = 4;
export const START_SNAKE_SEGMENTS = 6;
export const ANSWER_BUBBLE_COUNT = 4;
export const SNAKE_RADIUS = 11; // PRD 10..12
export const SEGMENT_SPACING = 11;
export const TURN_RATE = 8; // rad/s
export const SIM_TICK_HZ = 30;
export const SPEED_INCREASE_EVERY_CORRECT = 5;
export const SPEED_INCREASE_AMOUNT = 4;

export const SPEEDS: Record<LevelId, { base: number; max: number }> = {
  comecando: { base: 105, max: 125 },
  praticando: { base: 120, max: 145 },
  desafio: { base: 135, max: 165 },
};

/** Answer-bubble radius by device (§13). */
export const BUBBLE_RADIUS_BY_DEVICE: Record<DeviceKind, number> = {
  desktop: 44,
  tablet: 46,
  phone: 50,
};

export const MIN_TOUCH_BUTTON_SIZE = 56;
export const PAUSE_BUTTON_SIZE = 56;

export const HUD_HEIGHT = 112; // top band reserved for the question/HUD

/** Build the SimConfig handed to the core (bubbleRadius is device-dependent). */
export function makeSimConfig(bubbleRadius: number): SimConfig {
  return {
    arenaWidth: LOGICAL_WIDTH,
    arenaHeight: LOGICAL_HEIGHT,
    runDuration: RUN_DURATION_SECONDS,
    simTickHz: SIM_TICK_HZ,
    snakeRadius: SNAKE_RADIUS,
    startSegments: START_SNAKE_SEGMENTS,
    minSegments: MIN_SNAKE_SEGMENTS,
    segmentSpacing: SEGMENT_SPACING,
    turnRate: TURN_RATE,
    correctGrowth: CORRECT_GROWTH_SEGMENTS,
    wrongShrink: WRONG_SHRINK_SEGMENTS,
    correctBaseScore: CORRECT_BASE_SCORE,
    wrongPenalty: WRONG_SCORE_PENALTY,
    bubbleCount: ANSWER_BUBBLE_COUNT,
    bubbleRadius,
    speeds: SPEEDS,
    speedIncreaseEvery: SPEED_INCREASE_EVERY_CORRECT,
    speedIncreaseAmount: SPEED_INCREASE_AMOUNT,
    hudHeight: HUD_HEIGHT,
    bottomMargin: 28,
    sideMargin: 28,
    minBubbleFromHead: 120,
    bubbleSeparationPad: 30,
  };
}
