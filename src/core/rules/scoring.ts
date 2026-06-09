/**
 * scoring.ts — pure scoring formulas (§13 constants, §9 Prompt F stars).
 * No state mutation here; the Simulation calls these and applies the result.
 */

/** Streak → score multiplier brackets (§13). */
export function streakMultiplier(streak: number): number {
  if (streak >= 10) return 4;
  if (streak >= 6) return 3;
  if (streak >= 3) return 2;
  return 1;
}

/** "Super sequência!" kicks in at the top bracket. */
export function isSuperStreak(streak: number): boolean {
  return streak >= 10;
}

export function accuracyOf(correct: number, attempts: number): number {
  return attempts > 0 ? correct / attempts : 0;
}

/**
 * Star rating (§9 Prompt F):
 *  3★ ≥85% & ≥8 correct · 2★ ≥65% & ≥5 · 1★ ≥1 correct · 0★ otherwise.
 */
export function computeStars(correct: number, attempts: number): number {
  const accuracy = accuracyOf(correct, attempts);
  if (accuracy >= 0.85 && correct >= 8) return 3;
  if (accuracy >= 0.65 && correct >= 5) return 2;
  if (correct >= 1) return 1;
  return 0;
}
