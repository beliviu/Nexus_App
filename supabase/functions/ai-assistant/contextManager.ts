import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

type PersonalRecord = {
  title: string;
  description?: string | null;
  [key: string]: unknown;
};

// What the user lets NEXUS Core read (toggled in the app), and where the
// question came from. Both only narrow what is read; every query is still
// filtered by the signed-in user's id.
export const coreModules = ["planner", "growth", "finance", "knowledge", "memory"] as const;
export type CoreModule = typeof coreModules[number];
export const coreFocuses = ["home", "planner", "growth", "finance", "knowledge", "memory", "analytics"] as const;
export type CoreFocus = typeof coreFocuses[number];
export type ActionEntity = "task" | "schedule" | "habit" | "goal" | "transaction" | "note";
export type ActionValue = string | number | boolean | null;
export type ActionTarget = {
  entity: ActionEntity;
  id: string;
  updatedAt: string;
  title: string;
  data: Record<string, ActionValue>;
};

export type HabitStat = { title: string; target: string; last7: number; previous7: number; doneToday: boolean };
export type FinanceSummary = Awaited<ReturnType<typeof financeSummary>>;
type HabitRecordStat = HabitStat & { id: string };
type FinanceReportSummary = Omit<FinanceSummary, "goalActivity">;
type NoteContext =
  | {
    openNote: { title: string; content: string; updated_at: string };
    relevantNotes?: never;
  }
  | {
    openNote?: never;
    relevantNotes: Array<{ title: string; excerpt: string }>;
  };
type MemoryContext = Array<{ type: string; title: string; content: string }>;

// The context for the model, plus what was actually read (shown to the user
// as "Checked …") and the computed figures that report cards are built from.
export type PersonalContext = {
  text: string;
  sources: string[];
  finance: FinanceReportSummary | null;
  habits: HabitStat[] | null;
  memory: MemoryContext | null;
  actionTargets: ActionTarget[];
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
  memory: "Memory (saved profile, project, and experience notes)",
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

function toFinanceReport(summary: FinanceSummary): FinanceReportSummary {
  return {
    currency: summary.currency,
    month: summary.month,
    balance: summary.balance,
    carriedOverFromEarlierMonths: summary.carriedOverFromEarlierMonths,
    incomeThisMonth: summary.incomeThisMonth,
    spentThisMonth: summary.spentThisMonth,
    spentSameDaysLastMonth: summary.spentSameDaysLastMonth,
    expensesByCategory: summary.expensesByCategory,
    latestTransactions: summary.latestTransactions,
  };
}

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
      .select("kind,amount,category,note,occurred_on,goal_id")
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
  const byGoal = new Map<string, { income: number; spent: number; transactions: number }>();
  thisMonth.forEach((item) => {
    if (!item.goal_id) return;
    const goal = byGoal.get(item.goal_id) ?? { income: 0, spent: 0, transactions: 0 };
    if (item.kind === "income") goal.income += Number(item.amount);
    else goal.spent += Number(item.amount);
    goal.transactions += 1;
    byGoal.set(item.goal_id, goal);
  });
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
    goalActivity: [...byGoal.entries()].map(([goalId, totals]) => ({
      goalId,
      income: sum([totals.income]),
      spent: sum([totals.spent]),
      transactions: totals.transactions,
    })),
  };
}

