/** Game-layer shared types (Phaser side). */
import type { CollisionConfig, DeathReason, LevelId } from "../core/WorldState";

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
  Letters: "LetterScene",
} as const;

/** Data passed StartScene → GameScene. */
export interface GameStartData {
  level: LevelId;
  collision: CollisionConfig;
  /** Online = real multiplayer via PartyKit; offline = local arena with bots. */
  online: boolean;
  name: string;
}

/** Data passed GameScene → GameOverScene. */
export interface GameOverData {
  level: LevelId;
  collision: CollisionConfig;
  online: boolean;
  name: string;
  score: number;
  length: number;
  correct: number;
  attempts: number;
  bestStreak: number;
  kills: number;
  stars: number;
  accuracy: number;
  isNewRecord: boolean;
  reason: DeathReason | null;
}
