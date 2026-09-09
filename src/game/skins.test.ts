import { describe, expect, it } from "vitest";
import { SNAKE_SKIN_IDS } from "../core/WorldState";
import { TEXTURE } from "./constants";
import { getSnakeBodyVisual, getSnakeSkin, isSnakeSkinId, SNAKE_SKINS } from "./skins";

describe("snake skin registry", () => {
  it("offers every authoritative skin exactly once", () => {
    expect(SNAKE_SKINS.map((skin) => skin.id)).toEqual(SNAKE_SKIN_IDS);
    expect(new Set(SNAKE_SKINS.map((skin) => skin.id)).size).toBe(SNAKE_SKINS.length);
    expect(isSnakeSkinId("colorful")).toBe(true);
    expect(isSnakeSkinId("arms")).toBe(true);
  });

  it("preserves skin 3's blue, pink, and red-green sequence at the tail", () => {
    const skin = getSnakeSkin("colorful");
    expect(getSnakeBodyVisual(skin, 3, 6)).toEqual({
      texture: TEXTURE.colorfulSnakeBody,
      scale: skin.bodyScale,
    });
    expect(getSnakeBodyVisual(skin, 4, 6)).toEqual({
      texture: TEXTURE.colorfulSnakeAccent,
      scale: skin.bodyScale,
    });
    expect(getSnakeBodyVisual(skin, 5, 6)).toEqual({
      texture: TEXTURE.colorfulSnakeTail,
      scale: skin.bodyScale * skin.tailScale,
    });
  });

  it("keeps skin 4's tapered tail and arm overlay configured", () => {
    const skin = getSnakeSkin("arms");
    expect(getSnakeBodyVisual(skin, 5, 6)).toEqual({
      texture: TEXTURE.armsSnakeTail,
      scale: skin.bodyScale * skin.tailScale,
    });
    expect(skin.accessoryTexture).toBe(TEXTURE.armsSnakeAccessory);
    expect(skin.accessorySegmentIndex).toBeGreaterThan(0);
  });
});
