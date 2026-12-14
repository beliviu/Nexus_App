// Lets the model fetch records that are not in the context it was handed:
// past days, older months, one particular thing. Read only, always filtered
// to the signed-in user, and only inside the modules they share.

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import type { ActionEntity, ActionTarget, ActionValue, CoreModule } from "./contextManager.ts";
import { dayRangeUtc, localDateTime } from "../telegram-bot/logic.ts";

export const lookupName = "search_records";

export const lookupInstruction =
  "The context above is only a small selection. When a question needs records that are not in it (past days, older months, finished tasks, one particular record), call search_records before answering; do not say you lack the data before searching. A record it returns may also be edited or deleted with propose_update or propose_delete, using its id. Use the totals it returns; do not add amounts up yourself.";

const moduleOf: Record<ActionEntity, CoreModule> = {
  schedule: "planner",
  task: "planner",
  habit: "growth",
  goal: "growth",
  transaction: "finance",
  note: "knowledge",
};

const allowedTypes = (modules: CoreModule[]) =>
  (Object.keys(moduleOf) as ActionEntity[]).filter((type) => modules.includes(moduleOf[type]));

export function lookupDeclaration(modules: CoreModule[]) {
  const types = allowedTypes(modules);
  if (!types.length) return null;
  return {
    name: lookupName,
    description: "Search the user's own records. Returns matching records with their ids, and for money, the totals.",
    parameters: {
      type: "OBJECT",
      properties: {
        type: { type: "STRING", enum: types, description: "Which records to search." },
        from: { type: "STRING", description: "First local date to include, YYYY-MM-DD. For tasks this is the due date, or the finish date when status is done." },
        to: { type: "STRING", description: "Last local date to include, YYYY-MM-DD." },
        text: { type: "STRING", description: "A word to look for in the title, or in the category or note of a transaction." },
        status: { type: "STRING", enum: ["open", "done", "any"], description: "Tasks only." },
      },
      required: ["type"],
    },
  };
}

type Row = Record<string, unknown>;
type Lookup = { result: Record<string, unknown>; targets: ActionTarget[] };

const validDate = (value: unknown) =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
    ? value
    : null;

// Only letters, numbers and spaces reach the filter, so a search word cannot
// add conditions of its own.
const cleanText = (value: unknown) =>
  typeof value === "string" ? value.replace(/_/g, " ").replace(/[^\p{L}\p{N} -]/gu, "").trim().slice(0, 60) : "";

