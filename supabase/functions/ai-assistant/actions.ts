// Proposals only: nothing here writes data. The user confirms each one in the app.

export type ProposedAction = {
  type: "task" | "schedule" | "habit" | "goal" | "transaction" | "note";
  data: Record<string, string | number | null>;
};

const maxActions = 10;
const maxRepeatWeeks = 16;
const localDateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const text = (description: string) => ({ type: "STRING", description });
const title = text("Short title.");
const description = text("Optional short note.");

export const functionDeclarations = [
  {
    name: "propose_task",
    description: "Propose a new to-do task for the user to confirm.",
    parameters: {
      type: "OBJECT",
      properties: {
        title,
        description,
        due_at: text("Optional local due time as YYYY-MM-DDTHH:mm, without a time zone."),
        priority: { type: "STRING", enum: ["low", "medium", "high"] },
      },
      required: ["title"],
    },
  },
  {
    name: "propose_schedule",
    description: "Propose a new calendar time block for the user to confirm.",
    parameters: {
      type: "OBJECT",
      properties: {
        title,
        description,
        starts_at: text("Local start time as YYYY-MM-DDTHH:mm, without a time zone."),
        ends_at: text("Local end time as YYYY-MM-DDTHH:mm, after starts_at."),
        repeat_weeks: {
          type: "INTEGER",
          description:
            "Only for events that happen every week, such as classes: the number of weeks including the first, up to 16.",
        },
      },
      required: ["title", "starts_at", "ends_at"],
    },
  },
  {
    name: "propose_habit",
    description: "Propose a new daily habit for the user to confirm.",
    parameters: {
      type: "OBJECT",
      properties: {
        title,
        description,
        target_value: { type: "NUMBER", description: "Daily target, greater than zero." },
        unit: text("Unit of the target, such as minutes or times."),
      },
      required: ["title", "target_value", "unit"],
    },
  },
  {
    name: "propose_goal",
    description: "Propose a new longer-term goal for the user to confirm.",
    parameters: {
      type: "OBJECT",
      properties: {
        title,
        description,
        target_date: text("Optional target date as YYYY-MM-DD."),
      },
      required: ["title"],
    },
  },
  {
    name: "propose_transaction",
    description: "Propose recording money the user spent or received.",
    parameters: {
      type: "OBJECT",
      properties: {
        kind: { type: "STRING", enum: ["income", "expense"] },
        amount: {
          type: "NUMBER",
          description: "Full amount as a plain number, for example 25000.",
        },
        category: text("Short category such as Food, Transport, Books, or Allowance."),
        note: text("Optional detail."),
        occurred_on: text("Date as YYYY-MM-DD. Omit if it happened today."),
      },
      required: ["kind", "amount", "category"],
    },
  },
  {
    name: "propose_note",
    description: "Propose saving a note: an idea or something to remember that has no time.",
    parameters: {
      type: "OBJECT",
      properties: {
        title,
        content: text("The note text, in the user's own words."),
      },
      required: ["title", "content"],
    },
  },
];

function cleanText(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

// Rejects impossible values such as 2026-02-31, which Date would roll over.
function isRealDate(value: string) {
  const normalized = value.length === 10 ? `${value}T00:00` : value;
  const parsed = new Date(`${normalized}Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(normalized);
}

function localDateTime(value: unknown) {
  return typeof value === "string" && localDateTimePattern.test(value) && isRealDate(value)
    ? value
    : null;
}

function toAction(name: string, args: Record<string, unknown>): ProposedAction | null {
  const description = cleanText(args.description, 500);

  if (name === "propose_task") {
    const title = cleanText(args.title, 200);
    if (!title) return null;
    const dueAt = localDateTime(args.due_at);
    // A malformed time must not silently become an undated task.
    if (args.due_at && !dueAt) return null;
    const priority = ["low", "medium", "high"].includes(args.priority as string)
      ? args.priority as string
      : "medium";
    return { type: "task", data: { title, description, due_at: dueAt, priority } };
  }

  if (name === "propose_schedule") {
    const title = cleanText(args.title, 160);
    const startsAt = localDateTime(args.starts_at);
    const endsAt = localDateTime(args.ends_at);
    if (!title || !startsAt || !endsAt || endsAt <= startsAt) return null;
    const weeks = Math.trunc(Number(args.repeat_weeks ?? 1));
    const repeatWeeks = Number.isFinite(weeks) ? Math.min(maxRepeatWeeks, Math.max(1, weeks)) : 1;
    return {
      type: "schedule",
      data: { title, description, starts_at: startsAt, ends_at: endsAt, repeat_weeks: repeatWeeks },
    };
  }

  if (name === "propose_transaction") {
    const amount = Math.round(Number(args.amount) * 100) / 100;
    if (!["income", "expense"].includes(args.kind as string)) return null;
    if (!Number.isFinite(amount) || amount <= 0 || amount >= 1e12) return null;
    const occurredOn = typeof args.occurred_on === "string" &&
        datePattern.test(args.occurred_on) && isRealDate(args.occurred_on)
      ? args.occurred_on
      : null;
    if (args.occurred_on && !occurredOn) return null;
    return {
      type: "transaction",
      data: {
        kind: args.kind as string,
        amount,
        category: cleanText(args.category, 40) || "Other",
        note: cleanText(args.note, 500),
        occurred_on: occurredOn,
      },
    };
  }

  if (name === "propose_note") {
    const title = cleanText(args.title, 160);
    const content = cleanText(args.content, 5000);
    if (!title && !content) return null;
    return { type: "note", data: { title, content } };
  }

  if (name === "propose_habit") {
    const title = cleanText(args.title, 120);
    const targetValue = Number(args.target_value);
    const unit = cleanText(args.unit, 32) || "times";
    if (!title || !Number.isFinite(targetValue) || targetValue <= 0) return null;
    return { type: "habit", data: { title, description, target_value: targetValue, unit } };
  }

  if (name === "propose_goal") {
    const title = cleanText(args.title, 120);
    if (!title) return null;
    const targetDate = typeof args.target_date === "string" && datePattern.test(args.target_date) &&
        isRealDate(args.target_date)
      ? args.target_date
      : null;
    if (args.target_date && !targetDate) return null;
    return { type: "goal", data: { title, description, target_date: targetDate } };
  }

  return null;
}

export function parseActions(
  parts: Array<{ functionCall?: { name?: string; args?: Record<string, unknown> } }>,
) {
  return parts
    .map((part) =>
      part.functionCall?.name ? toAction(part.functionCall.name, part.functionCall.args ?? {}) : null
    )
    .filter((action): action is ProposedAction => action !== null)
    .slice(0, maxActions);
}

// Saved with the reply so the conversation still makes sense after a reload.
export function summarizeActions(actions: ProposedAction[]) {
  const lines = actions.map(({ type, data }) => {
    if (type === "transaction") {
      return `• ${data.kind}: ${data.category} ${data.amount}`;
    }
    const weekly = Number(data.repeat_weeks) > 1 ? `, weekly for ${data.repeat_weeks} weeks` : "";
    const when = type === "task"
      ? data.due_at
      : type === "schedule"
      ? `${data.starts_at} to ${data.ends_at}${weekly}`
      : type === "habit"
      ? `${data.target_value} ${data.unit} daily`
      : data.target_date;
    const detail = when ? ` (${String(when).replace(/(\d)T(\d)/g, "$1 $2")})` : "";
    return `• ${type}: ${data.title || "Untitled"}${detail}`;
  });
  return ["Proposed for your confirmation (not saved automatically):", ...lines].join("\n");
}
