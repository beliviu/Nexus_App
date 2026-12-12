// Turns the model's answer into quiz cards of a known shape and size. Pure code,
// so it can be tested without Deno or a network.

export type Card = {
  question: string;
  answer: string;
  choices: string[];
  explanation: string;
};

export const maximumCards = 15;

const clean = (value: unknown, limit: number) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, limit).trim() : "";

export function buildCards(raw: unknown): Card[] {
  const source = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const seen = new Set<string>();
  const cards: Card[] = [];
  for (const item of Array.isArray(source.cards) ? source.cards : []) {
    const entry = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const question = clean(entry.question, 600);
    const answer = clean(entry.answer, 600);
    if (!question || !answer || seen.has(question.toLowerCase())) continue;
    seen.add(question.toLowerCase());
    const wrong: string[] = [];
    const taken = new Set([answer.toLowerCase()]);
    for (const option of Array.isArray(entry.wrong) ? entry.wrong : []) {
      const text = clean(option, 600);
      if (!text || taken.has(text.toLowerCase())) continue;
      taken.add(text.toLowerCase());
      wrong.push(text);
    }
    cards.push({
      question,
      answer,
      // Fewer than three usable wrong answers: keep it as a flashcard.
      choices: wrong.length >= 3 ? wrong.slice(0, 3) : [],
      explanation: clean(entry.explanation, 1200),
    });
    if (cards.length >= maximumCards) break;
  }
  return cards;
}
