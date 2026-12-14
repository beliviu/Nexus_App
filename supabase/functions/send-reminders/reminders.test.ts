// Run with: node --test supabase/functions/send-reminders/reminders.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeMorning, selectInsights, selectReminders, type Settings, weeklyReview } from "./reminders.ts";

const settings: Settings = {
  timezone: "Asia/Jakarta",
  morning_enabled: false,
  morning_time: "07:00",
  event_enabled: false,
  deadline_enabled: true,
  habit_enabled: true,
  habit_time: "19:00",
};
// 18:05 in Jakarta, inside the 6 PM deadline window.
const evening = new Date("2026-12-14T11:05:00Z");
const empty = { tasks: [], schedules: [], habits: [], habitLogs: [] };

test("one task due tomorrow gets buttons that name it", () => {
  const due = "2026-12-15T10:00:00Z";
  const [reminder] = selectReminders(settings, { ...empty, tasks: [{ id: "t1", title: "Laporan", due_at: due, completed: false }] }, evening);
  assert.deepEqual(reminder.act, { kind: "task", id: "t1", due });
});

test("several tasks due tomorrow get no buttons, so they cannot be ambiguous", () => {
  const tasks = ["t1", "t2"].map((id) => ({ id, title: id, due_at: "2026-12-15T10:00:00Z", completed: false }));
  const [reminder] = selectReminders(settings, { ...empty, tasks }, evening);
  assert.equal(reminder.act, undefined);
});

test("one unfinished habit gets a check-in button for today's local date", () => {
  const at = new Date("2026-12-14T12:05:00Z"); // 19:05 in Jakarta
  const habits = [{ id: "h1", title: "Baca" }];
  const [reminder] = selectReminders({ ...settings, deadline_enabled: false }, { ...empty, habits }, at);
  assert.deepEqual(reminder.act, { kind: "habit", id: "h1", date: "2026-12-14" });
  const two = selectReminders({ ...settings, deadline_enabled: false }, { ...empty, habits: [...habits, { id: "h2", title: "Lari" }] }, at);
  assert.equal(two[0].act, undefined);
});

const eventSettings: Settings = { ...settings, event_enabled: true, deadline_enabled: false, habit_enabled: false };
// 14:02 in Jakarta, just after a block that started at 14:00.
const justStarted = new Date("2026-12-14T07:02:00Z");
const running = { id: "s1", title: "Matematika", starts_at: "2026-12-14T07:00:00Z", ends_at: "2026-12-14T08:30:00Z", kind: "focus" };

test("a block that has just started says what to do now and until when", () => {
  const [reminder, ...rest] = selectReminders(eventSettings, { ...empty, schedules: [running] }, justStarted);
  assert.equal(rest.length, 0);
  assert.equal(reminder.title, "Sekarang: Matematika");
  assert.equal(reminder.body, "Sampai 15.30.");
  assert.equal(reminder.key, `start:s1:${Date.parse(running.starts_at)}`);
});

test("no start message for a finished or long-running block", () => {
  const done = { ...running, done_at: "2026-12-14T07:01:00Z" };
  assert.deepEqual(selectReminders(eventSettings, { ...empty, schedules: [done] }, justStarted), []);
  assert.deepEqual(selectReminders(eventSettings, { ...empty, schedules: [running] }, new Date("2026-12-14T07:20:00Z")), []);
});

test("planned blocks ping when they start, fixed events also half an hour early", () => {
  const soon = new Date("2026-12-14T06:45:00Z");
  assert.deepEqual(selectReminders(eventSettings, { ...empty, schedules: [running] }, soon), []);
  const [early] = selectReminders(eventSettings, { ...empty, schedules: [{ ...running, kind: "fixed" }] }, soon);
  assert.equal(early.body, "Mulai jam 14.00, 15 menit lagi.");
});

test("only planned work gets buttons on its start message", () => {
  const [focus] = selectReminders(eventSettings, { ...empty, schedules: [running] }, justStarted);
  assert.deepEqual(focus.block, { id: "s1" });
  const [fixed] = selectReminders(eventSettings, { ...empty, schedules: [{ ...running, kind: "fixed" }] }, justStarted);
  assert.equal(fixed.block, undefined);
});

const morningSettings: Settings = { ...settings, morning_enabled: true, deadline_enabled: false, habit_enabled: false };
const sevenAm = new Date("2026-12-14T00:05:00Z"); // 07:05 in Jakarta

test("a morning with open tasks and no plan asks to plan the day", () => {
  const [reminder] = selectReminders(morningSettings, { ...empty, openCount: 3 }, sevenAm);
  assert.equal(reminder.title, "Pagi! Hari ini belum diplan");
  assert.equal(reminder.url, "/planner?plan=1");
  assert.equal(reminder.planNudge, true);
  assert.match(reminder.body, /3 tugas/);
});

