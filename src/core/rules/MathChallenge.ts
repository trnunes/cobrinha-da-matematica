/**
 * MathChallenge — question + distractor generation for the three levels (§4).
 *
 * Hard rules (enforced + tested):
 *  - never a negative result; no division; no multi-step.
 *  - multiplication only in Desafio, only by 2,3,4,5,10, framed small.
 *  - 4 answer values: exactly one correct + three plausible distractors,
 *    all distinct, all >= 0, shuffled.
 */

import { Rng } from "../rng";
import type { Challenge, LevelId, Operator } from "../WorldState";

const MULT_FACTORS = [2, 3, 4, 5, 10] as const;

function makeChallenge(operator: Operator, a: number, b: number): Challenge {
  const answer =
    operator === "+" ? a + b : operator === "-" ? a - b : a * b;
  return {
    kind: "math",
    text: `Quanto é ${a} ${operator} ${b}?`,
    emoji: null,
    answerLabel: String(answer),
    operator,
    a,
    b,
    answer,
  };
}

function genComecando(rng: Rng): Challenge {
  if (rng.bool(0.6)) {
    // addition, sum <= 10 (fast wins)
    const a = rng.int(1, 9);
    const b = rng.int(1, 10 - a);
    return makeChallenge("+", a, b);
  }
  // easy subtraction, result >= 0
  const a = rng.int(3, 10);
  const b = rng.int(1, a);
  return makeChallenge("-", a, b);
}

function genPraticando(rng: Rng): Challenge {
  if (rng.bool(0.5)) {
    // addition, sum <= 20
    const a = rng.int(1, 15);
    const b = rng.int(1, Math.max(1, 20 - a));
    return makeChallenge("+", a, b);
  }
  // subtraction within 1..20
  const a = rng.int(5, 20);
  const b = rng.int(1, a);
  return makeChallenge("-", a, b);
}

function genDesafio(rng: Rng): Challenge {
  const r = rng.next();
  if (r < 0.35) {
    // addition up to 30
    const a = rng.int(5, 25);
    const b = rng.int(1, Math.max(1, 30 - a));
    return makeChallenge("+", a, b);
  }
  if (r < 0.7) {
    // subtraction up to 30
    const a = rng.int(10, 30);
    const b = rng.int(1, a);
    return makeChallenge("-", a, b);
  }
  // occasional multiplication, kept small (product <= 30)
  const f = rng.pick(MULT_FACTORS);
  const n = f === 10 ? rng.int(1, 3) : rng.int(1, 5);
  return makeChallenge("×", n, f);
}

export function generateChallenge(level: LevelId, rng: Rng): Challenge {
  switch (level) {
    case "comecando":
      return genComecando(rng);
    case "praticando":
      return genPraticando(rng);
    case "desafio":
      return genDesafio(rng);
  }
}

/**
 * Returns `count` answer values: the correct answer plus (count-1) plausible
 * distractors, all distinct and >= 0, shuffled. Distractors sit within ±1–5 of
 * the answer; for multiplication we prefer "off-by-one-row" misses (± the
 * factor).
 */
export function generateAnswerValues(
  challenge: Challenge,
  count: number,
  rng: Rng,
): number[] {
  const answer = challenge.answer;
  const chosen = new Set<number>([answer]);

  const deltaPool: number[] = [1, -1, 2, -2, 3, -3, 4, -4, 5, -5];
  if (challenge.operator === "×") {
    const f = challenge.b;
    // Put the pedagogically meaningful near-misses first.
    deltaPool.unshift(f, -f, f + 1, -(f - 1), 1, -1);
  }
  rng.shuffle(deltaPool);

  for (const d of deltaPool) {
    if (chosen.size >= count) break;
    const v = answer + d;
    if (v >= 0 && !chosen.has(v)) chosen.add(v);
  }

  // Fallback for tiny answers (e.g. 0) where many negatives were rejected.
  let extra = 1;
  while (chosen.size < count) {
    const v = answer + extra;
    if (v >= 0 && !chosen.has(v)) chosen.add(v);
    extra++;
  }

  return rng.shuffle(Array.from(chosen));
}
