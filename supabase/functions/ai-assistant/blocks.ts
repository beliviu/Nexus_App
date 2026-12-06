// Structured reply parts. The model chooses which cards to show by calling
// show_ functions; every figure on a report card comes from the computed
// context, never from the model's arguments.
import type { ProposedAction } from "./actions.ts";
import type { PersonalContext } from "./contextManager.ts";

export type Block =
  | { type: "sources"; items: string[] }
  | { type: "analysis"; title: string; summary: string; findings: Finding[]; next_steps: string[] }
  | { type: "finance_report"; note: string; data: NonNullable<PersonalContext["finance"]> }
  | { type: "habit_report"; note: string; habits: NonNullable<PersonalContext["habits"]> }
  | { type: "alert"; severity: "warning" | "info"; title: string; detail: string }
  | { type: "proposal"; id: string; status: "pending"; proposal: ProposedAction };

type Finding = { label: string; detail: string; tone: "good" | "warn" | "info" };

const text = (description: string) => ({ type: "STRING", description });

export const displayDeclarations = [
  {
    name: "show_analysis",
    description:
      "Show a structured analysis card when the user asks to analyze, review, check, or plan something. Base every finding on the supplied context.",
    parameters: {
      type: "OBJECT",
      properties: {
        title: text("Short title, such as 'Schedule analysis'."),
        summary: text("One or two sentences with the conclusion."),
        findings: {
          type: "ARRAY",
          description: "Two to five findings.",
          items: {
            type: "OBJECT",
            properties: {
              label: text("A few words."),
              detail: text("One sentence."),
              tone: { type: "STRING", enum: ["good", "warn", "info"] },
            },
            required: ["label", "detail", "tone"],
          },
        },
        next_steps: { type: "ARRAY", description: "Up to four concrete next steps.", items: text("One step.") },
      },
      required: ["title", "summary", "findings"],
    },
  },
  {
    name: "show_finance_report",
    description:
      "Show the user's money report card (balance, this month's spending, categories) when the question is about money and finance data is in the context. The app fills in the figures.",
    parameters: {
      type: "OBJECT",
      properties: { note: text("One sentence on what stands out.") },
      required: ["note"],
    },
  },
  {
    name: "show_habit_report",
    description:
      "Show the user's habit consistency card (days done this week and the week before) when the question is about habits and habit data is in the context. The app fills in the figures.",
    parameters: {
      type: "OBJECT",
      properties: { note: text("One sentence on what stands out.") },
      required: ["note"],
    },
  },
  {
    name: "raise_alert",
    description:
      "Flag one important issue found in the context, such as overlapping events, a deadline at risk, or spending above last month.",
    parameters: {
      type: "OBJECT",
      properties: {
        severity: { type: "STRING", enum: ["warning", "info"] },
        title: text("A few words."),
        detail: text("One or two sentences."),
      },
      required: ["severity", "title", "detail"],
    },
  },
];

function clean(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function toBlock(name: string, args: Record<string, unknown>, context: PersonalContext): Block | null {
  if (name === "show_analysis") {
    const findings = (Array.isArray(args.findings) ? args.findings : [])
      .map((item) => {
        const finding = (item ?? {}) as Record<string, unknown>;
        return {
          label: clean(finding.label, 60),
          detail: clean(finding.detail, 300),
          tone: (["good", "warn", "info"].includes(finding.tone as string) ? finding.tone : "info") as Finding["tone"],
        };
      })
      .filter((finding) => finding.label && finding.detail)
      .slice(0, 5);
    const nextSteps = (Array.isArray(args.next_steps) ? args.next_steps : [])
      .map((step) => clean(step, 200))
      .filter(Boolean)
      .slice(0, 4);
    const title = clean(args.title, 80);
    if (!title || !findings.length) return null;
    return { type: "analysis", title, summary: clean(args.summary, 400), findings, next_steps: nextSteps };
  }
  if (name === "show_finance_report") {
    return context.finance ? { type: "finance_report", note: clean(args.note, 300), data: context.finance } : null;
  }
  if (name === "show_habit_report") {
    return context.habits?.length ? { type: "habit_report", note: clean(args.note, 300), habits: context.habits.slice(0, 12) } : null;
  }
  if (name === "raise_alert") {
    const title = clean(args.title, 80);
    const detail = clean(args.detail, 400);
    if (!title || !detail) return null;
    return { type: "alert", severity: args.severity === "info" ? "info" : "warning", title, detail };
  }
  return null;
}

type Part = { functionCall?: { name?: string; args?: Record<string, unknown> } };

// Order: what was read, alerts, analysis and reports, then proposals.
export function buildBlocks(parts: Part[], actions: ProposedAction[], context: PersonalContext | null): Block[] {
  const blocks: Block[] = [];
  if (context?.sources.length) blocks.push({ type: "sources", items: context.sources.slice(0, 8) });
  const shown = new Set<string>();
  const display = context
    ? parts
      .map((part) => part.functionCall?.name ? toBlock(part.functionCall.name, part.functionCall.args ?? {}, context) : null)
      .filter((block): block is Block => block !== null)
      // One card of each report kind, at most two alerts.
      .filter((block) => {
        const key = block.type === "alert" ? `alert-${shown.size}` : block.type;
        if (block.type !== "alert" && shown.has(key)) return false;
        shown.add(key);
        return true;
      })
    : [];
  const alerts = display.filter((block) => block.type === "alert").slice(0, 2);
  blocks.push(...alerts, ...display.filter((block) => block.type !== "alert"));
  actions.forEach((proposal) => blocks.push({ type: "proposal", id: crypto.randomUUID(), status: "pending", proposal }));
  return blocks;
}

// A short text version for the model's own history, so it remembers what it
// showed and proposed in earlier turns.
export function describeBlocks(blocks: unknown): string {
  if (!Array.isArray(blocks)) return "";
  const lines = blocks.flatMap((block) => {
    if (!block || typeof block !== "object") return [];
    const item = block as Record<string, unknown>;
    if (item.type === "analysis") return [`[Showed analysis: ${item.title}]`];
    if (item.type === "finance_report") return ["[Showed finance report]"];
    if (item.type === "habit_report") return ["[Showed habit report]"];
    if (item.type === "alert") return [`[Alert: ${item.title}]`];
    if (item.type === "proposal") {
      const proposal = item.proposal as ProposedAction | undefined;
      const label = proposal?.type === "update" || proposal?.type === "delete"
        ? proposal.targetTitle
        : proposal?.type === "memory" ? proposal.data.title
        : proposal?.type === "transaction" ? proposal.data.category : proposal?.data.title;
      return [`[Proposed ${proposal?.type}: ${label ?? "item"} (${item.status})]`];
    }
    return [];
  });
  return lines.join("\n");
}
