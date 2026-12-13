// What a button under a "Sekarang: …" message does. Pure rules, no database.
import { type BlockAction, readBlockData } from "../_shared/blockButtons.ts";
import { replanBlocks } from "../_shared/dayCore.js";
import { addDaysLocal, localDate, localDateTime, localToUtcIso } from "./logic.ts";

export type Callback = {
  id: string;
  chatId: string;
  callbackId: string;
  messageId: number;
  action: BlockAction | null;
  blockId: string;
};

// Private chats only, like messages.
export function readCallback(update: unknown): Callback | null {
  const { update_id: updateId, callback_query: query } = (update ?? {}) as {
    update_id?: number;
    callback_query?: {
      id?: string;
      data?: string;
      message?: { message_id?: number; chat?: { id?: number; type?: string } };
    };
  };
  const chat = query?.message?.chat;
  const messageId = query?.message?.message_id;
  if (typeof updateId !== "number" || typeof query?.id !== "string" || typeof messageId !== "number") return null;
  if (chat?.type !== "private" || typeof chat.id !== "number") return null;
  const parsed = readBlockData(query.data);
  return {
    id: `tg:${updateId}`,
    chatId: String(chat.id),
    callbackId: query.id,
    messageId,
    action: parsed?.action ?? null,
    blockId: parsed?.blockId ?? "",
  };
}

export type DayBlock = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  kind: string;
  done_at: string | null;
  task_id: string | null;
};

export type BlockChange = { id: string; starts_at?: string; ends_at?: string; done_at?: string };
export type BlockResult = { changes: BlockChange[]; reply: string; completeTaskId?: string };

export function blockAction(input: {
  action: BlockAction;
  blockId: string;
  blocks: DayBlock[];
  now: Date;
  timeZone: string;
  sleep: string;
}): BlockResult {
  const { action, blockId, now, timeZone } = input;
  const today = localDate(now, timeZone);
  const clock = (iso: string) => localDateTime(new Date(iso), timeZone).slice(11, 16).replace(":", ".");
  const blocks = input.blocks
    .filter((block) => localDate(new Date(block.starts_at), timeZone) === today)
    .sort((left, right) => Date.parse(left.starts_at) - Date.parse(right.starts_at));
  // "Done" still counts for a block from earlier; moving it does not.
  const block = (action === "done" ? input.blocks : blocks).find((item) => item.id === blockId);
  const unchanged = (reply: string): BlockResult => ({ changes: [], reply });

  if (!block) return unchanged("Blok itu udah lewat atau udah nggak ada.");
  if (block.done_at) return unchanged(`${block.title} udah ditandai beres.`);

  if (action === "done") {
    const next = blocks.find((item) => item.id !== block.id && !item.done_at && Date.parse(item.starts_at) > now.getTime());
    return {
      changes: [{ id: block.id, done_at: now.toISOString() }],
      reply: `Beres ✅ ${block.title}${next ? `\nBerikutnya ${clock(next.starts_at)}: ${next.title}` : ""}`,
      ...(block.task_id ? { completeTaskId: block.task_id } : {}),
    };
  }

  const others = blocks.filter((item) => item.id !== block.id && item.kind === "focus" && !item.done_at);
  if (action === "skip" && !others.length) {
    return unchanged("Nggak ada blok lain buat ditukar hari ini. Pakai +15 mnt kalau mau diundur.");
  }

  // A bedtime in the small hours belongs to the next day.
  const bedDay = input.sleep < "12:00" ? addDaysLocal(today, 1) : today;
  const { moves, dropped } = replanBlocks({
    blocks,
    time: now.getTime(),
    dayEnd: Date.parse(localToUtcIso(`${bedDay}T${input.sleep}`, timeZone)),
    delayMinutes: action === "later" ? 15 : 0,
    swapId: action === "skip" ? block.id : null,
  });
  if (dropped.includes(block.id)) return unchanged(`${block.title} udah nggak muat sebelum jam tidur.`);

  const moved = moves.find((move) => move.id === block.id);
  if (!moved) return unchanged("Nggak ada yang perlu digeser.");
  const range = `${clock(moved.starts_at)}–${clock(moved.ends_at)}`;
  const lines = [action === "later" ? `Diundur. ${block.title} jadi ${range}.` : `Dilewati dulu. ${block.title} dipindah ke ${range}.`];
  if (action === "skip") {
    const startsNow = moves.find((move) => move.id !== block.id && Date.parse(move.starts_at) <= now.getTime() + 5 * 60_000);
    const title = others.find((item) => item.id === startsNow?.id)?.title;
    if (title) lines.push(`Sekarang: ${title}`);
  }
  if (dropped.length) {
    lines.push(`Nggak muat hari ini: ${blocks.filter((item) => dropped.includes(item.id)).map((item) => item.title).join(", ")}.`);
  }
  return { changes: moves, reply: lines.join("\n") };
}
