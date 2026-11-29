import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

type PersonalRecord = {
  title: string;
  description?: string | null;
  [key: string]: unknown;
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

export async function buildPersonalContext(
  client: SupabaseClient,
  userId: string,
  message: string,
  timeZone: string,
) {
  const now = new Date();
  const tokens = getTokens(message);
  const mentionsHabits = /\b(habit|habits|routine|routines|kebiasaan|streak)\b/i.test(message);
  const mentionsGoals = /\b(goal|goals|target|targets|objective|objectives|tujuan)\b/i.test(message);
  const mentionsSchedule = /\b(schedule|calendar|agenda|planner|plan|time|today|tomorrow|week|jadwal|rencana|hari|besok|jam|minggu)\b/i.test(message);

  const taskQuery = client
    .from("tasks")
    .select("title,description,due_at,priority")
    .eq("user_id", userId)
    .eq("completed", false)
    .order("due_at", { ascending: true, nullsFirst: false })
    .limit(50);

  const scheduleQuery = mentionsSchedule
    ? client
      .from("schedules")
      .select("title,description,starts_at,ends_at")
      .eq("user_id", userId)
      .gte("starts_at", now.toISOString())
      .lte("starts_at", new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString())
      .order("starts_at", { ascending: true })
      .limit(30)
    : Promise.resolve({ data: [], error: null });

  const habitQuery = mentionsHabits
    ? client
      .from("habits")
      .select("id,title,description,target_value,unit")
      .eq("user_id", userId)
      .eq("archived", false)
      .order("created_at", { ascending: true })
      .limit(30)
    : Promise.resolve({ data: [], error: null });

  const goalQuery = mentionsGoals
    ? client
      .from("goals")
      .select("title,description,target_date,progress")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("target_date", { ascending: true, nullsFirst: false })
      .limit(30)
    : Promise.resolve({ data: [], error: null });

  const [tasksResult, schedulesResult, habitsResult, goalsResult] = await Promise.all([
    taskQuery,
    scheduleQuery,
    habitQuery,
    goalQuery,
  ]);
  throwOnQueryError(tasksResult.error, "tasks");
  throwOnQueryError(schedulesResult.error, "schedules");
  throwOnQueryError(habitsResult.error, "habits");
  throwOnQueryError(goalsResult.error, "goals");

  const context: Record<string, unknown> = {
    localDate: getDateInTimeZone(now, timeZone),
    openTasks: selectRelevant(tasksResult.data ?? [], tokens).map((task) => ({
      ...task,
      due_at: toLocal(task.due_at, timeZone),
    })),
  };

  if (mentionsSchedule) {
    context.upcomingSchedule = (schedulesResult.data ?? []).slice(0, 5).map((event) => ({
      ...event,
      starts_at: toLocal(event.starts_at, timeZone),
      ends_at: toLocal(event.ends_at, timeZone),
      description: event.description?.slice(0, 180) ?? "",
    }));
  }

  if (mentionsHabits) {
    const habits = habitsResult.data ?? [];
    const { data: logs, error: logsError } = await client
      .from("habit_logs")
      .select("habit_id,value,completed")
      .eq("user_id", userId)
      .eq("log_date", context.localDate);
    throwOnQueryError(logsError, "today's habit progress");
    const logsByHabit = new Map((logs ?? []).map((log) => [log.habit_id, log]));
    context.habits = selectRelevant(habits, tokens).map((habit) => ({
      title: habit.title,
      description: habit.description?.slice(0, 180) ?? "",
      target: `${habit.target_value} ${habit.unit}`,
      today: logsByHabit.get(habit.id) ?? { value: 0, completed: false },
    }));
  }

  if (mentionsGoals) {
    context.activeGoals = selectRelevant(goalsResult.data ?? [], tokens).map((goal) => ({
      ...goal,
      description: goal.description?.slice(0, 180) ?? "",
    }));
  }

  return JSON.stringify(context).slice(0, 12000);
}
