// Proposals only: nothing here writes data. The user confirms each one in the app.

import type { ActionTarget } from "./contextManager.ts";

type Entity = "task" | "schedule" | "habit" | "goal" | "transaction" | "note";
type ActionValue = string | number | boolean | null;
type RecordData = Record<string, ActionValue>;
type CreateAction = { type: Entity | "memory"; data: RecordData };

export type ProposedAction = CreateAction
  | {
    type: "update";
    entity: Entity;
    targetId: string;
    targetTitle: string;
    isRecurring?: boolean;
    expectedUpdatedAt: string;
    before: RecordData;
    data: RecordData;
  }
  | {
    type: "delete";
    entity: Entity;
    targetId: string;
    targetTitle: string;
    isRecurring?: boolean;
    expectedUpdatedAt: string;
    data: RecordData;
  };

export const maxActions = 30;
const maxRepeatWeeks = 16;
const localDateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const text = (description: string) => ({ type: "STRING", description });
const title = text("Short title.");
const description = text("Optional short note.");

const memoryFunctionDeclarations = [
  {
    name: "propose_memory",
    description: "Propose saving a structured memory the user explicitly asked NEXUS to remember. The user must confirm it.",
    parameters: {
      type: "OBJECT",
      properties: {
        memory_type: { type: "STRING", enum: ["profile", "project", "experience"] },
        title: text("Short title, up to 120 characters."),
        content: text("A concise user-approved memory, up to 2,000 characters. Do not copy the full conversation."),
      },
      required: ["memory_type", "title", "content"],
    },
  },
];

export const createFunctionDeclarations = [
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

export const controlledFunctionDeclarations = [
  {
    name: "propose_update",
    description: "Propose changing an existing record. Use only a record_id from actionTargets and include only fields the user requested to change.",
    parameters: {
      type: "OBJECT",
      properties: {
        entity: { type: "STRING", enum: ["task", "schedule", "habit", "goal", "transaction", "note"] },
        record_id: text("Exact id of a matching entry in actionTargets."),
        changes: {
          type: "OBJECT",
          description: "Only the new values requested by the user. Do not copy unchanged fields.",
          properties: {
            title: text("New title."),
            description,
            due_at: text("Task due time as YYYY-MM-DDTHH:mm local time; null removes the due time."),
            priority: { type: "STRING", enum: ["low", "medium", "high"] },
            completed: { type: "BOOLEAN", description: "Task only: true marks the task done, false reopens it." },
            starts_at: text("New schedule start as YYYY-MM-DDTHH:mm local time."),
            ends_at: text("New schedule end as YYYY-MM-DDTHH:mm local time."),
            target_value: { type: "NUMBER", description: "New daily target, greater than zero." },
            unit: text("New habit unit."),
            target_date: text("New goal target date as YYYY-MM-DD; null removes it."),
            status: { type: "STRING", enum: ["active", "completed", "paused"], description: "Goal only. For a task use completed (boolean) instead." },
            progress: { type: "INTEGER", description: "Goal only: new progress from 0 to 100." },
            kind: { type: "STRING", enum: ["income", "expense"] },
            amount: { type: "NUMBER", description: "New transaction amount, greater than zero." },
            category: text("New transaction category."),
            note: text("New transaction note."),
            occurred_on: text("New transaction date as YYYY-MM-DD."),
            content: text("New note content, up to 3,000 characters."),
            pinned: { type: "BOOLEAN", description: "Whether the Knowledge note is pinned." },
          },
        },
      },
      required: ["entity", "record_id", "changes"],
    },
  },
  {
    name: "propose_delete",
    description: "Propose deleting one existing record. Use only an id from actionTargets; the user must confirm after seeing the preview.",
    parameters: {
      type: "OBJECT",
      properties: {
        entity: { type: "STRING", enum: ["task", "schedule", "habit", "goal", "transaction", "note"] },
        record_id: text("Exact id of a matching entry in actionTargets."),
      },
      required: ["entity", "record_id"],
    },
  },
];

export const functionDeclarations = [...createFunctionDeclarations, ...memoryFunctionDeclarations, ...controlledFunctionDeclarations];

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

const updateFields: Record<Entity, string[]> = {
  task: ["title", "description", "due_at", "priority", "completed"],
  schedule: ["title", "description", "starts_at", "ends_at"],
  habit: ["title", "description", "target_value", "unit"],
  goal: ["title", "description", "target_date", "status", "progress"],
  transaction: ["kind", "amount", "category", "note", "occurred_on"],
  note: ["title", "content", "pinned"],
};

function isEntity(value: unknown): value is Entity {
  return ["task", "schedule", "habit", "goal", "transaction", "note"].includes(value as string);
}

function sanitizeChange(entity: Entity, key: string, value: unknown): ActionValue | undefined {
  if (["title", "unit", "category"].includes(key)) {
    const maxLength = key === "title" ? { task: 200, schedule: 160, habit: 120, goal: 120, transaction: 40, note: 160 }[entity] : key === "unit" ? 32 : 40;
    const text = cleanText(value, maxLength);
    return text ? text : undefined;
  }
  if (key === "description") {
    return typeof value === "string" ? value.trim().slice(0, 2000) : undefined;
  }
  if (key === "note") return typeof value === "string" ? value.trim().slice(0, 500) : undefined;
  if (key === "content") return typeof value === "string" && value.length <= 3000 ? value : undefined;
  if (key === "priority") return ["low", "medium", "high"].includes(value as string) ? value as string : undefined;
  if (key === "status") return ["active", "completed", "paused"].includes(value as string) ? value as string : undefined;
  if (key === "kind") return ["income", "expense"].includes(value as string) ? value as string : undefined;
  if (key === "pinned" || key === "completed") return typeof value === "boolean" ? value : undefined;
  if (["target_value", "amount"].includes(key)) {
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0 || number >= 1e12) return undefined;
    return key === "amount" ? Math.round(number * 100) / 100 : number;
  }
  if (key === "progress") {
    const number = Number(value);
    return Number.isInteger(number) && number >= 0 && number <= 100 ? number : undefined;
  }
  if (["due_at", "starts_at", "ends_at"].includes(key)) {
    return value === null && key === "due_at" ? null : localDateTime(value) ?? undefined;
  }
  if (key === "target_date") {
    return value === null ? null : typeof value === "string" && datePattern.test(value) && isRealDate(value) ? value : undefined;
  }
  if (key === "occurred_on") {
    return typeof value === "string" && datePattern.test(value) && isRealDate(value) ? value : undefined;
  }
  return undefined;
}

