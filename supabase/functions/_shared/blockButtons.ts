// The buttons under a "Sekarang: …" message. send-reminders puts them there and
// telegram-bot reads them back. Telegram allows 64 bytes of data per button.
export type BlockAction = "done" | "later" | "skip";

const labels: Array<[BlockAction, string]> = [["done", "✅ Selesai"], ["later", "+15 mnt"], ["skip", "Lewati"]];
const pattern = /^blk:(done|later|skip):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

export function blockKeyboard(blockId: string) {
  return { inline_keyboard: [labels.map(([action, text]) => ({ text, callback_data: `blk:${action}:${blockId}` }))] };
}

export function readBlockData(data: unknown): { action: BlockAction; blockId: string } | null {
  const match = typeof data === "string" ? pattern.exec(data) : null;
  return match ? { action: match[1] as BlockAction, blockId: match[2] } : null;
}
