/**
 * LocalProgress — per-level personal bests in localStorage (§9 Prompt F).
 * Corruption-safe: bad/old/blocked storage degrades to "no record" instead of
 * crashing. No real identity is stored (LGPD-clean, §12) — just scores.
 */
import type { ChallengeKind, LevelId } from "../../core/WorldState";
import { STORAGE_KEY } from "../constants";

export interface BestRecord {
  length: number;
  score: number;
  stars: number;
  bestStreak: number;
  accuracy: number;
}

interface ProgressData {
  version: 1;
  bests: Partial<Record<string, BestRecord>>;
}

const LEVEL_IDS: LevelId[] = ["comecando", "praticando", "desafio"];
const KINDS: ChallengeKind[] = ["math", "letters", "english"];

function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

function empty(): ProgressData {
  return { version: 1, bests: {} };
}

function keyFor(level: LevelId, kind: ChallengeKind): string {
  return `${kind}:${level}`;
}

function load(): ProgressData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return empty();
    const bestsRaw = (parsed as { bests?: unknown }).bests;
    if (!bestsRaw || typeof bestsRaw !== "object") return empty();

    const bests: ProgressData["bests"] = {};
    const rawBests = bestsRaw as Record<string, unknown>;
    const keys = [
      ...LEVEL_IDS,
      ...KINDS.flatMap((kind) => LEVEL_IDS.map((level) => keyFor(level, kind))),
    ];
    for (const key of keys) {
      const b = rawBests[key];
      if (!b || typeof b !== "object") continue;
      const rec = b as Record<string, unknown>;
      bests[key] = {
        length: num(rec.length),
        score: num(rec.score),
        stars: num(rec.stars),
        bestStreak: num(rec.bestStreak),
        accuracy: num(rec.accuracy),
      };
    }
    return { version: 1, bests };
  } catch {
    return empty();
  }
}

function save(data: ProgressData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage unavailable (private mode / blocked) — silently skip persistence.
  }
}

export const LocalProgress = {
  getBest(level: LevelId, kind: ChallengeKind = "math"): BestRecord | null {
    const data = load();
    return data.bests[keyFor(level, kind)] ?? (kind === "math" ? data.bests[level] : null) ?? null;
  },

  /**
   * Merge a finished run into the saved bests. A new record means the snake grew
   * longer than ever before. Score/stars/streak keep their all-time best either way.
   */
  saveResult(
    level: LevelId,
    result: BestRecord,
    kind: ChallengeKind = "math",
  ): { isNewRecord: boolean } {
    const data = load();
    const key = keyFor(level, kind);
    const prev = data.bests[key] ?? (kind === "math" ? data.bests[level] : undefined);
    const isNewRecord = !prev || result.length > prev.length;

    data.bests[key] = {
      length: Math.max(prev?.length ?? 0, result.length),
      score: Math.max(prev?.score ?? 0, result.score),
      stars: Math.max(prev?.stars ?? 0, result.stars),
      bestStreak: Math.max(prev?.bestStreak ?? 0, result.bestStreak),
      accuracy: isNewRecord ? result.accuracy : prev?.accuracy ?? result.accuracy,
    };

    save(data);
    return { isNewRecord };
  },
};
