// Turns the model's answer into a summary of a known shape and size. Pure code,
// so it can be tested without Deno or a network.

export type Summary = {
  overview: string;
  points: string[];
  terms: Array<{ term: string; meaning: string }>;
};

const clean = (value: unknown, limit: number) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, limit).trim() : "";

export function buildSummary(raw: unknown): Summary | null {
  const source = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const list = (value: unknown) => (Array.isArray(value) ? value : []);
  const overview = clean(source.overview, 1500);
  const points = list(source.points).map((point) => clean(point, 400)).filter(Boolean).slice(0, 12);
  const seen = new Set<string>();
  const terms: Summary["terms"] = [];
  for (const item of list(source.terms)) {
    const term = clean((item as Record<string, unknown> | null)?.term, 80);
    const meaning = clean((item as Record<string, unknown> | null)?.meaning, 300);
    if (!term || !meaning || seen.has(term.toLowerCase())) continue;
    seen.add(term.toLowerCase());
    terms.push({ term, meaning });
    if (terms.length >= 12) break;
  }
  if (!overview && !points.length) return null;
  return { overview, points, terms };
}
