export const ONBOARDING_COMPLETE_KEY = "cobrinha-onboarding-complete";
export const PLAY_MODE_KEY = "cobrinha-last-play-mode";

export type PlayPreference = "online" | "offline";
export type OnboardingEntryStep = "age" | "ready";

/** New players configure age and subject; returning players resume at their saved profile. */
export function onboardingEntryStep(storedComplete: string | null): OnboardingEntryStep {
  return storedComplete === "1" ? "ready" : "age";
}

export function parsePlayPreference(value: string | null): PlayPreference | null {
  return value === "online" || value === "offline" ? value : null;
}

/** Online is the default first experience; a returning player gets their last mode. */
export function preferredPlayMode(
  saved: PlayPreference | null,
  onlineAvailable: boolean,
): PlayPreference {
  if (!onlineAvailable) return "offline";
  return saved ?? "online";
}