test("a planned day or an empty list gets no nudge", () => {
  const planned = selectReminders(morningSettings, { ...empty, openCount: 3, schedules: [running] }, sevenAm);
  assert.equal(planned[0].planNudge, undefined);
  assert.equal(planned[0].url, "/assistant");
  assert.equal(planned[0].title, "Selamat pagi · NEXUS Core");
  assert.equal(planned[0].body, "1 acara dan 0 tugas jatuh tempo hari ini. Pertama: Matematika jam 14.00.");
  assert.deepEqual(selectReminders(morningSettings, { ...empty, openCount: 0 }, sevenAm), []);
});

const ninePm = new Date("2026-12-14T14:05:00Z"); // 21:05 in Jakarta
const quiet = { ...eventSettings };
const morningBlock = { ...running, id: "a", title: "Laporan", starts_at: "2026-12-14T01:00:00Z", ends_at: "2026-12-14T02:00:00Z" };

test("the evening recap counts planned blocks and names what is left", () => {
  const done = { ...running, id: "b", done_at: "2026-12-14T08:00:00Z" };
  const lunch = { ...running, id: "l", kind: "rest" };
  const [recap] = selectReminders(quiet, { ...empty, schedules: [morningBlock, done, lunch] }, ninePm);
  assert.equal(recap.key, "recap:2026-12-14");
  assert.equal(recap.title, "Rekap: 1 dari 2 blok beres");
  assert.match(recap.body, /Belum: Laporan\./);
});

test("the recap waits for running work and is silent without a plan", () => {
  const late = { ...running, starts_at: "2026-12-14T14:00:00Z", ends_at: "2026-12-14T14:30:00Z", done_at: null, kind: "focus" };
  assert.ok(!selectReminders(quiet, { ...empty, schedules: [morningBlock, late] }, ninePm).some((item) => item.key.startsWith("recap:")));
  assert.deepEqual(selectReminders(quiet, empty, ninePm), []);
});

test("breaks are not announced", () => {
  const rest = { ...running, kind: "rest" };
  assert.deepEqual(selectReminders(eventSettings, { ...empty, schedules: [rest] }, justStarted), []);
  assert.deepEqual(selectReminders(eventSettings, { ...empty, schedules: [rest] }, new Date("2026-12-14T06:45:00Z")), []);
});

test("what starts at the morning briefing joins it in one message", () => {
  const block = { ...running, title: "English", starts_at: "2026-12-14T00:00:00Z", ends_at: "2026-12-14T02:30:00Z" };
  const due = selectReminders({ ...morningSettings, event_enabled: true }, { ...empty, schedules: [block] }, new Date("2026-12-14T00:02:00Z"));
  assert.equal(due.length, 2);
  const [only, ...others] = mergeMorning(due);
  assert.equal(others.length, 0);
  assert.equal(only.title, "Selamat pagi · NEXUS Core");
  assert.match(only.body, /\nSekarang: English\. Sampai 09\.30\.$/);
  assert.deepEqual(only.block, { id: "s1" });
  // Both are marked as sent, so the next run does not repeat the start.
  assert.deepEqual(only.keys, ["morning:2026-12-14", `start:s1:${Date.parse(block.starts_at)}`]);
});

test("a start on its own is left as it is", () => {
  const [alone] = mergeMorning(selectReminders(eventSettings, { ...empty, schedules: [running] }, justStarted));
  assert.equal(alone.title, "Sekarang: Matematika");
  assert.deepEqual(alone.keys, [alone.key]);
});

test("the rest of the messages are in Indonesian", () => {
  const [deadline] = selectReminders(settings, { ...empty, tasks: [{ id: "t1", title: "Laporan", due_at: "2026-12-15T10:00:00Z", completed: false }] }, evening);
  assert.equal(deadline.title, "Deadline besok");
  const names = ["Baca", "Lari", "Jurnal", "Doa", "Stretch"].map((title) => ({ id: title, title }));
  const [habit] = selectReminders({ ...settings, deadline_enabled: false }, { ...empty, habits: names }, new Date("2026-12-14T12:05:00Z"));
  assert.equal(habit.title, "Habit hari ini belum beres");
  assert.equal(habit.body, "Baca, Lari, Jurnal dan 2 lagi");

  const review = weeklyReview(settings, { tasksDone: 1, tasksDoneBefore: 6, habitRate: 2, spent: 49150, spentBefore: 98300 }, evening);
  assert.equal(review.title, "Rekap minggu ini");
  assert.match(review.body, /^1 tugas beres \(minggu sebelumnya 6\) · habit 2% dari hari · keluar Rp\s?49\.150 \(-50%\)\.$/);

  const clash = [
    { id: "a", title: "Kelas", starts_at: "2026-12-14T12:00:00Z", ends_at: "2026-12-14T13:00:00Z" },
    { id: "b", title: "Gym", starts_at: "2026-12-14T12:30:00Z", ends_at: "2026-12-14T13:30:00Z" },
  ];
  const [conflict, money] = selectInsights(settings, { schedules: clash }, { month: "2026-12", balance: -5000, spent: 0, spentSameDaysLastMonth: 0, topCategory: null }, evening);
  assert.equal(conflict.title, "Jadwal bentrok");
  assert.match(conflict.body, /barengan/);
  assert.equal(money.title, "Saldo minus");
});
