import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

type PersonalRecord = {
  title: string;
  description?: string | null;
  [key: string]: unknown;
};

// What the user lets NEXUS Core read (toggled in the app), and where the
// question came from. Both only narrow what is read; every query is still
// filtered by the signed-in user's id.
export const coreModules = ["planner", "growth", "finance", "knowledge"] as const;
export type CoreModule = typeof coreModules[number];
export const coreFocuses = ["home", "planner", "growth", "finance", "knowledge", "analytics"] as const;
export type CoreFocus = typeof coreFocuses[number];

export type HabitStat = { title: string; target: string; last7: number; previous7: number; doneToday: boolean };
export type FinanceSummary = Awaited<ReturnType<typeof financeSummary>>;

// The context for the model, plus what was actually read (shown to the user
// as "Checked …") and the computed figures that report cards are built from.
export type PersonalContext = {
  text: string;
  sources: string[];
  finance: FinanceSummary | null;
  habits: HabitStat[] | null;
};

export type ContextOptions = {
  modules: CoreModule[];
  focus: CoreFocus | null;
  noteId: string | null;
};

const moduleLabels: Record<CoreModule, string> = {
  planner: "Planner (tasks and schedule)",
  growth: "Growth (habits and goals)",
  finance: "Finance",
  knowledge: "Knowledge (notes)",
};

function getTokens(text: string) {
  return [...new Set(text.toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])];
}

function relevance(record: PersonalRecord, tokens: string[]) {
  const text = `${record.title} ${record.description ?? ""}`.toLocaleLowerCase();
  return tokens.reduce((score, token) => score + Number(text.includes(token)), 0);
}

function selectRelevant<T extends PersonalRecord>(records: T[], tokens: string[], limit = 5) {
  return [...records]
    .sort((left, right) => relevance(right, tokens) - relevance(left, tokens))
    .slice(0, limit)
    .map((record) => ({
      ...record,
      description: record.description?.slice(0, 180) ?? "",
    }));
}

function getDateInTimeZone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

// Formats a timestamp as the user's wall-clock time: YYYY-MM-DDTHH:mm.
export function getLocalDateTime(date: Date, timeZone: string) {
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
  return `${getDateInTimeZone(date, timeZone)}T${time}`;
}

function toLocal(value: unknown, timeZone: string) {
  return typeof value === "string" ? getLocalDateTime(new Date(value), timeZone) : null;
}

function throwOnQueryError(error: { message: string } | null, label: string) {
  if (error) throw new Error(`Could not retrieve ${label}: ${error.message}`);
}

const empty = Promise.resolve({ data: [], error: null });
const sum = (values: number[]) => Math.round(values.reduce((total, value) => total + value, 0) * 100) / 100;

function shiftDate(date: string, days: number) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function previousMonth(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 2, 1));
  return date.toISOString().slice(0, 7);
}

// Every figure is computed here from the user's rows, so the model only
// explains numbers; it never has to add them up.
async function financeSummary(client: SupabaseClient, userId: string, localDate: string) {
  const month = localDate.slice(0, 7);
  const lastMonth = previousMonth(month);
  const sameDayLastMonth = `${lastMonth}-${localDate.slice(8)}`;
  const [earlierResult, recentResult] = await Promise.all([
    client
      .from("finance_transactions")
      .select("kind,amount")
      .eq("user_id", userId)
      .lt("occurred_on", `${month}-01`)
      .limit(20000),
    client
      .from("finance_transactions")
      .select("kind,amount,category,note,occurred_on")
      .eq("user_id", userId)
      .gte("occurred_on", `${lastMonth}-01`)
      .order("occurred_on", { ascending: false })
      .limit(1000),
  ]);
  throwOnQueryError(earlierResult.error, "earlier transactions");
  throwOnQueryError(recentResult.error, "recent transactions");

  const signed = (item: { kind: string; amount: number | string }) =>
    (item.kind === "income" ? 1 : -1) * Number(item.amount);
  const recent = recentResult.data ?? [];
  const thisMonth = recent.filter((item) => item.occurred_on.startsWith(month));
  const expenses = thisMonth.filter((item) => item.kind === "expense");
  const carriedOver = sum((earlierResult.data ?? []).map(signed));
  const income = sum(thisMonth.filter((item) => item.kind === "income").map((item) => Number(item.amount)));
  const spent = sum(expenses.map((item) => Number(item.amount)));
  const byCategory = new Map<string, number>();
  expenses.forEach((item) => byCategory.set(item.category, (byCategory.get(item.category) ?? 0) + Number(item.amount)));
  const spentSameDaysLastMonth = sum(recent
    .filter((item) => item.kind === "expense" && item.occurred_on.startsWith(lastMonth) && item.occurred_on <= sameDayLastMonth)
    .map((item) => Number(item.amount)));

  return {
    currency: "IDR",
    month,
    balance: sum([carriedOver, income, -spent]),
    carriedOverFromEarlierMonths: carriedOver,
    incomeThisMonth: income,
    spentThisMonth: spent,
    spentSameDaysLastMonth,
    expensesByCategory: [...byCategory.entries()]
      .sort((left, right) => right[1] - left[1])
      .slice(0, 8)
      .map(([category, amount]) => ({ category, amount: sum([amount]) })),
    latestTransactions: thisMonth.slice(0, 10).map((item) => ({
      kind: item.kind,
      amount: Number(item.amount),
      category: item.category,
      date: item.occurred_on,
      note: item.note.slice(0, 80),
    })),
  };
}

