/**
 * LocalProgress — per-level personal bests in localStorage (§9 Prompt F).
 * Corruption-safe: bad/old/blocked storage degrades to "no record" instead of
 * crashing. No real identity is stored (LGPD-clean, §12) — just scores.
 */
import type { LevelId } from "../../core/WorldState";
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
  bests: Partial<Record<LevelId, BestRecord>>;
}

const LEVEL_IDS: LevelId[] = ["comecando", "praticando", "desafio"];

function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

function empty(): ProgressData {
  return { version: 1, bests: {} };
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
    for (const id of LEVEL_IDS) {
      const b = (bestsRaw as Record<string, unknown>)[id];
      if (b && typeof b === "object") {
        const rec = b as Record<string, unknown>;
        bests[id] = {
          length: num(rec.length),
          score: num(rec.score),
          stars: num(rec.stars),
          bestStreak: num(rec.bestStreak),
          accuracy: num(rec.accuracy),
        };
      }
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
  getBest(level: LevelId): BestRecord | null {
    return load().bests[level] ?? null;
  },

  /**
   * Merge a finished run into the saved bests. A new record means the snake grew
   * longer than ever before. Score/stars/streak keep their all-time best either way.
   */
  saveResult(level: LevelId, result: BestRecord): { isNewRecord: boolean } {
    const data = load();
    const prev = data.bests[level];
    const isNewRecord = !prev || result.length > prev.length;

    data.bests[level] = {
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
