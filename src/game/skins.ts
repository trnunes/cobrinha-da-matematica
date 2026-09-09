import type { SnakeSkinId } from "../core/WorldState";
import { PALETTE, TEXTURE } from "./constants";

export interface SnakeSkinVisual {
  id: SnakeSkinId;
  label: string;
  fill: number;
  headTexture: string;
  bodyTexture: string;
  faceTexture: string | null;
  tintWithPlayerColor: boolean;
  headScale: number;
  bodyScale: number;
  rotateBody: boolean;
  tailTexture: string | null;
  tailScale: number;
  accentBodyTexture: string | null;
  accentFromTail: number;
  accessoryTexture: string | null;
  accessoryScale: number;
  accessorySegmentIndex: number;
  previewBodyTextures: readonly string[];
}

export interface SnakeBodyVisual {
  texture: string;
  scale: number;
}

/**
 * The custom skins are code-drawn interpretations of skins/skin1.jpeg through
 * skins/skin4.jpeg. Keeping the runtime art procedural matches the existing
 * generated-asset pipeline while preserving the original drawings untouched.
 */
export const SNAKE_SKINS: readonly SnakeSkinVisual[] = [
  {
    id: "classic",
    label: "Clássica",
    fill: PALETTE.primary,
    headTexture: TEXTURE.snakeHeadBase,
    bodyTexture: TEXTURE.snakeBodyBase,
    faceTexture: TEXTURE.snakeEyes,
    tintWithPlayerColor: true,
    headScale: 1,
    bodyScale: 1,
    rotateBody: false,
    tailTexture: null,
    tailScale: 1,
    accentBodyTexture: null,
    accentFromTail: 0,
    accessoryTexture: null,
    accessoryScale: 1,
    accessorySegmentIndex: 0,
    previewBodyTextures: [TEXTURE.snakeBodyBase, TEXTURE.snakeBodyBase],
  },
  {
    id: "orange",
    label: "Laranjinha",
    fill: 0xf59e0b,
    headTexture: TEXTURE.orangeSnakeHead,
    bodyTexture: TEXTURE.orangeSnakeBody,
    faceTexture: null,
    tintWithPlayerColor: false,
    headScale: 1,
    bodyScale: 1,
    rotateBody: false,
    tailTexture: null,
    tailScale: 1,
    accentBodyTexture: null,
    accentFromTail: 0,
    accessoryTexture: null,
    accessoryScale: 1,
    accessorySegmentIndex: 0,
    previewBodyTextures: [TEXTURE.orangeSnakeBody, TEXTURE.orangeSnakeBody],
  },
  {
    id: "green",
    label: "Verdinha",
    fill: 0x65a30d,
    headTexture: TEXTURE.greenSnakeHead,
    bodyTexture: TEXTURE.greenSnakeBody,
    faceTexture: null,
    tintWithPlayerColor: false,
    headScale: 1,
    bodyScale: 1.12,
    rotateBody: false,
    tailTexture: null,
    tailScale: 1,
    accentBodyTexture: null,
    accentFromTail: 0,
    accessoryTexture: null,
    accessoryScale: 1,
    accessorySegmentIndex: 0,
    previewBodyTextures: [TEXTURE.greenSnakeBody, TEXTURE.greenSnakeBody],
  },
  {
    id: "colorful",
    label: "Coloridinha",
    fill: 0x0f9f9a,
    headTexture: TEXTURE.colorfulSnakeHead,
    bodyTexture: TEXTURE.colorfulSnakeBody,
    faceTexture: null,
    tintWithPlayerColor: false,
    headScale: 1.52,
    bodyScale: 1.08,
    rotateBody: true,
    tailTexture: TEXTURE.colorfulSnakeTail,
    tailScale: 1.2,
    accentBodyTexture: TEXTURE.colorfulSnakeAccent,
    accentFromTail: 1,
    accessoryTexture: null,
    accessoryScale: 1,
    accessorySegmentIndex: 0,
    previewBodyTextures: [
      TEXTURE.colorfulSnakeTail,
      TEXTURE.colorfulSnakeAccent,
      TEXTURE.colorfulSnakeBody,
    ],
  },
  {
    id: "arms",
    label: "Bracinhos",
    fill: 0x075985,
    headTexture: TEXTURE.armsSnakeHead,
    bodyTexture: TEXTURE.armsSnakeBody,
    faceTexture: null,
    tintWithPlayerColor: false,
    headScale: 1.18,
    bodyScale: 1.04,
    rotateBody: true,
    tailTexture: TEXTURE.armsSnakeTail,
    tailScale: 0.76,
    accentBodyTexture: null,
    accentFromTail: 0,
    accessoryTexture: TEXTURE.armsSnakeAccessory,
    accessoryScale: 4.8,
    accessorySegmentIndex: 2,
    previewBodyTextures: [TEXTURE.armsSnakeTail, TEXTURE.armsSnakeBody],
  },
] as const;

export function getSnakeSkin(id: SnakeSkinId | undefined): SnakeSkinVisual {
  return SNAKE_SKINS.find((skin) => skin.id === id) ?? SNAKE_SKINS[0];
}

/** Resolve special tail/accent pieces without leaking skin rules into rendering. */
export function getSnakeBodyVisual(
  skin: SnakeSkinVisual,
  bodyIndex: number,
  bodyCount: number,
): SnakeBodyVisual {
  if (skin.tailTexture && bodyIndex === bodyCount - 1) {
    return { texture: skin.tailTexture, scale: skin.bodyScale * skin.tailScale };
  }
  if (
    skin.accentBodyTexture &&
    bodyIndex === bodyCount - 1 - skin.accentFromTail
  ) {
    return { texture: skin.accentBodyTexture, scale: skin.bodyScale };
  }
  return { texture: skin.bodyTexture, scale: skin.bodyScale };
}

export function isSnakeSkinId(value: unknown): value is SnakeSkinId {
  return SNAKE_SKINS.some((skin) => skin.id === value);
}