async function notesContext(client: SupabaseClient, userId: string, tokens: string[], noteId: string | null) {
  if (noteId) {
    const { data, error } = await client
      .from("notes")
      .select("title,content,updated_at")
      .eq("user_id", userId)
      .eq("id", noteId)
      .maybeSingle();
    throwOnQueryError(error, "the open note");
    if (data) {
      return { openNote: { title: data.title || "Untitled", content: data.content.slice(0, 5000), updated_at: data.updated_at } };
    }
  }
  const { data, error } = await client
    .from("notes")
    .select("title,content")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(150);
  throwOnQueryError(error, "notes");
  const scored = (data ?? []).map((note) => ({
    note,
    score: tokens.reduce((total, token) => total + Number(`${note.title} ${note.content}`.toLocaleLowerCase().includes(token)), 0),
  }));
  return {
    relevantNotes: scored
      .sort((left, right) => right.score - left.score)
      .slice(0, 5)
      .map(({ note }) => ({ title: note.title || "Untitled", excerpt: note.content.slice(0, 400) })),
  };
}

export async function buildPersonalContext(
  client: SupabaseClient,
  userId: string,
  message: string,
  timeZone: string,
  { modules, focus, noteId }: ContextOptions,
): Promise<PersonalContext> {
  const now = new Date();
  const tokens = getTokens(message);
  const allowed = new Set(modules);
  const mentionsHabits = /\b(habit|habits|routine|routines|kebiasaan|streak)\b/i.test(message);
  const mentionsGoals = /\b(goal|goals|target|targets|objective|objectives|tujuan)\b/i.test(message);
  const mentionsSchedule = /\b(schedule|calendar|agenda|planner|plan|time|today|tomorrow|week|jadwal|rencana|hari|besok|jam|minggu)\b/i.test(message);
  const mentionsMoney = /\b(money|spend|spent|spending|expense|expenses|income|budget|finance|finances|balance|saving|savings|uang|duit|saldo|pengeluaran|pemasukan|belanja|tabungan|keuangan|anggaran|jajan)\b/i.test(message);
  const mentionsNotes = /\b(note|notes|idea|ideas|knowledge|summari[sz]e|catatan|ide|ringkas|rangkum)\b/i.test(message);

  const wants = {
    tasks: allowed.has("planner"),
    schedule: allowed.has("planner") && (mentionsSchedule || focus === "planner" || focus === "home"),
    habits: allowed.has("growth") && (mentionsHabits || focus === "growth" || focus === "analytics"),
    goals: allowed.has("growth") && (mentionsGoals || focus === "growth" || focus === "analytics"),
    finance: allowed.has("finance") && (mentionsMoney || focus === "finance"),
    notes: allowed.has("knowledge") && (mentionsNotes || focus === "knowledge" || Boolean(noteId)),
  };

  // Asked about something the user has not shared: say so instead of guessing.
  const notShared = coreModules
    .filter((module) => !allowed.has(module))
    .filter((module) =>
      (module === "finance" && (mentionsMoney || focus === "finance")) ||
      (module === "knowledge" && (mentionsNotes || focus === "knowledge" || noteId)) ||
      (module === "planner" && (mentionsSchedule || focus === "planner")) ||
      (module === "growth" && (mentionsHabits || mentionsGoals || focus === "growth"))
    )
    .map((module) => moduleLabels[module]);

  const taskQuery = wants.tasks
    ? client
      .from("tasks")
      .select("title,description,due_at,priority")
      .eq("user_id", userId)
      .eq("completed", false)
      .order("due_at", { ascending: true, nullsFirst: false })
      .limit(50)
    : empty;

  const scheduleQuery = wants.schedule
    ? client
      .from("schedules")
      .select("title,description,starts_at,ends_at")
      .eq("user_id", userId)
      .gte("starts_at", now.toISOString())
      .lte("starts_at", new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString())
      .order("starts_at", { ascending: true })
      .limit(30)
    : empty;

  const habitQuery = wants.habits
    ? client
      .from("habits")
      .select("id,title,description,target_value,unit")
      .eq("user_id", userId)
      .eq("archived", false)
      .order("created_at", { ascending: true })
      .limit(30)
    : empty;

  const goalQuery = wants.goals
    ? client
      .from("goals")
      .select("title,description,target_date,progress")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("target_date", { ascending: true, nullsFirst: false })
      .limit(30)
    : empty;

  const localDate = getDateInTimeZone(now, timeZone);
  const [tasksResult, schedulesResult, habitsResult, goalsResult, finance, notes] = await Promise.all([
    taskQuery,
    scheduleQuery,
    habitQuery,
    goalQuery,
    wants.finance ? financeSummary(client, userId, localDate) : null,
    wants.notes ? notesContext(client, userId, tokens, noteId) : null,
  ]);
  throwOnQueryError(tasksResult.error, "tasks");
  throwOnQueryError(schedulesResult.error, "schedules");
  throwOnQueryError(habitsResult.error, "habits");
  throwOnQueryError(goalsResult.error, "goals");

  const context: Record<string, unknown> = { localDate };
  if (focus) context.askedFrom = focus;
  if (notShared.length) context.notShared = notShared;
  const sources: string[] = [];

  if (wants.tasks) {
    sources.push(plural((tasksResult.data ?? []).length, "open task"));
    context.openTasks = selectRelevant(tasksResult.data ?? [], tokens).map((task) => ({
      ...task,
      due_at: toLocal(task.due_at, timeZone),
    }));
  }

  if (wants.schedule) {
    sources.push(`${plural((schedulesResult.data ?? []).length, "event")} in the next 7 days`);
    context.upcomingSchedule = (schedulesResult.data ?? []).slice(0, 8).map((event) => ({
      ...event,
      starts_at: toLocal(event.starts_at, timeZone),
      ends_at: toLocal(event.ends_at, timeZone),
      description: event.description?.slice(0, 180) ?? "",
    }));
  }

  let habitStats: HabitStat[] | null = null;
  if (wants.habits) {
    const habits = habitsResult.data ?? [];
    const start = shiftDate(localDate, -13);
    const { data: logs, error: logsError } = await client
      .from("habit_logs")
      .select("habit_id,log_date,completed")
      .eq("user_id", userId)
      .eq("completed", true)
      .gte("log_date", start)
      .lte("log_date", localDate)
      .limit(2000);
    throwOnQueryError(logsError, "recent habit progress");
    const weekStart = shiftDate(localDate, -6);
    const daysDone = (habitId: string, from: string, to: string) =>
      new Set((logs ?? [])
        .filter((log) => log.habit_id === habitId && log.log_date >= from && log.log_date <= to)
        .map((log) => log.log_date)).size;
    habitStats = habits.map((habit) => ({
      title: habit.title,
      target: `${habit.target_value} ${habit.unit} a day`,
      last7: daysDone(habit.id, weekStart, localDate),
      previous7: daysDone(habit.id, start, shiftDate(localDate, -7)),
      doneToday: daysDone(habit.id, localDate, localDate) > 0,
    }));
    const relevant = new Set(selectRelevant(habits, tokens, 8).map((habit) => habit.title));
    context.habits = habitStats
      .filter((habit) => relevant.has(habit.title))
      .map((habit) => ({
        title: habit.title,
        target: habit.target,
        doneToday: habit.doneToday,
        daysDoneLast7: habit.last7,
        daysDoneWeekBefore: habit.previous7,
      }));
    sources.push(plural(habits.length, "habit"));
  }

  if (wants.goals) {
    sources.push(plural((goalsResult.data ?? []).length, "active goal"));
    context.activeGoals = selectRelevant(goalsResult.data ?? [], tokens).map((goal) => ({
      ...goal,
      description: goal.description?.slice(0, 180) ?? "",
    }));
  }

  if (finance) {
    context.finance = finance;
    sources.push(`Finance summary for ${finance.month}`);
  }
  if (notes) {
    Object.assign(context, notes);
    sources.push(notes.openNote ? `Note “${notes.openNote.title}”` : plural(notes.relevantNotes?.length ?? 0, "note"));
  }

  return { text: JSON.stringify(context).slice(0, 16000), sources, finance, habits: habitStats };
}