function previewFields(data: RecordData, keys = Object.keys(data)): RecordData {
  return Object.fromEntries(keys.map((key) => {
    const value = data[key];
    return [key, key === "content" && typeof value === "string" && value.length > 500
      ? `${value.slice(0, 500)}…`
      : value];
  }));
}

function toControlledAction(
  name: string,
  args: Record<string, unknown>,
  targets: ActionTarget[],
): ProposedAction | null {
  if (name !== "propose_update" && name !== "propose_delete") return null;
  const entity = args.entity;
  const targetId = typeof args.record_id === "string" ? args.record_id : "";
  if (!isEntity(entity) || !/^[0-9a-f-]{36}$/i.test(targetId)) return null;
  const target = targets.find((item) => item.entity === entity && item.id === targetId);
  if (!target || !target.updatedAt) return null;
  if (name === "propose_delete") {
    return {
      type: "delete",
      entity,
      targetId,
      targetTitle: target.title,
      ...(entity === "schedule" && target.data.is_recurring ? { isRecurring: true } : {}),
      expectedUpdatedAt: target.updatedAt,
      data: previewFields(target.data),
    };
  }

  const rawChanges = args.changes;
  if (!rawChanges || typeof rawChanges !== "object" || Array.isArray(rawChanges)) return null;
  const entries = Object.entries(rawChanges as Record<string, unknown>);
  if (!entries.length || entries.some(([key]) => !updateFields[entity].includes(key))) return null;
  const changes: RecordData = {};
  for (const [key, value] of entries) {
    const sanitized = sanitizeChange(entity, key, value);
    if (sanitized === undefined) return null;
    changes[key] = sanitized;
  }
  const updated = { ...target.data, ...changes };
  if (!cleanText(updated.title, 200)) return null;
  if (entity === "schedule") {
    const startsAt = localDateTime(updated.starts_at);
    const endsAt = localDateTime(updated.ends_at);
    if (!startsAt || !endsAt || endsAt <= startsAt) return null;
  }
  if (entity === "goal" && updated.status === "completed" && updated.progress !== 100) return null;
  return {
    type: "update",
    entity,
    targetId,
    targetTitle: target.title,
    ...(entity === "schedule" && target.data.is_recurring ? { isRecurring: true } : {}),
    expectedUpdatedAt: target.updatedAt,
    before: previewFields(target.data, Object.keys(changes)),
    data: changes,
  };
}

function toAction(name: string, args: Record<string, unknown>): ProposedAction | null {
  const description = cleanText(args.description, 500);

  if (name === "propose_memory") {
    const memoryType = ["profile", "project", "experience"].includes(args.memory_type as string)
      ? args.memory_type as string
      : "";
    const title = cleanText(args.title, 120);
    const content = cleanText(args.content, 2000);
    if (!memoryType || !title || !content) return null;
    return { type: "memory", data: { memory_type: memoryType, title, content } };
  }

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

export type ParsedActions = {
  actions: ProposedAction[];
  // Valid proposals past the cap, so the reply can say they were left out.
  dropped: number;
  // Function calls that could not become a safe proposal (missing or bad detail).
  invalid: number;
};

type ActionPart = { functionCall?: { name?: string; args?: Record<string, unknown> } };

export function parseActionsDetailed(
  parts: ActionPart[],
  targets: ActionTarget[] = [],
  allowedFunctions?: ReadonlySet<string>,
): ParsedActions {
  const valid: ProposedAction[] = [];
  let invalid = 0;
  for (const part of parts) {
    const name = part.functionCall?.name;
    if (!name || !name.startsWith("propose_") || (allowedFunctions && !allowedFunctions.has(name))) continue;
    const args = part.functionCall?.args ?? {};
    const action = name.startsWith("propose_update") || name.startsWith("propose_delete")
      ? toControlledAction(name, args, targets)
      : toAction(name, args);
    if (action) valid.push(action);
    else invalid += 1;
  }
  return {
    actions: valid.slice(0, maxActions),
    dropped: Math.max(0, valid.length - maxActions),
    invalid,
  };
}

export function parseActions(
  parts: ActionPart[],
  targets: ActionTarget[] = [],
  allowedFunctions?: ReadonlySet<string>,
) {
  return parseActionsDetailed(parts, targets, allowedFunctions).actions;
}

// Saved with the reply so the conversation still makes sense after a reload.
export function summarizeActions(actions: ProposedAction[]) {
  const lines = actions.map((action) => {
    const { type, data } = action;
    if (type === "delete") return `• delete ${action.entity}: ${action.targetTitle}`;
    if (type === "update") return `• update ${action.entity}: ${action.targetTitle}`;
    if (type === "memory") return `• memory: ${data.title} (${data.memory_type})`;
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
