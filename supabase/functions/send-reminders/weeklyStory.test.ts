// Run with: node --experimental-strip-types --test supabase/functions/send-reminders/weeklyStory.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanStory, weeklyPrompt, type WeekDetail } from "./weeklyStory.ts";

const week: WeekDetail = {
  tasksDone: ["Laporan bab 2", "Bayar kos"],
  tasksDoneCount: 2,
  tasksDoneBefore: 5,
  overdue: ["Revisi proposal"],
  blocks: { planned: 6, done: 3 },
  habits: [{ title: "Baca", days: 5 }, { title: "Lari", days: 1 }],
  habitRate: 43,
  spent: 350000,
  spentBefore: 200000,
  topCategories: [{ category: "Makan", amount: 250000 }],
};

test("only the modules shared with Core reach the model", () => {
  const planner = weeklyPrompt(week, ["planner"], "2026-12-20");
  assert.ok(planner);
  const data = JSON.parse(planner.data);
  assert.deepEqual(data.tasks.done, ["Laporan bab 2", "Bayar kos"]);
  assert.equal(data.habits, undefined);
  assert.equal(data.money, undefined);

  const all = JSON.parse(weeklyPrompt(week, ["planner", "growth", "finance"], "2026-12-20")!.data);
  assert.deepEqual(all.habits.each, [{ title: "Baca", days: 5 }, { title: "Lari", days: 1 }]);
  assert.equal(all.money.spentThisWeek, "Rp 350.000");
  assert.equal(all.money.change, "+75%");
});

test("nothing is written when no part of the week is shared", () => {
  assert.equal(weeklyPrompt(week, [], "2026-12-20"), null);
  assert.equal(weeklyPrompt(week, ["knowledge", "memory"], "2026-12-20"), null);
});

test("a week with nothing in it is not worth a story", () => {
  const quiet: WeekDetail = { ...week, tasksDone: [], tasksDoneCount: 0, tasksDoneBefore: 0, overdue: [], blocks: null, habits: [], habitRate: null, spent: 0, spentBefore: 0, topCategories: [] };
  assert.equal(weeklyPrompt(quiet, ["planner", "growth", "finance"], "2026-12-20"), null);
});

test("long lists and titles are cut down", () => {
  const many = { ...week, tasksDone: Array.from({ length: 30 }, (_, index) => `Tugas ${index} ${"x".repeat(200)}`) };
  const data = JSON.parse(weeklyPrompt(many, ["planner"], "2026-12-20")!.data);
  assert.equal(data.tasks.done.length, 12);
  assert.ok(data.tasks.done[0].length <= 80);
});

test("the instruction asks for short, plain Indonesian built only from the data", () => {
  const { system } = weeklyPrompt(week, ["planner"], "2026-12-20")!;
  assert.match(system, /Indonesian/);
  assert.match(system, /plain text/i);
  assert.match(system, /only/i);
});

test("the story is cleaned for Telegram", () => {
  assert.equal(cleanStory("**Minggu yang padat!**\n## Yang jalan\n* Laporan beres"), "Minggu yang padat!\nYang jalan\n• Laporan beres");
  assert.equal(cleanStory("   "), null);
  assert.equal(cleanStory(undefined), null);
  assert.ok(cleanStory("a".repeat(3000))!.length <= 1200);
});
