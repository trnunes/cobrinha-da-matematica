/**
 * LetterChallenge — the "Sons das Letras" (phonics) variant of the periodic
 * challenge, for the littlest players (~age 4) learning the sounds of letters in
 * Portuguese. A picture (emoji) is shown and the player drives to the answer orb
 * with the letter the word starts with. Vowels only for now.
 *
 * Lives in the core (like MathChallenge) so generation is deterministic via the
 * threaded Rng and works the same offline and on the authoritative server. The
 * game layer adds spoken audio; nothing here touches Phaser/DOM.
 */

import { Rng } from "../rng";
import type { Challenge } from "../WorldState";

export interface PhonicItem {
  letter: string; // initial letter (a vowel)
  word: string; // Portuguese word, shown + spoken
  emoji: string; // the picture
}

/** Answer letters offered as orbs. */
export const VOWELS = ["A", "E", "I", "O", "U"] as const;

/** Vowel-initial words with a clear emoji (4 per vowel). */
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

/** Build a letters challenge: pick a picture; the answer is its initial letter. */
export function generateLetterChallenge(rng: Rng): Challenge {
  const item = rng.pick(VOWEL_ITEMS);
  return {
    kind: "letters",
    text: item.word,
    emoji: item.emoji,
    answerLabel: item.letter,
    // math fields unused in letters mode:
    operator: "+",
    a: 0,
    b: 0,
    answer: 0,
  };
}

/**
 * Returns `count` answer letters: the correct one plus distinct vowel distractors,
 * shuffled. With count ≥ 5 you get every vowel; with fewer, a random subset that
 * always includes the right answer.
 */
export function generateLetterAnswers(challenge: Challenge, count: number, rng: Rng): string[] {
  const correct = challenge.answerLabel;
  const others = rng.shuffle(VOWELS.filter((v) => v !== correct));
  const chosen = [correct, ...others].slice(0, Math.max(1, count));
  return rng.shuffle(chosen);
}
