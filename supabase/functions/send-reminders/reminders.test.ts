// Run with: node --test supabase/functions/send-reminders/reminders.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { selectReminders, type Settings } from "./reminders.ts";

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
  assert.equal(reminder.title, "Now: Matematika");
  assert.equal(reminder.body, "Until 15:30.");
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
  assert.match(early.body, /in 15 minutes/);
});
