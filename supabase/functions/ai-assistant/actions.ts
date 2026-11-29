// Proposals only: nothing here writes data. The user confirms each one in the app.

export type ProposedAction = {
  type: "task" | "schedule" | "habit" | "goal";
  data: Record<string, string | number | null>;
};

const maxActions = 5;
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
    return { type: "schedule", data: { title, description, starts_at: startsAt, ends_at: endsAt } };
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
    const when = type === "task"
      ? data.due_at
      : type === "schedule"
      ? `${data.starts_at} to ${data.ends_at}`
      : type === "habit"
      ? `${data.target_value} ${data.unit} daily`
      : data.target_date;
    const detail = when ? ` (${String(when).replaceAll("T", " ")})` : "";
    return `• ${type}: ${data.title}${detail}`;
  });
  return ["Proposed for your confirmation (not saved automatically):", ...lines].join("\n");
}
