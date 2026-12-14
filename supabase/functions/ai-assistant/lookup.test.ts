import { test } from "node:test";
import assert from "node:assert/strict";
import { lookupDeclaration, runLookup } from "./lookup.ts";

// Records every filter asked for and answers with the rows given per table.
function fakeClient(tables: Record<string, unknown[]>) {
  const asked: Array<{ table: string; calls: unknown[][] }> = [];
  return {
    asked,
    from(table: string) {
      const calls: unknown[][] = [];
      asked.push({ table, calls });
      const builder: Record<string, unknown> = {
        then: (resolve: (value: unknown) => void) => resolve({ data: tables[table] ?? [], error: null }),
      };
      for (const name of ["select", "eq", "gte", "lte", "lt", "ilike", "or", "order", "limit", "in"]) {
        builder[name] = (...args: unknown[]) => (calls.push([name, ...args]), builder);
      }
      return builder;
    },
  };
}
const has = (calls: unknown[][], ...wanted: unknown[]) => calls.some((call) => JSON.stringify(call) === JSON.stringify(wanted));
const zone = "Asia/Jakarta";

test("only the shared modules can be searched", () => {
  const types = (modules: string[]) => lookupDeclaration(modules as never)?.parameters.properties.type.enum;
  assert.deepEqual(types(["planner", "growth"]), ["schedule", "task", "habit", "goal"]);
  assert.deepEqual(types(["finance", "knowledge"]), ["transaction", "note"]);
  assert.equal(lookupDeclaration([]), null);
  assert.equal(lookupDeclaration(["memory"]), null);
});

test("a module that is not shared is refused even if asked for", async () => {
  const client = fakeClient({});
  const { result } = await runLookup(client as never, "u1", { type: "transaction" }, ["planner"], zone);
  assert.match(String(result.error), /not shared/i);
  assert.equal(client.asked.length, 0);
});

test("past schedule is read by local day, for this user only", async () => {
  const client = fakeClient({
    schedules: [{ id: "s1", title: "English Class", starts_at: "2026-12-13T00:00:00Z", ends_at: "2026-12-13T02:30:00Z", kind: "fixed", done_at: null, updated_at: "v1" }],
  });
  const { result, targets } = await runLookup(client as never, "u1", { type: "schedule", from: "2026-12-13", to: "2026-12-13" }, ["planner"], zone);
  const { calls } = client.asked[0];
  assert.ok(has(calls, "eq", "user_id", "u1"));
  assert.ok(has(calls, "gte", "starts_at", "2026-12-12T17:00:00.000Z"));
  assert.ok(has(calls, "lt", "starts_at", "2026-12-13T17:00:00.000Z"));
  assert.deepEqual(result.rows, [{ id: "s1", title: "English Class", starts_at: "2026-12-13T07:00", ends_at: "2026-12-13T09:30", kind: "fixed" }]);
  assert.equal(targets[0].entity, "schedule");
  assert.equal(targets[0].updatedAt, "v1");
  assert.equal(targets[0].data.starts_at, "2026-12-13T07:00");
});

test("money comes back already added up", async () => {
  const client = fakeClient({
    finance_transactions: [
      { id: "a", kind: "expense", amount: "10000", category: "Food", note: "sosis", occurred_on: "2026-10-02", updated_at: "v" },
      { id: "b", kind: "expense", amount: 25000, category: "Food", note: "makan", occurred_on: "2026-10-03", updated_at: "v" },
      { id: "c", kind: "expense", amount: 5000, category: "Transport", note: "", occurred_on: "2026-10-04", updated_at: "v" },
      { id: "d", kind: "income", amount: 100000, category: "Gaji", note: "", occurred_on: "2026-10-01", updated_at: "v" },
    ],
  });
  const { result } = await runLookup(client as never, "u1", { type: "transaction", from: "2026-10-01", to: "2026-10-31" }, ["finance"], zone);
  assert.deepEqual(result.totals, { income: 100000, expense: 40000, expenseByCategory: { Food: 35000, Transport: 5000 } });
  assert.equal(result.count, 4);
  assert.ok(has(client.asked[0].calls, "lte", "occurred_on", "2026-10-31"));
});

test("search text cannot break out of the filter, and bad dates are ignored", async () => {
  const client = fakeClient({ finance_transactions: [] });
  await runLookup(client as never, "u1", { type: "transaction", text: "kopi),user_id.neq.(x", from: "kemarin" }, ["finance"], zone);
  const { calls } = client.asked[0];
  assert.ok(has(calls, "or", "category.ilike.%kopiuser idneqx%,note.ilike.%kopiuser idneqx%"));
  assert.equal(calls.some((call) => call[0] === "gte"), false);
});

test("finished tasks are searched by the day they were finished", async () => {
  const client = fakeClient({ tasks: [] });
  await runLookup(client as never, "u1", { type: "task", status: "done", from: "2026-12-13" }, ["planner"], zone);
  const { calls } = client.asked[0];
  assert.ok(has(calls, "eq", "completed", true));
  assert.ok(has(calls, "gte", "completed_at", "2026-12-12T17:00:00.000Z"));
});

test("habits come with the days they were done", async () => {
  const client = fakeClient({
    habits: [{ id: "h1", title: "Baca", updated_at: "v", target_value: 1, unit: "x" }],
    habit_logs: [{ habit_id: "h1", log_date: "2026-12-12" }, { habit_id: "h1", log_date: "2026-12-13" }],
  });
  const { result } = await runLookup(client as never, "u1", { type: "habit", from: "2026-12-07", to: "2026-12-13" }, ["growth"], zone);
  assert.deepEqual(result.rows, [{ id: "h1", title: "Baca", doneDays: 2, doneDates: ["2026-12-12", "2026-12-13"] }]);
});
