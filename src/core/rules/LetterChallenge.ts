/**
 * LetterChallenge — the Portuguese literacy variant of the periodic challenge.
 * A picture (emoji) is shown and the player drives to the answer orb with the
 * letter the word starts with. The word pool widens with the player's age level.
 *
 * Lives in the core (like MathChallenge) so generation is deterministic via the
 * threaded Rng and works the same offline and on the authoritative server. The
 * game layer adds spoken audio; nothing here touches Phaser/DOM.
 */

import { Rng } from "../rng";
import type { Challenge, LevelId } from "../WorldState";

export interface PhonicItem {
  letter: string; // initial letter (a vowel)
  word: string; // Portuguese word, shown + spoken
  emoji: string; // the picture
}

/** Beginner answer letters offered as orbs. */
export const VOWELS = ["A", "E", "I", "O", "U"] as const;

/** Vowel-initial words with a clear emoji. */
const BEGINNER_ITEMS: PhonicItem[] = [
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

const PRACTICE_ITEMS: PhonicItem[] = [
  { letter: "B", word: "Bola", emoji: "⚽" },
  { letter: "B", word: "Bicicleta", emoji: "🚲" },
  { letter: "C", word: "Casa", emoji: "🏠" },
  { letter: "C", word: "Coração", emoji: "❤️" },
  { letter: "D", word: "Dado", emoji: "🎲" },
  { letter: "F", word: "Flor", emoji: "🌸" },
  { letter: "G", word: "Gato", emoji: "🐱" },
  { letter: "L", word: "Livro", emoji: "📘" },
  { letter: "M", word: "Mesa", emoji: "🪑" },
  { letter: "P", word: "Pato", emoji: "🦆" },
  { letter: "R", word: "Roda", emoji: "🛞" },
  { letter: "S", word: "Sol", emoji: "☀️" },
  { letter: "T", word: "Trem", emoji: "🚆" },
  { letter: "V", word: "Vela", emoji: "🕯️" },
];

const CHALLENGE_ITEMS: PhonicItem[] = [
  { letter: "J", word: "Janela", emoji: "🪟" },
  { letter: "N", word: "Navio", emoji: "🚢" },
  { letter: "Q", word: "Queijo", emoji: "🧀" },
  { letter: "X", word: "Xícara", emoji: "☕" },
  { letter: "Z", word: "Zebra", emoji: "🦓" },
  { letter: "H", word: "Helicóptero", emoji: "🚁" },
  { letter: "J", word: "Jacaré", emoji: "🐊" },
  { letter: "N", word: "Nuvem", emoji: "☁️" },
  { letter: "Q", word: "Quadro", emoji: "🖼️" },
  { letter: "X", word: "Xadrez", emoji: "♟️" },
  { letter: "Z", word: "Zíper", emoji: "🤐" },
  { letter: "H", word: "Hospital", emoji: "🏥" },
];

function itemsForLevel(level: LevelId): PhonicItem[] {
  if (level === "comecando") return BEGINNER_ITEMS;
  if (level === "praticando") return PRACTICE_ITEMS;
  return CHALLENGE_ITEMS;
}

function answerLettersFor(correct: string): string[] {
  if ((VOWELS as readonly string[]).includes(correct)) return [...VOWELS];
  return Array.from(new Set([...PRACTICE_ITEMS, ...CHALLENGE_ITEMS].map((item) => item.letter)));
}

/** Build a Portuguese challenge: pick a picture; the answer is its initial letter. */
export function generateLetterChallenge(rng: Rng, level: LevelId = "comecando"): Challenge {
  const item = rng.pick(itemsForLevel(level));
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
  const others = rng.shuffle(answerLettersFor(correct).filter((v) => v !== correct));
  const chosen = [correct, ...others].slice(0, Math.max(1, count));
  return rng.shuffle(chosen);
}
