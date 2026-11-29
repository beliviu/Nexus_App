// Pure rules for which reminders are due. No database or network access.

export type Settings = {
  timezone: string;
  morning_enabled: boolean;
  morning_time: string;
  event_enabled: boolean;
  deadline_enabled: boolean;
  habit_enabled: boolean;
  habit_time: string;
};

export type ReminderData = {
  tasks: Array<{ title: string; due_at: string | null; completed: boolean }>;
  schedules: Array<{ id: string; title: string; starts_at: string }>;
  habits: Array<{ id: string; title: string }>;
  habitLogs: Array<{ habit_id: string; log_date: string; completed: boolean }>;
};

export type Reminder = { key: string; title: string; body: string; url: string };

const minute = 60_000;
const eventLead = 30 * minute;
// A timed reminder may still be sent this long after its set time.
const windowMinutes = 60;
const deadlineHour = 18;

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

function isDueAt(nowMinutes: number, time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  const target = hours * 60 + minutes;
  return nowMinutes >= target && nowMinutes < target + windowMinutes;
}

function listTitles(items: Array<{ title: string }>) {
  const names = items.slice(0, 3).map((item) => item.title).join(", ");
  return items.length > 3 ? `${names} and ${items.length - 3} more` : names;
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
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
      if (startsIn <= 0 || startsIn > eventLead) return;
      const local = localParts(startsAt, timeZone);
      reminders.push({
        // The start time is part of the key, so a moved event reminds again.
        key: `event:${event.id}:${startsAt.getTime()}`,
        title: event.title,
        body: `Starts at ${local.time}, in ${Math.ceil(startsIn / minute)} minutes.`,
        url: `/planner?date=${local.date}`,
      });
    });
  }

  if (settings.morning_enabled && isDueAt(today.minutes, settings.morning_time)) {
    const tasks = dueOn(today.date);
    const events = data.schedules
      .filter((event) => localParts(new Date(event.starts_at), timeZone).date === today.date)
      .sort((left, right) => Date.parse(left.starts_at) - Date.parse(right.starts_at));
    if (tasks.length || events.length) {
      const first = events[0]
        ? ` First: ${events[0].title} at ${localParts(new Date(events[0].starts_at), timeZone).time}.`
        : ` Due: ${listTitles(tasks)}.`;
      reminders.push({
        key: `morning:${today.date}`,
        title: "Your day",
        body: `${plural(events.length, "event")} and ${plural(tasks.length, "task")} due.${first}`,
        url: "/",
      });
    }
  }

  if (settings.deadline_enabled && isDueAt(today.minutes, `${deadlineHour}:00`)) {
    const tomorrow = nextDay(today.date);
    const tasks = dueOn(tomorrow);
    if (tasks.length) {
      reminders.push({
        key: `deadline:${tomorrow}`,
        title: "Due tomorrow",
        body: listTitles(tasks),
        url: `/planner?date=${tomorrow}`,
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
        title: "Still time for your habits",
        body: listTitles(remaining),
        url: "/growth",
      });
    }
  }

  return reminders;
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
