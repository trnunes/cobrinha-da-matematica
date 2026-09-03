import { describe, expect, it } from "vitest";
import { gameplayCameraZoom } from "./GameplayCamera";

describe("gameplay camera zoom", () => {
  it("shows more of the arena on phones", () => {
    expect(gameplayCameraZoom("phone")).toBe(0.85);
  });

  it("keeps tablet and desktop framing unchanged", () => {
    expect(gameplayCameraZoom("tablet")).toBe(1);
    expect(gameplayCameraZoom("desktop")).toBe(1);
  });
});
