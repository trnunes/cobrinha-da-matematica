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
  bodyScale: number;
}

/**
 * The two custom skins are code-drawn interpretations of skins/skin1.jpeg and
 * skins/skin2.jpeg. Keeping the runtime art procedural matches the existing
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
    bodyScale: 1,
  },
  {
    id: "orange",
    label: "Laranjinha",
    fill: 0xf59e0b,
    headTexture: TEXTURE.orangeSnakeHead,
    bodyTexture: TEXTURE.orangeSnakeBody,
    faceTexture: null,
    tintWithPlayerColor: false,
    bodyScale: 1,
  },
  {
    id: "green",
    label: "Verdinha",
    fill: 0x65a30d,
    headTexture: TEXTURE.greenSnakeHead,
    bodyTexture: TEXTURE.greenSnakeBody,
    faceTexture: null,
    tintWithPlayerColor: false,
    bodyScale: 1.12,
  },
] as const;

export function getSnakeSkin(id: SnakeSkinId | undefined): SnakeSkinVisual {
  return SNAKE_SKINS.find((skin) => skin.id === id) ?? SNAKE_SKINS[0];
}

export function isSnakeSkinId(value: unknown): value is SnakeSkinId {
  return SNAKE_SKINS.some((skin) => skin.id === value);
}
