// Pure rules for which reminders are due. No database or network access.

export type Settings = {
  timezone: string;
  morning_enabled: boolean;
  morning_time: string;
  event_enabled: boolean;
  deadline_enabled: boolean;
  habit_enabled: boolean;
  habit_time: string;
  // Added by migration 12; missing on an older database.
  conflict_enabled?: boolean;
  money_enabled?: boolean;
  weekly_enabled?: boolean;
  weekly_day?: number;
  weekly_time?: string;
  insight_limit?: number;
  quiet_start?: string;
  quiet_end?: string;
};

export type ReminderData = {
  tasks: Array<{ id?: string; title: string; due_at: string | null; completed: boolean }>;
  schedules: Array<{ id: string; title: string; starts_at: string; ends_at?: string; kind?: string; done_at?: string | null }>;
  habits: Array<{ id: string; title: string }>;
  habitLogs: Array<{ habit_id: string; log_date: string; completed: boolean }>;
  // Open tasks whose due time has passed; only counted for the morning briefing.
  overdueCount?: number;
  // All open tasks, also only counted for the morning briefing.
  openCount?: number;
};

// What the notification's buttons act on, when it is about exactly one record.
export type ReminderAct =
  | { kind: "task"; id: string; due: string }
  | { kind: "habit"; id: string; date: string };

export type Reminder = {
  key: string;
  title: string;
  body: string;
  url: string;
  act?: ReminderAct;
  // Planned work that has just started; Telegram puts buttons under it.
  block?: { id: string };
  // The day has no plan yet; Telegram offers a button that opens the planner.
  planNudge?: boolean;
  // A longer text for Telegram than fits a notification (the weekly review).
  telegramBody?: string;
};

const minute = 60_000;
const eventLead = 30 * minute;
// The cron runs every five minutes; a later "it has started" is just noise.
const startGrace = 10 * minute;
// A timed reminder may still be sent this long after its set time.
const windowMinutes = 60;
const deadlineHour = 18;
const recapTime = "21:00";

export function safeTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return value;
  } catch {
    return "UTC";
  }
}

export function localParts(date: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date).map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

function nextDay(dateKey: string) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function isDueAt(nowMinutes: number, time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  const target = hours * 60 + minutes;
  return nowMinutes >= target && nowMinutes < target + windowMinutes;
}

function listTitles(items: Array<{ title: string }>) {
  const names = items.slice(0, 3).map((item) => item.title).join(", ");
  return items.length > 3 ? `${names} dan ${items.length - 3} lagi` : names;
}

function dotted(time: string) {
  return time.replace(":", ".");
}

