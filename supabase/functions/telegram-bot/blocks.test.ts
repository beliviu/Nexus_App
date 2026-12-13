// Run with: node --experimental-strip-types --test supabase/functions/telegram-bot/blocks.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { blockAction, type DayBlock, readCallback } from "./blocks.ts";
import { blockKeyboard } from "../_shared/blockButtons.ts";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
// 14 December 2026, Jakarta time (UTC+7).
const at = (hour: number, minute = 0, day = 14) => new Date(Date.UTC(2026, 11, day, hour - 7, minute)).toISOString();
const block = (n: number, title: string, start: string, end: string, extra: Partial<DayBlock> = {}): DayBlock =>
  ({ id: id(n), title, starts_at: start, ends_at: end, kind: "focus", done_at: null, task_id: null, ...extra });
const context = { now: new Date(at(13)), timeZone: "Asia/Jakarta", sleep: "22:00" };
const math = block(1, "Math", at(13), at(14), { task_id: id(9) });
const game = block(2, "Game", at(14, 15), at(15, 15));

test("the buttons name the block and fit Telegram's 64 bytes", () => {
  const buttons = blockKeyboard(id(1)).inline_keyboard[0];
  assert.deepEqual(buttons.map((button) => button.text), ["✅ Selesai", "+15 mnt", "Lewati"]);
  assert.ok(buttons.every((button) => button.callback_data.length <= 64));
});

test("only a button press in a private chat is read", () => {
  const update = (type: string, data: string) => ({
    update_id: 7,
    callback_query: { id: "cb", data, message: { message_id: 5, chat: { id: 42, type } } },
  });
  assert.deepEqual(readCallback(update("private", `blk:done:${id(1)}`)), {
    id: "tg:7", chatId: "42", callbackId: "cb", messageId: 5, action: "done", blockId: id(1),
  });
  assert.equal(readCallback(update("group", `blk:done:${id(1)}`)), null);
  assert.equal(readCallback(update("private", "blk:drop:everything"))?.action, null);
  assert.equal(readCallback({ update_id: 1, message: {} }), null);
});

test("done marks the block and its task, and says what is next", () => {
  const result = blockAction({ ...context, action: "done", blockId: id(1), blocks: [math, game] });
  assert.deepEqual(result.changes, [{ id: id(1), done_at: context.now.toISOString() }]);
  assert.equal(result.completeTaskId, id(9));
  assert.equal(result.reply, "Beres ✅ Math\nBerikutnya 14.15: Game");
});

test("fifteen minutes later moves the day without touching anything else", () => {
  const result = blockAction({ ...context, action: "later", blockId: id(1), blocks: [math, game] });
  assert.deepEqual(result.changes, [
    { id: id(1), starts_at: at(13, 15), ends_at: at(14, 15) },
    { id: id(2), starts_at: at(14, 25), ends_at: at(15, 25) },
  ]);
  assert.equal(result.reply, "Diundur. Math jadi 13.15–14.15.");
});

test("skipping does the next block first", () => {
  const result = blockAction({ ...context, action: "skip", blockId: id(1), blocks: [math, game] });
  assert.equal(result.reply, "Dilewati dulu. Math dipindah ke 14.10–15.10.\nSekarang: Game");
});

test("nothing changes for a lone block, a finished one, or an old message", () => {
  const lone = blockAction({ ...context, action: "skip", blockId: id(1), blocks: [math] });
  assert.deepEqual(lone.changes, []);
  assert.match(lone.reply, /Nggak ada blok lain/);
  const finished = blockAction({ ...context, action: "later", blockId: id(1), blocks: [{ ...math, done_at: at(13) }] });
  assert.deepEqual(finished.changes, []);
  const yesterday = block(3, "Old", at(13, 0, 13), at(14, 0, 13));
  assert.deepEqual(blockAction({ ...context, action: "later", blockId: id(3), blocks: [yesterday] }).changes, []);
  assert.deepEqual(blockAction({ ...context, action: "done", blockId: id(8), blocks: [math] }).changes, []);
});
