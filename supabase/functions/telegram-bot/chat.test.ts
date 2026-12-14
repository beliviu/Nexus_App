// Run with: node --experimental-strip-types --test supabase/functions/telegram-bot/chat.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chatInstruction,
  chatTools,
  cleanModules,
  composeReply,
  defaultModules,
  describeProposal,
  historyLimit,
  historySince,
  proposalBlocks,
  proposalKeyboard,
  readProposalCallback,
  splitActions,
  stripMarkdown,
  toHistory,
} from "./chat.ts";

const messageId = "11111111-2222-4333-8444-555555555555";
const now = new Date("2026-12-14T10:00:00Z");
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

test("the shared modules come from the account, cleaned", () => {
  assert.deepEqual(cleanModules(["finance", "planner", "finance", "knowledge"]), ["finance", "planner", "knowledge"]);
  assert.deepEqual(cleanModules(["planner", "bogus", 7, null]), ["planner"]);
  // Sharing nothing is a choice, so it is kept.
  assert.deepEqual(cleanModules([]), []);
  // Missing or unusable falls back to what the app shares by default.
  assert.deepEqual(defaultModules, ["planner", "growth"]);
  for (const bad of [undefined, null, "planner", { 0: "planner" }, ["bogus"], [1, 2]]) {
    assert.deepEqual(cleanModules(bad), ["planner", "growth"]);
  }
});

test("the chat offers create, memory and controlled tools, but never display cards", () => {
  const names = chatTools().map((tool) => tool.name);
  for (const name of [
    "propose_task", "propose_schedule", "propose_habit", "propose_goal", "propose_transaction", "propose_note",
    "propose_memory", "propose_update", "propose_delete",
  ]) assert.ok(names.includes(name), name);
  assert.ok(!names.some((name) => name.startsWith("show_") || name === "raise_alert"));
});

test("history is the last ten messages from the last twelve hours, oldest first", () => {
  assert.equal(historyLimit, 10);
  assert.equal(historySince(now), new Date("2026-12-13T22:00:00.000Z").toISOString());
  const rows = Array.from({ length: 14 }, (_, index) => ({
    role: index % 2 ? "assistant" : "user",
    content: `m${index}`,
    blocks: [],
    created_at: ago(14 * 10 - index * 10),
  }));
  const history = toHistory([{ role: "user", content: "old", blocks: [], created_at: ago(13 * 60) }, ...rows].reverse(), now);
  // 14 recent rows, capped to the last 10 (m4..m13); m4 is a user turn so nothing is dropped.
  assert.deepEqual(history.map((item) => item.parts[0].text), ["m4", "m5", "m6", "m7", "m8", "m9", "m10", "m11", "m12", "m13"]);
  assert.equal(history[0].role, "user");
  assert.equal(history[1].role, "model");
});

test("history never starts with the model, and tells it what it proposed", () => {
  const history = toHistory([
    { role: "assistant", content: "Halo", blocks: [], created_at: ago(30) },
    { role: "user", content: "hapus meeting", blocks: [], created_at: ago(20) },
    {
      role: "assistant",
      content: "Ini usulannya",
      blocks: [{ type: "proposal", id: "p", status: "pending", proposal: { type: "delete", entity: "schedule", targetTitle: "Meeting" } }],
      created_at: ago(10),
    },
  ], now);
  assert.equal(history.length, 2);
  assert.equal(history[0].role, "user");
  assert.match(history[1].parts[0].text, /Ini usulannya\n\[Proposed delete: Meeting \(pending\)\]/);
});

