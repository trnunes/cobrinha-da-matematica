import { describe, expect, it } from "vitest";
import {
  BackgroundMusic,
  MUSIC_BPM,
  MUSIC_MASTER_VOLUME,
  MUSIC_TITLE,
  midiToFrequency,
} from "./BackgroundMusic";

describe("background music", () => {
  it("uses the chosen original track metadata", () => {
    expect(MUSIC_TITLE).toBe("Voltinhas no Jardim");
    expect(MUSIC_BPM).toBe(108);
    expect(MUSIC_MASTER_VOLUME).toBe(0.32);
  });

  it("tunes MIDI notes to concert pitch", () => {
    expect(midiToFrequency(69)).toBeCloseTo(440, 5);
    expect(midiToFrequency(72)).toBeCloseTo(523.25, 1);
  });

  it("offers a persistent user-facing music toggle", () => {
    const music = new BackgroundMusic();
    expect(music.isEnabled()).toBe(true);
    expect(music.label()).toContain("ligada");
    expect(music.toggle()).toBe(false);
    expect(music.label()).toContain("desligada");
  });
});
