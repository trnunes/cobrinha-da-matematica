/**
 * EnglishChallenge — Portuguese prompt with English answer bubbles.
 *
 * The answers stay as short one-word labels so they remain readable inside the
 * moving arena bubbles.
 */
import { Rng } from "../rng";
import type { Challenge, LevelId } from "../WorldState";

interface EnglishWord {
  pt: string;
  en: string;
}

const WORDS_BY_LEVEL: Record<LevelId, EnglishWord[]> = {
  comecando: [
    { pt: "gato", en: "cat" },
    { pt: "cachorro", en: "dog" },
    { pt: "peixe", en: "fish" },
    { pt: "pássaro", en: "bird" },
    { pt: "maçã", en: "apple" },
    { pt: "banana", en: "banana" },
    { pt: "bola", en: "ball" },
    { pt: "sol", en: "sun" },
    { pt: "lua", en: "moon" },
    { pt: "livro", en: "book" },
    { pt: "casa", en: "house" },
    { pt: "carro", en: "car" },
  ],
  praticando: [
    { pt: "verde", en: "green" },
    { pt: "amarelo", en: "yellow" },
    { pt: "vermelho", en: "red" },
    { pt: "azul", en: "blue" },
    { pt: "escola", en: "school" },
    { pt: "professor", en: "teacher" },
    { pt: "amigo", en: "friend" },
    { pt: "família", en: "family" },
    { pt: "janela", en: "window" },
    { pt: "porta", en: "door" },
    { pt: "água", en: "water" },
    { pt: "leite", en: "milk" },
  ],
  desafio: [
    { pt: "aeroporto", en: "airport" },
    { pt: "passagem", en: "ticket" },
    { pt: "reunião", en: "meeting" },
    { pt: "trabalho", en: "work" },
    { pt: "viagem", en: "travel" },
    { pt: "cidade", en: "city" },
    { pt: "mercado", en: "market" },
    { pt: "dinheiro", en: "money" },
    { pt: "telefone", en: "phone" },
    { pt: "computador", en: "computer" },
    { pt: "pergunta", en: "question" },
    { pt: "resposta", en: "answer" },
  ],
};

const ALL_ANSWERS = Object.values(WORDS_BY_LEVEL)
  .flat()
  .map((word) => word.en);

export function generateEnglishChallenge(level: LevelId, rng: Rng): Challenge {
  const words = WORDS_BY_LEVEL[level];
  const word = words[rng.int(0, words.length - 1)];
  return {
    kind: "english",
    text: `Qual é em inglês: ${word.pt}?`,
    emoji: null,
    answerLabel: word.en,
    operator: "+",
    a: 0,
    b: 0,
    answer: 0,
  };
}

export function generateEnglishAnswers(challenge: Challenge, count: number, rng: Rng): string[] {
  const correct = challenge.answerLabel;
  const distractors = rng.shuffle(ALL_ANSWERS.filter((answer) => answer !== correct));
  const chosen = [correct, ...distractors].slice(0, Math.max(1, count));
  return rng.shuffle(chosen);
}
