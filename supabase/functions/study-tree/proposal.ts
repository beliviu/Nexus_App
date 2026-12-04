// Turns whatever the model answered into a draft tree that obeys the same rules
// as the database: unique concept names, one parent each, no loops. Pure code,
// so it can be tested without Deno or a network.

export const nodeTypes = ["concept", "definition", "formula", "example", "process", "reference"];
export const linkTypes = ["related_to", "prerequisite_of", "example_of", "contrasts_with"];

export const rootKey = "root";
export const maxConcepts = 60;
export const maxLinks = 30;

export type Concept = {
  key: string;
  title: string;
  description: string;
  type: string;
  parentKey: string | null;
  noteId: string | null;
};

export type Link = { sourceKey: string; targetKey: string; type: string };

export type Proposal = { concepts: Concept[]; links: Link[] };

export const normalizeTitle = (title: string) => title.trim().replace(/\s+/g, " ").toLowerCase();

const clean = (value: unknown, limit: number) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, limit).trim() : "";

const asList = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.filter((item) => item && typeof item === "object") as Record<string, unknown>[]
    : [];

// `noteRefs` maps the short references given to the model (n1, n2, ...) to note ids.
export function buildProposal(raw: unknown, courseTitle: string, noteRefs: Map<string, string>): Proposal {
  const source = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const root: Concept = {
    key: rootKey,
    title: clean(courseTitle, 160) || "Course",
    description: "",
    type: "concept",
    parentKey: null,
    noteId: null,
  };

  const concepts: Concept[] = [root];
  const byTitle = new Map([[normalizeTitle(root.title), root]]);
  // The model's own keys → ours. A repeated name points at the first one.
  const keyMap = new Map<string, string>([[rootKey, rootKey]]);
  const wantedParents = new Map<string, string>();

  for (const item of asList(source.concepts)) {
    const title = clean(item.title, 160);
    const modelKey = clean(item.key, 60);
    if (!title) continue;
    const same = byTitle.get(normalizeTitle(title));
    if (same) {
      if (modelKey && !keyMap.has(modelKey)) keyMap.set(modelKey, same.key);
      continue;
    }
    if (concepts.length > maxConcepts) break;
    const key = `c${concepts.length}`;
    const type = clean(item.type, 30);
    const concept: Concept = {
      key,
      title,
      description: clean(item.description, 400),
      type: nodeTypes.includes(type) ? type : "concept",
      parentKey: rootKey,
      noteId: noteRefs.get(clean(item.note, 12)) ?? null,
    };
    concepts.push(concept);
    byTitle.set(normalizeTitle(title), concept);
    if (modelKey && !keyMap.has(modelKey)) keyMap.set(modelKey, key);
    wantedParents.set(key, clean(item.parent, 60));
  }

  const byKey = new Map(concepts.map((concept) => [concept.key, concept]));

  // Parents are applied one at a time; one that would close a loop is refused
  // and that concept stays under the root.
  const reaches = (from: string | null, target: string) => {
    for (let key = from; key; key = byKey.get(key)?.parentKey ?? null) {
      if (key === target) return true;
    }
    return false;
  };
  for (const [key, wanted] of wantedParents) {
    const parentKey = keyMap.get(wanted);
    if (parentKey && !reaches(parentKey, key)) byKey.get(key)!.parentKey = parentKey;
  }

  const links: Link[] = [];
  const pairs = new Set<string>();
  const needsFirst = new Map<string, string[]>();
  const leadsTo = (from: string, target: string) => {
    const stack = [from];
    const seen = new Set<string>();
    while (stack.length) {
      const key = stack.pop()!;
      if (key === target) return true;
      if (seen.has(key)) continue;
      seen.add(key);
      stack.push(...(needsFirst.get(key) ?? []));
    }
    return false;
  };

  for (const item of asList(source.links)) {
    if (links.length >= maxLinks) break;
    const sourceKey = keyMap.get(clean(item.source, 60));
    const targetKey = keyMap.get(clean(item.target, 60));
    const type = clean(item.type, 30);
    if (!sourceKey || !targetKey || sourceKey === targetKey || !linkTypes.includes(type)) continue;
    // A pair that is already parent and child needs no second line.
    if (byKey.get(sourceKey)!.parentKey === targetKey || byKey.get(targetKey)!.parentKey === sourceKey) continue;
    const pair = [sourceKey, targetKey].sort().join("|");
    if (pairs.has(pair)) continue;
    if (type === "prerequisite_of") {
      if (leadsTo(targetKey, sourceKey)) continue;
      needsFirst.set(sourceKey, [...(needsFirst.get(sourceKey) ?? []), targetKey]);
    }
    pairs.add(pair);
    links.push({ sourceKey, targetKey, type });
  }

  return { concepts, links };
}

export type SourceNote = { id: string; title: string; plain_text: string; topic: string };

export const totalBudget = 200_000;

// A chapter and every chapter nested under it.
export function subtopicIds(topics: Array<{ id: string; parent_topic_id: string | null }>, rootId: string) {
  const ids = new Set([rootId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const topic of topics) {
      if (!ids.has(topic.id) && topic.parent_topic_id && ids.has(topic.parent_topic_id)) {
        ids.add(topic.id);
        grew = true;
      }
    }
  }
  return [...ids];
}

// Shares the text budget fairly: short notes are read whole and what they
// leave unused goes to the long ones.
export function packNotes(notes: SourceNote[]) {
  const usable = notes.filter((note) => note.title.trim() || note.plain_text.trim());
  const shortestFirst = usable
    .map((note, index) => ({ index, length: note.plain_text.trim().length }))
    .sort((a, b) => a.length - b.length);
  const allowance = new Array<number>(usable.length).fill(0);
  let remaining = totalBudget;
  shortestFirst.forEach((item, position) => {
    const share = Math.floor(remaining / (shortestFirst.length - position));
    allowance[item.index] = Math.min(item.length, share);
    remaining -= allowance[item.index];
  });

  const refs = new Map<string, string>();
  let shortened = false;
  const packed = usable.map((note, index) => {
    const full = note.plain_text.trim();
    if (allowance[index] < full.length) shortened = true;
    const ref = `n${index + 1}`;
    refs.set(ref, note.id);
    return {
      note: ref,
      title: note.title.trim() || "Untitled note",
      ...(note.topic ? { chapter: note.topic } : {}),
      text: full.slice(0, allowance[index]),
    };
  });
  return { packed, refs, shortened, total: usable.length };
}
