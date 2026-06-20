/**
 * phonics.ts — data for the "Sons das Letras" mode (ages ~4): a picture (emoji)
 * whose Portuguese name starts with a given letter. The child drives the snake to
 * the orb showing that initial letter. Vowels only for now (the simplest first
 * sounds); consonants can be added later without touching the scene.
 *
 * Pictures are emoji (no asset files) and the words are spoken via the browser's
 * speech synthesis, so this stays token- and asset-cheap.
 */

export interface PhonicItem {
  /** Initial letter (always a vowel here). */
  letter: string;
  /** Portuguese word, spoken aloud and shown under the picture. */
  word: string;
  /** Emoji used as the picture. */
  emoji: string;
}

/** The answer letters offered as orbs, in display order. */
export const VOWELS = ["A", "E", "I", "O", "U"] as const;

/** Vowel-initial words with a clear, recognizable emoji (4 per vowel). */
export const VOWEL_ITEMS: PhonicItem[] = [
  { letter: "A", word: "Abacaxi", emoji: "🍍" },
  { letter: "A", word: "Abelha", emoji: "🐝" },
  { letter: "A", word: "Anel", emoji: "💍" },
  { letter: "A", word: "Avião", emoji: "✈️" },

  { letter: "E", word: "Elefante", emoji: "🐘" },
  { letter: "E", word: "Estrela", emoji: "⭐" },
  { letter: "E", word: "Escada", emoji: "🪜" },
  { letter: "E", word: "Espelho", emoji: "🪞" },

  { letter: "I", word: "Igreja", emoji: "⛪" },
  { letter: "I", word: "Ilha", emoji: "🏝️" },
  { letter: "I", word: "Iglu", emoji: "🧊" },
  { letter: "I", word: "Ímã", emoji: "🧲" },

  { letter: "O", word: "Ovo", emoji: "🥚" },
  { letter: "O", word: "Óculos", emoji: "👓" },
  { letter: "O", word: "Olho", emoji: "👁️" },
  { letter: "O", word: "Onda", emoji: "🌊" },

  { letter: "U", word: "Uva", emoji: "🍇" },
  { letter: "U", word: "Urso", emoji: "🐻" },
  { letter: "U", word: "Unicórnio", emoji: "🦄" },
  { letter: "U", word: "Unha", emoji: "💅" },
];

/** Pick a random item, avoiding an immediate repeat of `prev`. */
export function pickItem(prev: PhonicItem | null): PhonicItem {
  if (VOWEL_ITEMS.length <= 1) return VOWEL_ITEMS[0];
  let item = VOWEL_ITEMS[Math.floor(Math.random() * VOWEL_ITEMS.length)];
  while (prev && item.word === prev.word) {
    item = VOWEL_ITEMS[Math.floor(Math.random() * VOWEL_ITEMS.length)];
  }
  return item;
}