test("markdown the model still writes is turned into plain text", () => {
  assert.equal(stripMarkdown("**Agenda** hari ini"), "Agenda hari ini");
  assert.equal(stripMarkdown("## Ringkasan\nIsi"), "Ringkasan\nIsi");
  assert.equal(stripMarkdown("* satu\n- dua\n  * tiga"), "• satu\n• dua\n  • tiga");
  assert.equal(stripMarkdown("ini *penting* sekali"), "ini penting sekali");
  assert.equal(stripMarkdown("pakai `kode` dan __tebal__"), "pakai kode dan tebal");
  assert.equal(stripMarkdown("[NEXUS](https://nexus.test)"), "NEXUS (https://nexus.test)");
  assert.equal(stripMarkdown("```\nbaris\n```"), "baris");
  assert.equal(stripMarkdown("| Hari | Acara |\n|---|---|\n| Senin | Kuliah |"), "Hari · Acara\nSenin · Kuliah");
  // Things that only look like markdown stay as they are.
  assert.equal(stripMarkdown("2 * 3 = 6 dan nama_file_ini"), "2 * 3 = 6 dan nama_file_ini");
  assert.equal(stripMarkdown("• sudah bullet\n1. satu"), "• sudah bullet\n1. satu");
});

test("the instruction is NEXUS Core for Telegram, with the date and the context", () => {
  const text = chatInstruction("The user's local date and time is 2026-12-14 17:00 (Monday).", "{\"localDate\":\"2026-12-14\"}");
  assert.match(text, /NEXUS Core/);
  assert.match(text, /PLAIN TEXT/);
  assert.match(text, /gua\/lu/);
  assert.match(text, /local date and time is 2026-12-14 17:00/);
  assert.match(text, /\{"localDate":"2026-12-14"\}$/);
  // The capture rules survive.
  assert.match(text, /23:59/);
  assert.match(text, /60 minutes/);
  assert.match(text, /repeat_weeks 14/);
  assert.match(text, /'25rb'/);
  assert.match(text, /actionTargets/);
  assert.match(text, /Assistant page/);
});

test("create proposals are kept apart from changes that need a button", () => {
  const create = { type: "task", data: { title: "Laporan" } };
  const update = { type: "update", entity: "task", targetId: "t", targetTitle: "Laporan", expectedUpdatedAt: "x", before: {}, data: { title: "Baru" } };
  const del = { type: "delete", entity: "task", targetId: "t", targetTitle: "Laporan", expectedUpdatedAt: "x", data: {} };
  const memory = { type: "memory", data: { memory_type: "profile", title: "Kuliah", content: "Semester 5" } };
  const split = splitActions([create, update, del, memory] as never);
  assert.deepEqual(split.creates, [create]);
  assert.deepEqual(split.proposals, [update, del, memory]);
  const ids = ["a", "b", "c"];
  const blocks = proposalBlocks(split.proposals, () => ids.shift() as string);
  assert.deepEqual(blocks.map((block) => [block.type, block.id, block.status]), [
    ["proposal", "a", "pending"], ["proposal", "b", "pending"], ["proposal", "c", "pending"],
  ]);
  assert.equal(blocks[2].proposal, memory);
});

test("a change is described in Indonesian, before and after", () => {
  const update = {
    type: "update", entity: "task", targetId: "t", targetTitle: "Laporan", expectedUpdatedAt: "x",
    before: { due_at: "2026-12-15T23:59", priority: "medium", completed: false },
    data: { due_at: "2026-12-16T09:00", priority: "high", completed: true },
  };
  const text = describeProposal(update as never);
  assert.match(text, /^✏️ Ubah tugas: Laporan\n/);
  assert.match(text, /• Tenggat: Sel, 15 Des 23\.59 → Rab, 16 Des 09\.00/);
  assert.match(text, /• Prioritas: sedang → tinggi/);
  assert.match(text, /• Selesai: belum → sudah/);

  const money = {
    type: "update", entity: "transaction", targetId: "t", targetTitle: "Food", expectedUpdatedAt: "x",
    before: { amount: 25000 }, data: { amount: 30000 },
  };
  assert.match(describeProposal(money as never), /• Jumlah: Rp25\.000 → Rp30\.000/);

  const removed = describeProposal({ type: "delete", entity: "schedule", targetId: "s", targetTitle: "Meeting", expectedUpdatedAt: "x", data: {} } as never);
  assert.match(removed, /^🗑️ Hapus: Meeting \(jadwal\)/);
  const series = describeProposal({ type: "delete", entity: "schedule", isRecurring: true, targetId: "s", targetTitle: "Kuliah", expectedUpdatedAt: "x", data: {} } as never);
  assert.match(series, /hanya jadwal ini/);

  const memory = describeProposal({ type: "memory", data: { memory_type: "profile", title: "Kuliah", content: "Semester 5 jurusan TI" } } as never);
  assert.match(memory, /^🧠 Simpan ke memori \(profil\): Kuliah\nSemester 5 jurusan TI/);
  for (const text of [describeProposal(update as never), removed, memory]) assert.doesNotMatch(text, /[*_]{2}|<|>/);
});