export function selectReminders(settings: Settings, data: ReminderData, now: Date): Reminder[] {
  const timeZone = safeTimeZone(settings.timezone);
  const today = localParts(now, timeZone);
  const openTasks = data.tasks.filter((task) => !task.completed && task.due_at);
  const dueOn = (dateKey: string) =>
    openTasks.filter((task) => localParts(new Date(task.due_at!), timeZone).date === dateKey);
  const reminders: Reminder[] = [];

  if (settings.event_enabled) {
    data.schedules.forEach((event) => {
      const startsAt = new Date(event.starts_at);
      const startsIn = startsAt.getTime() - now.getTime();
      // A break needs no announcement.
      if (event.kind === "rest" || event.done_at || startsIn > eventLead || startsIn <= -startGrace) return;
      const local = localParts(startsAt, timeZone);
      if (startsIn <= 0) {
        reminders.push({
          key: `start:${event.id}:${startsAt.getTime()}`,
          title: `Sekarang: ${event.title}`,
          body: event.ends_at ? `Sampai ${dotted(localParts(new Date(event.ends_at), timeZone).time)}.` : "Mulai sekarang.",
          url: `/planner?date=${local.date}`,
          ...(event.kind === "focus" ? { block: { id: event.id } } : {}),
        });
        return;
      }
      // Planned blocks follow one another all day; one ping each is enough.
      if (event.kind === "focus") return;
      reminders.push({
        // The start time is part of the key, so a moved event reminds again.
        key: `event:${event.id}:${startsAt.getTime()}`,
        title: event.title,
        body: `Mulai jam ${dotted(local.time)}, ${Math.ceil(startsIn / minute)} menit lagi.`,
        url: `/planner?date=${local.date}`,
      });
    });
  }

  if (settings.morning_enabled && isDueAt(today.minutes, settings.morning_time)) {
    const tasks = dueOn(today.date);
    const events = data.schedules
      .filter((event) => localParts(new Date(event.starts_at), timeZone).date === today.date)
      .sort((left, right) => Date.parse(left.starts_at) - Date.parse(right.starts_at));
    const overdue = data.overdueCount ?? 0;
    const open = data.openCount ?? 0;
    // Without a plan nothing guides the day, so say that first.
    if (open && !events.some((event) => event.kind === "focus")) {
      const first = events[0]
        ? ` Acara pertama: ${events[0].title} jam ${dotted(localParts(new Date(events[0].starts_at), timeZone).time)}.`
        : "";
      reminders.push({
        key: `morning:${today.date}`,
        title: "Pagi! Hari ini belum diplan",
        body: `Ada ${open} tugas terbuka. Tekan Plan biar tau jam berapa ngapain.${first}`,
        url: "/planner?plan=1",
        planNudge: true,
      });
    } else if (tasks.length || events.length || overdue) {
      const parts = [`${events.length} acara dan ${tasks.length} tugas jatuh tempo hari ini`];
      if (overdue) parts.push(`${overdue} sudah lewat tenggat`);
      const first = events[0]
        ? ` Pertama: ${events[0].title} jam ${dotted(localParts(new Date(events[0].starts_at), timeZone).time)}.`
        : tasks.length
        ? ` Jatuh tempo: ${listTitles(tasks)}.`
        : "";
      const clash = overlappingPairs(events)[0];
      const warning = clash
        ? ` Awas, ${clash[0].title} dan ${clash[1].title} bentrok jam ${dotted(localParts(new Date(clash[1].starts_at), timeZone).time)}.`
        : "";
      reminders.push({
        key: `morning:${today.date}`,
        title: "Selamat pagi · NEXUS Core",
        body: `${parts.join(", ")}.${first}${warning}`,
        url: "/assistant",
      });
    }
  }

  if (settings.event_enabled && isDueAt(today.minutes, recapTime)) {
    const focus = data.schedules.filter((event) =>
      event.kind === "focus" && localParts(new Date(event.starts_at), timeZone).date === today.date
    );
    const left = focus.filter((event) => !event.done_at);
    // Work still running or ahead is not "left undone" yet.
    const waiting = left.some((event) => event.ends_at && Date.parse(event.ends_at) > now.getTime());
    if (focus.length && !waiting) {
      const names = left.slice(0, 3).map((event) => event.title).join(", ");
      const more = left.length > 3 ? ` dan ${left.length - 3} lagi` : "";
      reminders.push({
        key: `recap:${today.date}`,
        title: `Rekap: ${focus.length - left.length} dari ${focus.length} blok beres`,
        body: left.length
          ? `Belum: ${names}${more}. Tugasnya masih ada, bisa masuk lagi pas Plan besok.`
          : "Mantap, semua kelar hari ini. 🎉",
        url: `/planner?date=${today.date}`,
      });
    }
  }

  if (settings.deadline_enabled && isDueAt(today.minutes, `${deadlineHour}:00`)) {
    const tomorrow = nextDay(today.date);
    const tasks = dueOn(tomorrow);
    if (tasks.length) {
      reminders.push({
        key: `deadline:${tomorrow}`,
        title: "Deadline besok",
        body: listTitles(tasks),
        url: `/planner?date=${tomorrow}`,
        // Buttons only when there is one task, so they cannot be ambiguous.
        ...(tasks.length === 1 && tasks[0].id ? { act: { kind: "task" as const, id: tasks[0].id, due: tasks[0].due_at! } } : {}),
      });
    }
  }

  if (settings.habit_enabled && isDueAt(today.minutes, settings.habit_time)) {
    const done = new Set(
      data.habitLogs
        .filter((log) => log.log_date === today.date && log.completed)
        .map((log) => log.habit_id),
    );
    const remaining = data.habits.filter((habit) => !done.has(habit.id));
    if (remaining.length) {
      reminders.push({
        key: `habit:${today.date}`,
        title: "Habit hari ini belum beres",
        body: listTitles(remaining),
        url: "/growth",
        ...(remaining.length === 1 ? { act: { kind: "habit" as const, id: remaining[0].id, date: today.date } } : {}),
      });
    }
  }

  return reminders;
}

