// Run with: node --test supabase/functions/whatsapp-bot/
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import {
  actionToRows,
  addDaysLocal,
  baseMime,
  dayRangeUtc,
  describeAction,
  formatAgenda,
  insideReplyWindow,
  localToUtcIso,
  parseCommand,
  rupiah,
  shortWhen,
  splitMessage,
  verifySignature,
} from "./logic.ts";

test("parseCommand matches the quick commands and leaves the rest to the AI", () => {
  assert.deepEqual(parseCommand("link ab12cd34"), { type: "link", code: "AB12CD34" });
  assert.deepEqual(parseCommand("  Agenda! "), { type: "agenda" });
  assert.deepEqual(parseCommand("hari ini"), { type: "agenda" });
  assert.deepEqual(parseCommand("batal"), { type: "undo" });
  assert.deepEqual(parseCommand("Bantuan"), { type: "help" });
  assert.deepEqual(parseCommand("selesai 2, 3 2"), { type: "done", numbers: [2, 3] });
  assert.deepEqual(parseCommand("selesai"), { type: "done", numbers: [] });
  assert.deepEqual(parseCommand("makan siang 25rb"), { type: "capture", text: "makan siang 25rb" });
  // A sentence that merely starts with a command word is still a note.
  assert.equal(parseCommand("selesai kuliah jam 3 lanjut kerja").type, "capture");
  assert.equal(parseCommand("agenda rapat besok").type, "capture");
});

test("verifySignature accepts only Meta's HMAC of the exact body", async () => {
  const body = '{"entry":[]}';
  const good = `sha256=${createHmac("sha256", "secret").update(body).digest("hex")}`;
  assert.equal(await verifySignature(body, good, "secret"), true);
  assert.equal(await verifySignature(`${body} `, good, "secret"), false);
  assert.equal(await verifySignature(body, good, "other"), false);
  assert.equal(await verifySignature(body, null, "secret"), false);
  assert.equal(await verifySignature(body, "sha256=abc", "secret"), false);
  assert.equal(await verifySignature(body, good, ""), false);
});

test("localToUtcIso converts local wall time, including daylight saving", () => {
  assert.equal(localToUtcIso("2026-12-15T23:59", "Asia/Jakarta"), "2026-12-15T16:59:00.000Z");
  assert.equal(localToUtcIso("2026-12-15T00:30", "Asia/Jakarta"), "2026-12-14T17:30:00.000Z");
  assert.equal(localToUtcIso("2026-12-15T09:00", "America/New_York"), "2026-12-15T14:00:00.000Z");
  assert.equal(localToUtcIso("2026-07-15T09:00", "America/New_York"), "2026-07-15T13:00:00.000Z");
  assert.equal(localToUtcIso("2026-12-15T09:00", "UTC"), "2026-12-15T09:00:00.000Z");
});

test("dayRangeUtc spans one local day", () => {
  assert.deepEqual(dayRangeUtc("2026-12-15", "Asia/Jakarta"), {
    start: "2026-12-14T17:00:00.000Z",
    end: "2026-12-15T17:00:00.000Z",
  });
  assert.equal(addDaysLocal("2026-12-30T10:00", 3), "2027-01-02T10:00");
});

const context = { userId: "u1", timeZone: "Asia/Jakarta", now: new Date("2026-12-14T03:00:00Z"), newId: () => "series-1" };

test("a task keeps its deadline in the user's time zone", () => {
  const plan = actionToRows({ type: "task", data: { title: "Laporan", due_at: "2026-12-15T23:59", priority: "high" } }, context);
  assert.equal(plan?.table, "tasks");
  assert.equal(plan?.rows[0].due_at, "2026-12-15T16:59:00.000Z");
  assert.equal(plan?.rows[0].user_id, "u1");
  assert.equal(plan?.rows[0].priority, "high");
});

test("a weekly event becomes a series of rows a week apart", () => {
  const plan = actionToRows({
    type: "schedule",
    data: { title: "Kuliah", starts_at: "2026-12-14T08:00", ends_at: "2026-12-14T09:40", repeat_weeks: 3 },
  }, context);
  assert.equal(plan?.rows.length, 3);
  assert.equal(plan?.rows[1].starts_at, "2026-12-21T01:00:00.000Z");
  assert.ok(plan?.rows.every((row) => row.series_id === "series-1"));
  const single = actionToRows({ type: "schedule", data: { title: "Meeting", starts_at: "2026-12-14T15:00", ends_at: "2026-12-14T16:00" } }, context);
  assert.equal(single?.rows.length, 1);
  assert.equal("series_id" in single!.rows[0], false);
});

test("a transaction without a date is dated today in the user's zone", () => {
  // 03:00 UTC on the 14th is 10:00 in Jakarta, still the 14th.
  const plan = actionToRows({ type: "transaction", data: { kind: "expense", amount: 25000, category: "Food" } }, context);
  assert.equal(plan?.table, "finance_transactions");
  assert.equal(plan?.rows[0].occurred_on, "2026-12-14");
  const late = actionToRows({ type: "transaction", data: { kind: "expense", amount: 1, category: "x" } }, { ...context, now: new Date("2026-12-14T18:00:00Z") });
  assert.equal(late?.rows[0].occurred_on, "2026-12-15");
});

test("unknown proposals are refused", () => {
  assert.equal(actionToRows({ type: "memory", data: { title: "x" } }, context), null);
});

test("replies read naturally", () => {
  assert.equal(rupiah(25000), "Rp25.000");
  assert.match(shortWhen("2026-12-15T23:59"), /23\.59/);
  assert.match(describeAction({ type: "transaction", data: { kind: "expense", amount: 25000, category: "Food" } }), /Pengeluaran: Food Rp25\.000/);
  assert.match(describeAction({ type: "task", data: { title: "Laporan", due_at: "2026-12-15T23:59" } }), /Laporan \(tenggat .*23\.59\)/);
});

test("the agenda lists events, numbers tasks and flags overdue ones", () => {
  const out = formatAgenda({
    timeZone: "Asia/Jakarta",
    now: new Date("2026-12-14T03:00:00Z"),
    events: [{ title: "Kuliah", starts_at: "2026-12-14T01:00:00Z", ends_at: "2026-12-14T02:40:00Z" }],
    tasks: [
      { title: "Laporan", due_at: "2026-12-13T16:59:00Z" },
      { title: "Baca", due_at: "2026-12-14T10:00:00Z" },
      { title: "Someday", due_at: null },
    ],
  });
  assert.match(out, /• 08\.00–09\.40 Kuliah/);
  assert.match(out, /1\. Laporan ⚠️/);
  assert.match(out, /2\. Baca \(tenggat 17\.00\)/);
  assert.match(out, /3\. Someday$/);
});

test("long replies are split on line breaks", () => {
  const body = Array.from({ length: 400 }, (_, index) => `baris ${index}`).join("\n");
  const chunks = splitMessage(body, 500);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.length <= 500));
  assert.equal(chunks.join("\n").replace(/\s+/g, " "), body.replace(/\s+/g, " "));
});

test("the 24 hour reply window", () => {
  const now = new Date("2026-12-14T12:00:00Z");
  assert.equal(insideReplyWindow("2026-12-14T00:00:00Z", now), true);
  assert.equal(insideReplyWindow("2026-12-13T12:00:00Z", now), false);
  assert.equal(insideReplyWindow(null, now), false);
});

test("baseMime drops codec parameters", () => {
  assert.equal(baseMime("audio/ogg; codecs=opus"), "audio/ogg");
});
