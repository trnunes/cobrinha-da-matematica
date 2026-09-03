/** Game-layer shared types (Phaser side). */
import type { ChallengeKind, CollisionConfig, DeathReason, LevelId, SnakeSkinId } from "../core/WorldState";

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
  collision: CollisionConfig;
  /** Online = real multiplayer via PartyKit; offline = local arena with bots. */
  online: boolean;
  name: string;
  skinId?: SnakeSkinId;
  /** Periodic challenge type: math (default), letters (phonics), or english. */
  challengeKind?: ChallengeKind;
}

/** Data passed GameScene → GameOverScene. */
export interface GameOverData {
  level: LevelId;
  collision: CollisionConfig;
  online: boolean;
  name: string;
  skinId: SnakeSkinId;
  /** Challenge type, so "Jogar de novo" replays the same mode. */
  challengeKind: ChallengeKind;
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