// The briefing and whatever starts at the same moment arrive as one message.
// `keys` lists everything a message covers, so none of it is sent again.
export function mergeMorning(reminders: Reminder[]): Array<Reminder & { keys: string[] }> {
  const morning = reminders.find((item) => item.key.startsWith("morning:"));
  const starts = morning ? reminders.filter((item) => item.key.startsWith("start:")) : [];
  return reminders
    .filter((item) => !starts.includes(item))
    .map((item) => {
      if (item !== morning || !starts.length) return { ...item, keys: [item.key] };
      const block = starts.find((start) => start.block)?.block;
      return {
        ...item,
        body: [item.body, ...starts.map((start) => `${start.title}. ${start.body}`)].join("\n"),
        ...(block ? { block } : {}),
        keys: [item.key, ...starts.map((start) => start.key)],
      };
    });
}

// Subscriptions come from the browser, so only known push services are called.
export function isPushEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && !url.port && [
      /^fcm\.googleapis\.com$/,
      /(^|\.)push\.services\.mozilla\.com$/,
      /(^|\.)notify\.windows\.com$/,
      /(^|\.)push\.apple\.com$/,
    ].some((pattern) => pattern.test(url.hostname));
  } catch {
    return false;
  }
}

// ---------- Proactive NEXUS Core insights (migration 12) ----------

type TimedEvent = { id: string; title: string; starts_at: string; ends_at?: string };

export function overlappingPairs<T extends TimedEvent>(events: T[]): Array<[T, T]> {
  const timed = events
    .filter((event) => event.ends_at && Date.parse(event.ends_at) > Date.parse(event.starts_at))
    .sort((left, right) => Date.parse(left.starts_at) - Date.parse(right.starts_at));
  const pairs: Array<[T, T]> = [];
  timed.forEach((event, index) => {
    timed.slice(index + 1).forEach((other) => {
      if (Date.parse(other.starts_at) < Date.parse(event.ends_at!)) pairs.push([event, other]);
    });
  });
  return pairs;
}