async function notesContext(
  client: SupabaseClient,
  userId: string,
  tokens: string[],
  noteId: string | null,
): Promise<NoteContext> {
  if (noteId) {
    const { data, error } = await client
      .from("notes")
      .select("title,content,updated_at")
      .eq("user_id", userId)
      .eq("id", noteId)
      .maybeSingle();
    throwOnQueryError(error, "the open note");
    if (data) {
      return {
        openNote: {
          title: data.title || "Untitled",
          content: data.content.slice(0, 5000),
          updated_at: data.updated_at,
        },
      };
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
      .filter(({ score }) => score > 0)
      .sort((left, right) => right.score - left.score)
      .slice(0, 5)
      .map(({ note }) => ({
        title: note.title || "Untitled",
        excerpt: note.content.slice(0, 400),
      })),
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
  const mentionsTasks = /\b(task|tasks|todo|todos|assignment|assignments|deadline|due date|tenggat|jatuh tempo|tugas)\b/i.test(message);
  const mentionsSchedule = /\b(schedule|calendar|agenda|planner|plan|time|today|tomorrow|week|event|meeting|class|lesson|lecture|session|appointment|jadwal|rencana|hari|besok|jam|minggu|acara|rapat|kelas|sesi|kuliah|pelajaran)\b/i.test(message);
  const mentionsMoney = /\b(money|spend|spent|spending|expense|expenses|income|budget|finance|finances|balance|saving|savings|transaction|transactions|uang|duit|saldo|pengeluaran|pemasukan|belanja|tabungan|keuangan|anggaran|jajan|transaksi)\b/i.test(message);
  const mentionsNotes = /\b(note|notes|idea|ideas|knowledge|summari[sz]e|catatan|ide|ringkas|rangkum)\b/i.test(message);
  const mentionsMemory = /\b(memory|memories|remember|remembered|profile|preference|preferences|memori|ingat|inget|preferensi)\b/i.test(message);
  const memoryWriteIntent = /\b(remember that|remember i|remember my|save (this|that|my|a memory)|store (this|that|my|a memory)|create (a )?memory|add (a )?memory|keep in mind|ingat (bahwa|kalau|gw|aku|saya)|inget (bahwa|kalau|gw|aku|saya)|simpan (ini|memori|preferensi|proyek|pengalaman)|catat (ini|preferensi))\b/i.test(message);
  const scenarioIntent = /\b(what if|scenario|simulate|simulation|if i|kalau|andaikan|seandainya|misal|simulasi)\b/i.test(message);
  const actionIntent = /\b(edit|update|change|adjust|lower|reduce|increase|move|reschedule|delete|remove|modify|ubah\w*|ganti\w*|pindah\w*|hapus\w*|kurangi\w*|turunkan\w*|naikkan\w*|sesuaikan\w*|jadwalkan ulang)\b/i.test(message);

  const wants = {
    tasks: allowed.has("planner") && (mentionsTasks || mentionsSchedule || mentionsGoals || scenarioIntent || focus === "planner" || focus === "home" || focus === "analytics"),
    schedule: allowed.has("planner") && (mentionsSchedule || mentionsGoals || scenarioIntent || (actionIntent && mentionsSchedule) || focus === "planner" || focus === "home"),
    habits: allowed.has("growth") && (mentionsHabits || mentionsGoals || scenarioIntent || (actionIntent && mentionsHabits) || focus === "growth" || focus === "analytics"),
    goals: allowed.has("growth") && (mentionsGoals || scenarioIntent || focus === "growth" || focus === "analytics"),
    finance: allowed.has("finance") && (mentionsMoney || mentionsGoals || scenarioIntent || (actionIntent && mentionsMoney) || focus === "finance"),
    notes: allowed.has("knowledge") && (mentionsNotes || mentionsGoals || scenarioIntent || (actionIntent && mentionsNotes) || focus === "knowledge" || Boolean(noteId)),
    memory: allowed.has("memory"),
  };

  // Asked about something the user has not shared: say so instead of guessing.
  const notShared = coreModules
    .filter((module) => !allowed.has(module))
    .filter((module) =>
      (module === "finance" && (mentionsMoney || mentionsGoals || scenarioIntent || focus === "finance")) ||
      (module === "knowledge" && (mentionsNotes || mentionsGoals || scenarioIntent || focus === "knowledge" || noteId)) ||
      (module === "planner" && (mentionsTasks || mentionsSchedule || mentionsGoals || scenarioIntent || focus === "planner")) ||
      (module === "growth" && (mentionsHabits || mentionsGoals || scenarioIntent || focus === "growth")) ||
      (module === "memory" && ((mentionsMemory && !memoryWriteIntent) || focus === "memory"))
    )
    .map((module) => moduleLabels[module]);

  const taskQuery = wants.tasks
    ? (actionIntent
      ? client
        .from("tasks")
        .select("id,goal_id,title,description,due_at,priority,completed,updated_at")
        .eq("user_id", userId)
        .order("due_at", { ascending: true, nullsFirst: false })
        .limit(100)
      : client
        .from("tasks")
        .select("id,goal_id,title,description,due_at,priority,completed,updated_at")
        .eq("user_id", userId)
        .eq("completed", false)
        .order("due_at", { ascending: true, nullsFirst: false })
        .limit(50))
    : empty;

  const scheduleQuery = wants.schedule
    ? client
      .from("schedules")
      .select("id,goal_id,title,description,starts_at,ends_at,series_id,updated_at")
      .eq("user_id", userId)
      .gte("starts_at", new Date(now.getTime() - (actionIntent ? 30 : 0) * 24 * 60 * 60 * 1000).toISOString())
      .lte("starts_at", new Date(now.getTime() + (actionIntent ? 90 : scenarioIntent ? 28 : 7) * 24 * 60 * 60 * 1000).toISOString())
      .order("starts_at", { ascending: true })
      .limit(actionIntent ? 100 : 30)
    : empty;

  const habitQuery = wants.habits
    ? client
      .from("habits")
      .select("id,goal_id,title,description,target_value,unit,updated_at")
      .eq("user_id", userId)
      .eq("archived", false)
      .order("created_at", { ascending: true })
      .limit(30)
    : empty;

  const goalQuery = wants.goals
    ? (actionIntent
      ? client
        .from("goals")
        .select("id,title,description,target_date,progress,status,updated_at")
        .eq("user_id", userId)
        .order("target_date", { ascending: true, nullsFirst: false })
        .limit(30)
      : client
        .from("goals")
        .select("id,title,description,target_date,progress,status,updated_at")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("target_date", { ascending: true, nullsFirst: false })
        .limit(30))
    : empty;

  const transactionActionQuery = actionIntent && wants.finance
    ? client
      .from("finance_transactions")
      .select("id,kind,amount,category,note,occurred_on,goal_id,updated_at")
      .eq("user_id", userId)
      .order("occurred_on", { ascending: false })
      .limit(50)
    : empty;
  const noteActionQuery = actionIntent && wants.notes
    ? client
      .from("notes")
      .select("id,title,content,pinned,goal_id,updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(50)
    : empty;
  const memoryQuery = wants.memory
    ? client
      .from("ai_memories")
      .select("memory_type,title,content,updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(30)
    : empty;

  const localDate = getDateInTimeZone(now, timeZone);
  const [tasksResult, schedulesResult, habitsResult, goalsResult, finance, notes, transactionsForActions, notesForActions, memoriesResult] = await Promise.all([
    taskQuery,
    scheduleQuery,
    habitQuery,
    goalQuery,
    wants.finance ? financeSummary(client, userId, localDate) : null,
    wants.notes ? notesContext(client, userId, tokens, noteId) : null,
    transactionActionQuery,
    noteActionQuery,
    memoryQuery,
  ]);
  throwOnQueryError(tasksResult.error, "tasks");
  throwOnQueryError(schedulesResult.error, "schedules");
  throwOnQueryError(habitsResult.error, "habits");
  throwOnQueryError(goalsResult.error, "goals");
  throwOnQueryError(transactionsForActions.error, "transactions for proposed actions");
  throwOnQueryError(notesForActions.error, "notes for proposed actions");
  throwOnQueryError(memoriesResult.error, "saved memories");

  const actionTargets: ActionTarget[] = [];
  if (actionIntent) {
    const addTarget = (
      entity: ActionEntity,
      record: { id: string; updated_at: string; title: string; description?: string | null },
      data: Record<string, ActionValue>,
    ) => {
      if (typeof record.updated_at !== "string") return;
      actionTargets.push({
        entity,
        id: record.id,
        updatedAt: record.updated_at,
        title: record.title,
        data,
      });
    };
    (tasksResult.data ?? []).forEach((task) => addTarget("task", task, {
      title: task.title,
      description: task.description,
      due_at: toLocal(task.due_at, timeZone),
      priority: task.priority,
      completed: task.completed,
    }));
    (schedulesResult.data ?? []).forEach((event) => addTarget("schedule", event, {
      title: event.title,
      description: event.description,
      starts_at: toLocal(event.starts_at, timeZone),
      ends_at: toLocal(event.ends_at, timeZone),
      is_recurring: Boolean(event.series_id),
    }));
    (habitsResult.data ?? []).forEach((habit) => addTarget("habit", habit, {
      title: habit.title,
      description: habit.description,
      target_value: Number(habit.target_value),
      unit: habit.unit,
    }));
    (goalsResult.data ?? []).forEach((goal) => addTarget("goal", goal, {
      title: goal.title,
      description: goal.description,
      target_date: goal.target_date,
      status: goal.status,
      progress: goal.progress,
    }));
    (transactionsForActions.data ?? []).forEach((transaction) => addTarget(
      "transaction",
      { ...transaction, title: transaction.category },
      {
        kind: transaction.kind,
        amount: Number(transaction.amount),
        category: transaction.category,
        note: transaction.note,
        occurred_on: transaction.occurred_on,
      },
    ));
    (notesForActions.data ?? []).forEach((note) => addTarget("note", note, {
      title: note.title,
      content: note.content,
      pinned: note.pinned,
    }));
  }
  const relevantActionTargets = actionTargets
    .map((target) => ({
      target,
      score: relevance({ title: target.title, description: JSON.stringify(target.data) }, tokens),
    }))
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, 10)
    .map(({ target }) => target);

  const context: Record<string, unknown> = { localDate };
  if (focus) context.askedFrom = focus;
  if (scenarioIntent) context.scenarioMode = true;
  if (notShared.length) context.notShared = notShared;
  const sources: string[] = [];
  const memories = wants.memory
    ? selectRelevant((memoriesResult.data ?? []).map((memory) => ({
      ...memory,
      description: memory.content,
    })), tokens, 5).map((memory) => ({
      type: memory.memory_type,
      title: memory.title,
      content: memory.content.slice(0, 1000),
    }))
    : [];
  if (wants.memory) {
    context.memory = memories;
    sources.push(memories.length ? plural(memories.length, "saved memory") : "no saved memories yet");
  }
  const financeReport = finance && (mentionsMoney || scenarioIntent || focus === "finance") ? toFinanceReport(finance) : null;
  if (actionIntent) {
    context.actionTargets = relevantActionTargets.map(({ id, entity, title, data }) => ({
      id,
      entity,
      title,
      current: {
        ...data,
        ...(typeof data.content === "string" ? { content: data.content.slice(0, 500) } : {}),
      },
    }));
    sources.push(plural(relevantActionTargets.length, "record available for proposed changes"));
  }

  if (wants.schedule && (!mentionsGoals || mentionsSchedule || scenarioIntent || focus === "planner" || focus === "home")) {
    const scheduleDays = scenarioIntent ? 28 : 7;
    const nextWeek = (schedulesResult.data ?? []).filter((event) => {
      const start = new Date(event.starts_at).getTime();
      return start >= now.getTime() && start <= now.getTime() + scheduleDays * 24 * 60 * 60 * 1000;
    });
    sources.push(`${plural(nextWeek.length, "event")} in the next ${scheduleDays} days`);
    context.upcomingSchedule = nextWeek.slice(0, scenarioIntent ? 16 : 8).map((event) => ({
      title: event.title,
      description: event.description?.slice(0, 180) ?? "",
      starts_at: toLocal(event.starts_at, timeZone),
      ends_at: toLocal(event.ends_at, timeZone),
    }));
  }

  let habitStats: HabitRecordStat[] | null = null;
  let habitReport: HabitStat[] | null = null;
  if (wants.habits) {
    const habits = habitsResult.data ?? [];
    const start = shiftDate(localDate, -27);
    const { data: logs, error: logsError } = await client
      .from("habit_logs")
      .select("habit_id,log_date,completed,value")
      .eq("user_id", userId)
      .gte("log_date", start)
      .lte("log_date", localDate)
      .limit(3000);
    throwOnQueryError(logsError, "recent habit progress");
    const weekStart = shiftDate(localDate, -6);
    const daysDone = (habitId: string, from: string, to: string) =>
      new Set((logs ?? [])
        .filter((log) => log.habit_id === habitId && log.completed && log.log_date >= from && log.log_date <= to)
        .map((log) => log.log_date)).size;
    habitStats = habits.map((habit) => ({
      id: habit.id,
      title: habit.title,
      target: `${habit.target_value} ${habit.unit} a day`,
      last7: daysDone(habit.id, weekStart, localDate),
      previous7: daysDone(habit.id, start, shiftDate(localDate, -7)),
      doneToday: daysDone(habit.id, localDate, localDate) > 0,
    }));
    if (!mentionsGoals || mentionsHabits || scenarioIntent || focus === "growth" || focus === "analytics") {
      const relevant = new Set((scenarioIntent ? habits : selectRelevant(habits, tokens, 8)).map((habit) => habit.title));
      context.habits = habitStats
        .filter((habit) => relevant.has(habit.title))
        .map((habit) => {
          const record = habits.find((item) => item.id === habit.id);
          const measurements = (logs ?? [])
            .filter((log) => log.habit_id === habit.id && log.log_date >= start && log.log_date <= localDate && Number(log.value) > 0)
            .sort((left, right) => Number(left.value) - Number(right.value));
          const middle = Math.floor(measurements.length / 2);
          const medianValue = measurements.length
            ? measurements.length % 2
              ? Number(measurements[middle].value)
              : (Number(measurements[middle - 1].value) + Number(measurements[middle].value)) / 2
            : null;
          return {
            title: habit.title,
            target: habit.target,
            doneToday: habit.doneToday,
            daysDoneLast7: habit.last7,
            daysDoneWeekBefore: habit.previous7,
            daysWithRecordedValuesLast28: measurements.length,
            daysMeetingTargetLast28: measurements.filter((log) => Number(log.value) >= Number(record?.target_value)).length,
            medianRecordedValueLast28: medianValue,
          };
        });
      sources.push(plural(habits.length, "habit"));
      habitReport = habitStats.map(({ title, target, last7, previous7, doneToday }) => ({
        title,
        target,
        last7,
        previous7,
        doneToday,
      }));
    }
  }

  if (wants.tasks && (!mentionsGoals || mentionsTasks || mentionsSchedule || scenarioIntent || focus === "planner" || focus === "home")) {
    const openTasks = (tasksResult.data ?? []).filter((task) => !task.completed);
    sources.push(plural(openTasks.length, "open task"));
    context.openTasks = selectRelevant(openTasks, tokens).map((task) => ({
      title: task.title,
      description: task.description?.slice(0, 180) ?? "",
      due_at: toLocal(task.due_at, timeZone),
      priority: task.priority,
    }));
  }

  if (wants.goals) {
    const goals = goalsResult.data ?? [];
    const activeGoals = goals.filter((goal) => goal.status === "active");
    sources.push(plural(activeGoals.length, "active goal"));
    context.activeGoals = selectRelevant(activeGoals, tokens).map((goal) => ({
      title: goal.title,
      description: goal.description?.slice(0, 180) ?? "",
      target_date: goal.target_date,
      progress: goal.progress,
    }));

    const matchedGoals = goals
      .map((goal) => ({ goal, score: relevance(goal, tokens) }))
      .filter(({ score }) => score > 0)
      .sort((left, right) => right.score - left.score)
      .slice(0, 3);
    if (mentionsGoals) context.goalLinkSearch = matchedGoals.map(({ goal }) => goal.title);
    const linkedNotesByGoal = new Map<string, Array<{ title: string; content: string }>>();
    if (wants.notes) {
      await Promise.all(matchedGoals.map(async ({ goal }) => {
        const { data, error } = await client
          .from("notes")
          .select("title,content")
          .eq("user_id", userId)
          .eq("goal_id", goal.id)
          .order("updated_at", { ascending: false })
          .limit(5);
        throwOnQueryError(error, `notes linked to goal "${goal.title}"`);
        linkedNotesByGoal.set(goal.id, data ?? []);
      }));
    }
    const goalActivity = matchedGoals.map(({ goal }) => {
      const linked: Record<string, unknown> = {};
      if (wants.tasks) {
        const tasks = (tasksResult.data ?? []).filter((task) => task.goal_id === goal.id && !task.completed);
        if (tasks.length) {
          linked.openTasks = tasks.slice(0, 8).map((task) => ({
            title: task.title,
            priority: task.priority,
            due_at: toLocal(task.due_at, timeZone),
          }));
        }
      }
      if (wants.schedule) {
        const events = (schedulesResult.data ?? []).filter((event) => event.goal_id === goal.id);
        if (events.length) {
          linked.upcomingSchedule = events.slice(0, 8).map((event) => ({
            title: event.title,
            starts_at: toLocal(event.starts_at, timeZone),
            ends_at: toLocal(event.ends_at, timeZone),
          }));
        }
      }
      if (wants.habits) {
        const goalHabits = (habitsResult.data ?? []).filter((habit) => habit.goal_id === goal.id);
        const statsById = new Map<string, HabitRecordStat>();
        (habitStats ?? []).forEach((habit) => statsById.set(habit.id, habit));
        const habits = goalHabits.slice(0, 8).map((habit) => {
          const stats = statsById.get(habit.id);
          return {
            title: habit.title,
            target: `${habit.target_value} ${habit.unit} a day`,
            ...(stats ? { doneToday: stats.doneToday, daysDoneLast7: stats.last7 } : {}),
          };
        });
        if (habits.length) linked.habits = habits;
      }
      if (finance) {
        const activity = finance.goalActivity.find((item) => item.goalId === goal.id);
        if (activity) {
          linked.financeThisMonth = {
            income: activity.income,
            spending: activity.spent,
            transactions: activity.transactions,
            period: finance.month,
          };
        }
      }
      const relatedNotes = linkedNotesByGoal.get(goal.id) ?? [];
      if (relatedNotes.length) {
        linked.notes = relatedNotes.map((note) => ({
          title: note.title || "Untitled",
          excerpt: note.content.slice(0, 400),
        }));
      }
      return { goalTitle: goal.title, linked };
    }).filter((item) => Object.keys(item.linked).length > 0);

    if (goalActivity.length) {
      context.explicitGoalLinks = goalActivity;
      sources.push(`${plural(goalActivity.length, "goal")} with explicitly linked records`);
    }
    if (wants.tasks || wants.schedule) sources.push("Planner checked for explicit goal links");
    if (wants.habits) sources.push("Growth habits checked for explicit goal links");
    if (finance) sources.push("Finance checked for explicit goal links");
    if (notes) sources.push("Knowledge notes checked for explicit goal links");
  }

  if (financeReport) {
    context.finance = financeReport;
    sources.push(`Finance summary for ${financeReport.month}`);
  }
  if (notes && (!mentionsGoals || mentionsNotes || scenarioIntent || focus === "knowledge" || noteId)) {
    if (notes.openNote) {
      context.openNote = {
        title: notes.openNote.title,
        content: notes.openNote.content,
        updated_at: notes.openNote.updated_at,
      };
    } else {
      context.relevantNotes = notes.relevantNotes.map((note) => ({
        title: note.title,
        excerpt: note.excerpt,
      }));
    }
    sources.push(notes.openNote
      ? `Note “${notes.openNote.title}”`
      : plural(notes.relevantNotes.length, "note"));
  }

  return {
    text: JSON.stringify(context).slice(0, 16000),
    sources,
    finance: financeReport,
    habits: habitReport,
    memory: wants.memory ? memories : null,
    actionTargets: relevantActionTargets,
  };
}
