/** Game-layer shared types (Phaser side). */
import type { LevelId } from "../core/WorldState";

export type DeviceKind = "desktop" | "tablet" | "phone";
export type Orientation = "portrait" | "landscape";

export interface LayoutInfo {
  device: DeviceKind;
  orientation: Orientation;
  bubbleRadius: number;
}

export const SCENE_KEYS = {
  Boot: "BootScene",
  Start: "StartScene",
  Game: "GameScene",
  GameOver: "GameOverScene",
} as const;

/** Data passed StartScene → GameScene. */
export interface GameStartData {
  level: LevelId;
}

/** Data passed GameScene → GameOverScene. */
export interface GameOverData {
  level: LevelId;
  score: number;
  correct: number;
  attempts: number;
  bestStreak: number;
  stars: number;
  accuracy: number;
  isNewRecord: boolean;
}