test("the buttons carry the message and the block, within Telegram's 64 bytes", () => {
  const buttons = proposalKeyboard(messageId, 3).inline_keyboard[0];
  assert.deepEqual(buttons.map((button) => button.text), ["✅ Terapkan", "Batal"]);
  assert.deepEqual(buttons.map((button) => button.callback_data), [`prp:${messageId}:3:a`, `prp:${messageId}:3:x`]);
  assert.ok(buttons.every((button) => Buffer.byteLength(button.callback_data) <= 64));
});

test("only a proposal button in a private chat is read", () => {
  const update = (type: string, data: string) => ({
    update_id: 9,
    callback_query: { id: "cb", data, message: { message_id: 5, chat: { id: 42, type } } },
  });
  assert.deepEqual(readProposalCallback(update("private", `prp:${messageId}:2:a`)), {
    id: "tg:9", chatId: "42", callbackId: "cb", messageId: 5, assistantMessageId: messageId, index: 2, decision: "a",
  });
  assert.equal(readProposalCallback(update("private", `prp:${messageId}:0:x`))?.decision, "x");
  assert.equal(readProposalCallback(update("group", `prp:${messageId}:0:a`)), null);
  assert.equal(readProposalCallback(update("private", `prp:${messageId}:0:z`)), null);
  assert.equal(readProposalCallback(update("private", `prp:nope:0:a`)), null);
  assert.equal(readProposalCallback(update("private", `blk:done:${messageId}`)), null);
  assert.equal(readProposalCallback({ update_id: 1, message: {} }), null);
});

test("the reply combines the answer with what was saved", () => {
  const saved = ["✅ Tugas: Laporan (tenggat Sel, 15 Des 23.59)"];
  assert.equal(
    composeReply({ replyText: "Siap bro.", saved, attempted: 1, skipped: 0, proposals: 0, unsafeChange: false }),
    "Siap bro.\n\nTercatat 1 item:\n✅ Tugas: Laporan (tenggat Sel, 15 Des 23.59)\n\nSalah? Balas /batal.",
  );
  assert.equal(
    composeReply({ replyText: "", saved, attempted: 2, skipped: 1, proposals: 0, unsafeChange: false }),
    "Tercatat 1 item:\n✅ Tugas: Laporan (tenggat Sel, 15 Des 23.59)\n⚠️ 1 item dilewati karena ada detail yang kurang atau tidak valid.\n\nSalah? Balas /batal.",
  );
  assert.equal(
    composeReply({ replyText: "", saved: [], attempted: 1, skipped: 1, proposals: 0, unsafeChange: false }),
    "Tidak ada yang tersimpan.\n⚠️ 1 item dilewati karena ada detail yang kurang atau tidak valid.",
  );
  assert.equal(composeReply({ replyText: "Ada 2 agenda.", saved: [], attempted: 0, skipped: 0, proposals: 0, unsafeChange: false }), "Ada 2 agenda.");
  assert.match(composeReply({ replyText: "", saved: [], attempted: 0, skipped: 0, proposals: 1, unsafeChange: false }), /Terapkan/);
  assert.match(composeReply({ replyText: "", saved: [], attempted: 0, skipped: 0, proposals: 0, unsafeChange: true }), /belum bisa menyiapkan perubahan/);
  assert.equal(composeReply({ replyText: "", saved: [], attempted: 0, skipped: 0, proposals: 0, unsafeChange: false }), "");
});