function toMinutes(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

// Quiet hours may run past midnight, such as 22:00 to 07:00.
export function inQuietHours(nowMinutes: number, start = "22:00", end = "07:00") {
  const from = toMinutes(start);
  const until = toMinutes(end);
  if (from === until) return false;
  return from < until ? nowMinutes >= from && nowMinutes < until : nowMinutes >= from || nowMinutes < until;
}

export const moneyCheckTime = "20:00";

export type MoneyData = {
  month: string;
  balance: number;
  spent: number;
  spentSameDaysLastMonth: number;
  topCategory: string | null;
};

const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

export function isMoneyCheckDue(settings: Settings, now: Date) {
  const today = localParts(now, safeTimeZone(settings.timezone));
  return settings.money_enabled !== false && isDueAt(today.minutes, moneyCheckTime);
}

// Candidates only: the caller applies quiet hours and the daily limit, in
// this order of importance.
export function selectInsights(
  settings: Settings,
  data: Pick<ReminderData, "schedules">,
  money: MoneyData | null,
  now: Date,
): Reminder[] {
  const timeZone = safeTimeZone(settings.timezone);
  const insights: Reminder[] = [];

  if (settings.conflict_enabled !== false) {
    const horizon = now.getTime() + 24 * 60 * minute;
    const upcoming = data.schedules.filter((event) => {
      const starts = Date.parse(event.starts_at);
      return starts > now.getTime() && starts <= horizon;
    });
    overlappingPairs(upcoming).slice(0, 3).forEach(([first, second]) => {
      const range = (event: TimedEvent) =>
        `${localParts(new Date(event.starts_at), timeZone).time}–${localParts(new Date(event.ends_at!), timeZone).time}`;
      const day = localParts(new Date(second.starts_at), timeZone).date;
      insights.push({
        // Moving either event changes the key, so a new clash alerts again.
        key: `insight:conflict:${first.id}:${second.id}:${Date.parse(first.starts_at)}:${Date.parse(second.starts_at)}`,
        title: "Jadwal bentrok",
        body: `${first.title} (${range(first)}) dan ${second.title} (${range(second)}) barengan. Buka Planner buat geser salah satu.`,
        url: `/planner?date=${day}`,
      });
    });
  }

  if (money && settings.money_enabled !== false) {
    if (money.balance < 0) {
      insights.push({
        key: `insight:money-negative:${money.month}`,
        title: "Saldo minus",
        body: `Bulan ini kurang ${rupiah.format(-money.balance)}, sudah dihitung sisa bulan lalu.`,
        url: "/finance",
      });
    } else if (money.spentSameDaysLastMonth > 0 && money.spent >= money.spentSameDaysLastMonth * 1.2) {
      const change = Math.round(((money.spent - money.spentSameDaysLastMonth) / money.spentSameDaysLastMonth) * 100);
      // At most one per week of the month.
      const week = Math.floor((Number(localParts(now, timeZone).date.slice(8)) - 1) / 7);
      insights.push({
        key: `insight:money-up:${money.month}:w${week}`,
        title: `Pengeluaran naik ${change}%`,
        body: `${rupiah.format(money.spent)} bulan ini, dibanding ${rupiah.format(money.spentSameDaysLastMonth)} di tanggal yang sama bulan lalu${
          money.topCategory ? `, paling banyak ${money.topCategory}` : ""
        }.`,
        url: "/finance",
      });
    }
  }

  return insights;
}

export type WeeklyData = {
  tasksDone: number;
  tasksDoneBefore: number;
  habitRate: number | null;
  spent: number;
  spentBefore: number;
};

export function isWeeklyDue(settings: Settings, now: Date) {
  if (settings.weekly_enabled === false) return false;
  const timeZone = safeTimeZone(settings.timezone);
  const today = localParts(now, timeZone);
  const weekday = new Date(`${today.date}T12:00:00Z`).getUTCDay();
  return weekday === (settings.weekly_day ?? 0) && isDueAt(today.minutes, settings.weekly_time ?? "19:00");
}

export function weeklyReview(settings: Settings, data: WeeklyData, now: Date): Reminder {
  const today = localParts(now, safeTimeZone(settings.timezone)).date;
  const parts = [`${data.tasksDone} tugas beres (minggu sebelumnya ${data.tasksDoneBefore})`];
  if (data.habitRate !== null) parts.push(`habit ${data.habitRate}% dari hari`);
  if (data.spent || data.spentBefore) {
    const change = data.spentBefore ? Math.round(((data.spent - data.spentBefore) / data.spentBefore) * 100) : null;
    parts.push(`keluar ${rupiah.format(data.spent)}${change === null ? "" : ` (${change > 0 ? "+" : ""}${change}%)`}`);
  }
  return {
    key: `weekly:${today}`,
    title: "Rekap minggu ini",
    body: `${parts.join(" · ")}.`,
    url: "/analytics",
  };
}
