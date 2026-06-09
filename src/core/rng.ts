/**
 * Deterministic seeded PRNG (mulberry32).
 *
 * The whole point of the §7 architecture is determinism: same seed + same
 * commands ⇒ identical WorldState. So the simulation must never call
 * Math.random(). Instead it threads a single integer `rngState` through the
 * WorldState. `nextRandom` is a pure function of that state; `Rng` is a thin
 * stateful wrapper used inside generators that writes its final `.state` back
 * into the WorldState — keeping the stored shape plain and serializable.
 */

export interface RngResult {
  value: number; // in [0, 1)
  state: number; // next state (int32)
}

/** Pure mulberry32 step: state -> { value in [0,1), nextState }. */
export function nextRandom(state: number): RngResult {
  let a = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, state: a | 0 };
}

/** Ergonomic stateful wrapper. Not stored in WorldState — only its `.state` is. */
export class Rng {
  state: number;

  constructor(seed: number) {
    this.state = seed | 0;
  }

  /** Next float in [0, 1). */
  next(): number {
    const r = nextRandom(this.state);
    this.state = r.state;
    return r.value;
  }

  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    if (max <= min) return min;
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** Float in [min, max). */
  float(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  pick<T>(arr: readonly T[]): T {
    return arr[this.int(0, arr.length - 1)];
  }

  /** Probability that this returns true. */
  bool(pTrue = 0.5): boolean {
    return this.next() < pTrue;
  }

  /** Deterministic Fisher–Yates shuffle (in place). */
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }
}
