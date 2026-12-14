// Run with: node --experimental-strip-types --test supabase/functions/telegram-bot/apply.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assertVersion,
  entityTables,
  isExpired,
  planDelete,
  planUpdate,
  ProposalError,
  validateMemory,
} from "./apply.ts";

const zone = "Asia/Jakarta";
const stamp = "2026-12-14T03:00:00.123+00:00";
// 14 December 2026, 10:00 in Jakarta.
const now = new Date("2026-12-14T03:00:00Z");

const task = {
  id: "t1", title: "Laporan", description: "", due_at: "2026-12-15T16:59:00+00:00",
  priority: "medium", completed: false, goal_id: null, updated_at: stamp,
};

test("every entity the model can touch has a table", () => {
  assert.deepEqual(Object.keys(entityTables).sort(), ["goal", "habit", "note", "schedule", "task", "transaction"]);
  assert.equal(entityTables.transaction, "finance_transactions");
});

test("a task due time arrives as local wall time and is stored as UTC", () => {
  const updates = planUpdate("task", task, { due_at: "2026-12-16T09:00" }, stamp, zone);
  assert.equal(updates.due_at, "2026-12-16T02:00:00.000Z");
  assert.equal(updates.title, "Laporan");
  assert.equal(updates.priority, "medium");
  assert.equal(updates.completed, false);
});

test("a task can be ticked off, and its due time removed", () => {
  assert.equal(planUpdate("task", task, { completed: true }, stamp, zone).completed, true);
  assert.equal(planUpdate("task", task, { due_at: null }, stamp, zone).due_at, null);
});

test("a changed version stops the update and the delete", () => {
  assert.throws(() => planUpdate("task", task, { title: "Baru" }, "2026-12-14T04:00:00+00:00", zone), ProposalError);
  assert.throws(() => planDelete({ ...task }, "2026-01-01T00:00:00+00:00"), /berubah/);
  assert.throws(() => assertVersion(task, ""), /versi/);
  assert.throws(() => assertVersion(null, stamp), /tidak ketemu/);
  assert.doesNotThrow(() => planDelete(task, stamp));
});

test("a schedule must still end after it starts", () => {
  const event = {
    id: "s1", title: "Meeting", description: "", starts_at: "2026-12-15T03:00:00+00:00",
    ends_at: "2026-12-15T04:00:00+00:00", goal_id: null, kind: "fixed", task_id: null, done_at: null, updated_at: stamp,
  };
  const moved = planUpdate("schedule", event, { starts_at: "2026-12-15T11:00", ends_at: "2026-12-15T12:00" }, stamp, zone);
  assert.equal(moved.starts_at, "2026-12-15T04:00:00.000Z");
  assert.equal(moved.kind, "fixed");
  assert.throws(() => planUpdate("schedule", event, { ends_at: "2026-12-15T09:00" }, stamp, zone), /setelah/);
});

test("a goal cannot be completed before it is at 100 percent", () => {
  const goal = { id: "g1", title: "Lulus", description: "", target_date: null, status: "active", progress: 40, updated_at: stamp };
  assert.throws(() => planUpdate("goal", goal, { status: "completed" }, stamp, zone), /100/);
  assert.equal(planUpdate("goal", goal, { status: "completed", progress: 100 }, stamp, zone).status, "completed");
});

test("transactions, habits and notes keep the app's rules", () => {
  const money = { id: "m1", kind: "expense", amount: "25000.00", category: "Food", note: "", occurred_on: "2026-12-14", goal_id: null, updated_at: stamp };
  assert.equal(planUpdate("transaction", money, { amount: 30000 }, stamp, zone).amount, 30000);
  assert.throws(() => planUpdate("transaction", money, { amount: -1 }, stamp, zone), ProposalError);
  const habit = { id: "h1", title: "Lari", description: "", target_value: 30, unit: "minutes", goal_id: null, updated_at: stamp };
  assert.equal(planUpdate("habit", habit, { target_value: 45 }, stamp, zone).target_value, 45);
  const note = { id: "n1", title: "Ide", content: "isi", pinned: false, goal_id: null, color: "yellow", updated_at: stamp };
  const changed = planUpdate("note", note, { pinned: true }, stamp, zone);
  assert.equal(changed.pinned, true);
  assert.equal(changed.color, "yellow");
  assert.throws(() => planUpdate("note", note, { content: "x".repeat(20001) }, stamp, zone), ProposalError);
});

test("an unknown record type is refused", () => {
  assert.throws(() => planUpdate("study_notes", task, {}, stamp, zone), /tidak bisa/);
});

test("memory is checked like the app does", () => {
  assert.deepEqual(validateMemory({ memory_type: "profile", title: " Kuliah ", content: " Semester 5 " }), {
    memory_type: "profile", title: "Kuliah", content: "Semester 5",
  });
  assert.throws(() => validateMemory({ memory_type: "other", title: "a", content: "b" }), ProposalError);
  assert.throws(() => validateMemory({ memory_type: "profile", title: "", content: "b" }), ProposalError);
  assert.throws(() => validateMemory({ memory_type: "profile", title: "a", content: "x".repeat(2001) }), ProposalError);
});

test("a pending proposal expires after a week, or once its time has passed", () => {
  const pending = (proposal: Record<string, unknown>) => ({ type: "proposal", id: "p", status: "pending", proposal });
  const week = new Date(now.getTime() - 8 * 24 * 3600_000).toISOString();
  const fresh = new Date(now.getTime() - 3600_000).toISOString();
  const memory = pending({ type: "memory", data: { memory_type: "profile", title: "a", content: "b" } });
  assert.equal(isExpired(memory, fresh, now, zone), false);
  assert.equal(isExpired(memory, week, now, zone), true);
  // The delete of a past event is still fine: only a change to a past time expires.
  const del = pending({ type: "delete", entity: "schedule", targetId: "s", targetTitle: "x", expectedUpdatedAt: stamp, data: {} });
  assert.equal(isExpired(del, fresh, now, zone), false);
  const late = pending({
    type: "update", entity: "task", targetId: "t", targetTitle: "x", expectedUpdatedAt: stamp,
    before: { due_at: "2026-12-14T23:59" }, data: { completed: true },
  });
  assert.equal(isExpired(late, fresh, now, zone), false);
  const past = pending({
    type: "update", entity: "task", targetId: "t", targetTitle: "x", expectedUpdatedAt: stamp,
    before: { due_at: "2026-12-14T08:00" }, data: { due_at: "2026-12-14T09:00" },
  });
  assert.equal(isExpired(past, fresh, now, zone), true);
  const moved = pending({
    type: "update", entity: "schedule", targetId: "s", targetTitle: "x", expectedUpdatedAt: stamp,
    before: { starts_at: "2026-12-14T08:00" }, data: { starts_at: "2026-12-15T08:00", ends_at: "2026-12-15T09:00" },
  });
  assert.equal(isExpired(moved, fresh, now, zone), false);
  // Only pending proposals expire.
  assert.equal(isExpired({ ...past, status: "applied" }, week, now, zone), false);
});