export async function runLookup(
  client: SupabaseClient,
  userId: string,
  args: Record<string, unknown>,
  modules: CoreModule[],
  timeZone: string,
): Promise<Lookup> {
  const type = args.type as ActionEntity;
  if (!allowedTypes(modules).includes(type)) {
    return { result: { error: "That module is not shared with NEXUS Core. The user can share it on the Assistant page." }, targets: [] };
  }
  const from = validDate(args.from);
  const to = validDate(args.to);
  const text = cleanText(args.text);
  const local = (value: unknown) => (typeof value === "string" ? localDateTime(new Date(value), timeZone) : null);
  const targets: ActionTarget[] = [];
  const target = (row: Row, title: unknown, data: Record<string, ActionValue>) => {
    if (typeof row.updated_at !== "string") return;
    targets.push({ entity: type, id: String(row.id), updatedAt: row.updated_at, title: String(title ?? ""), data });
  };

  // Each query is built from the same pieces: this user, a date range, a word.
  const query = (table: string, columns: string) => client.from(table).select(columns).eq("user_id", userId);
  // deno-lint-ignore no-explicit-any
  const read = async (builder: any): Promise<Row[]> => {
    const { data, error } = await builder;
    if (error) throw new Error(error.message);
    return data ?? [];
  };
  // deno-lint-ignore no-explicit-any
  const between = (builder: any, column: string) => {
    if (from) builder = builder.gte(column, dayRangeUtc(from, timeZone).start);
    if (to) builder = builder.lt(column, dayRangeUtc(to, timeZone).end);
    return builder;
  };
  // deno-lint-ignore no-explicit-any
  const titled = (builder: any) => (text ? builder.ilike("title", `%${text}%`) : builder);
  const reply = (rows: Row[], extra: Row = {}): Lookup => ({
    result: { type, from, to, count: rows.length, ...extra, rows },
    targets,
  });

  if (type === "schedule") {
    const rows = await read(
      titled(between(query("schedules", "id,title,description,starts_at,ends_at,kind,done_at,series_id,updated_at"), "starts_at"))
        .order("starts_at", { ascending: Boolean(from) }).limit(60),
    );
    return reply(rows.map((row) => {
      const times = { starts_at: local(row.starts_at), ends_at: local(row.ends_at) };
      target(row, row.title, { title: String(row.title), description: (row.description as string) ?? null, ...times, is_recurring: Boolean(row.series_id) });
      return { id: row.id, title: row.title, ...times, kind: row.kind, ...(row.done_at ? { done: true } : {}) };
    }));
  }

  if (type === "task") {
    const done = args.status === "done";
    let builder = query("tasks", "id,title,description,due_at,priority,completed,completed_at,updated_at");
    if (args.status === "open" || done) builder = builder.eq("completed", done);
    const column = done ? "completed_at" : "due_at";
    const rows = await read(titled(between(builder, column)).order(column, { ascending: !done }).limit(60));
    return reply(rows.map((row) => {
      const due = local(row.due_at);
      target(row, row.title, { title: String(row.title), description: (row.description as string) ?? null, due_at: due, priority: row.priority as ActionValue, completed: Boolean(row.completed) });
      return { id: row.id, title: row.title, due_at: due, completed: row.completed, ...(row.completed_at ? { completed_at: local(row.completed_at) } : {}) };
    }));
  }

  if (type === "transaction") {
    let builder = query("finance_transactions", "id,kind,amount,category,note,occurred_on,updated_at");
    if (from) builder = builder.gte("occurred_on", from);
    if (to) builder = builder.lte("occurred_on", to);
    if (text) builder = builder.or(`category.ilike.%${text}%,note.ilike.%${text}%`);
    const rows = await read(builder.order("occurred_on", { ascending: false }).limit(1000));
    const totals = { income: 0, expense: 0, expenseByCategory: {} as Record<string, number> };
    for (const row of rows) {
      const amount = Number(row.amount) || 0;
      if (row.kind === "income") totals.income += amount;
      else {
        totals.expense += amount;
        totals.expenseByCategory[String(row.category)] = (totals.expenseByCategory[String(row.category)] ?? 0) + amount;
      }
    }
    const shown = rows.slice(0, 40).map((row) => {
      const data = { kind: row.kind as ActionValue, amount: Number(row.amount), category: row.category as ActionValue, note: row.note as ActionValue, occurred_on: row.occurred_on as ActionValue };
      target(row, row.category, data);
      return { id: row.id, ...data };
    });
    return { result: { type, from, to, count: rows.length, totals, rows: shown }, targets };
  }

  if (type === "habit") {
    const habits = await read(titled(query("habits", "id,title,description,target_value,unit,updated_at").eq("archived", false)).limit(30));
    let logs = query("habit_logs", "habit_id,log_date").eq("completed", true);
    if (from) logs = logs.gte("log_date", from);
    if (to) logs = logs.lte("log_date", to);
    const done = await read(logs.order("log_date", { ascending: true }).limit(1000));
    return reply(habits.map((row) => {
      target(row, row.title, { title: String(row.title), description: (row.description as string) ?? null, target_value: Number(row.target_value), unit: row.unit as ActionValue });
      const dates = done.filter((log) => log.habit_id === row.id).map((log) => String(log.log_date));
      return { id: row.id, title: row.title, doneDays: dates.length, doneDates: dates.slice(-31) };
    }));
  }

  if (type === "goal") {
    const rows = await read(titled(query("goals", "id,title,description,target_date,progress,status,updated_at")).limit(30));
    return reply(rows.map((row) => {
      target(row, row.title, { title: String(row.title), description: (row.description as string) ?? null, target_date: row.target_date as ActionValue, status: row.status as ActionValue, progress: row.progress as ActionValue });
      return { id: row.id, title: row.title, target_date: row.target_date, progress: row.progress, status: row.status };
    }));
  }

  const rows = await read(
    titled(between(query("notes", "id,title,content,pinned,updated_at"), "updated_at"))
      .order("updated_at", { ascending: false }).limit(20),
  );
  return reply(rows.map((row) => {
    target(row, row.title, { title: String(row.title), content: (row.content as string) ?? null, pinned: Boolean(row.pinned) });
    return { id: row.id, title: row.title, excerpt: String(row.content ?? "").slice(0, 300), updated_at: local(row.updated_at) };
  }));
}
