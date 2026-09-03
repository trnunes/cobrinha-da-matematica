import { describe, expect, it } from "vitest";
import {
  onboardingEntryStep,
  parsePlayPreference,
  preferredPlayMode,
} from "./OnboardingProfile";

describe("onboarding retention flow", () => {
  it("starts new players at age and returning players at their saved profile", () => {
    expect(onboardingEntryStep(null)).toBe("age");
    expect(onboardingEntryStep("0")).toBe("age");
    expect(onboardingEntryStep("1")).toBe("ready");
  });

  it("accepts only known play preferences", () => {
    expect(parsePlayPreference("online")).toBe("online");
    expect(parsePlayPreference("offline")).toBe("offline");
    expect(parsePlayPreference("invalid")).toBeNull();
  });

  it("repeats the last mode when available and falls back safely offline", () => {
    expect(preferredPlayMode(null, true)).toBe("online");
    expect(preferredPlayMode("offline", true)).toBe("offline");
    expect(preferredPlayMode("online", false)).toBe("offline");
  });
});
