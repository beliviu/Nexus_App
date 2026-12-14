// Pure rules for the Telegram assistant: no database, network or Deno APIs,
// so every piece here can be tested with plain Node (see logic.test.ts).

export type ActionValue = string | number | boolean | null;
export type CaptureAction = { type: string; data: Record<string, ActionValue> };

export type Command =
  | { type: "link"; code: string }
  | { type: "agenda" }
  | { type: "done"; numbers: number[] }
  | { type: "undo" }
  | { type: "help" }
  | { type: "capture"; text: string };

const maxDoneNumbers = 10;

// Free-form messages go to the AI (a question is answered, a note is recorded);
// these few words are matched exactly so they cost no AI request.
export function parseCommand(input: string): Command {
  const text = input.trim();
  const typed = text.toLowerCase().replace(/[.!?\s]+$/g, "").replace(/\s+/g, " ");
  // Telegram sends commands as "/agenda" or "/agenda@botname". The link button
  // in Settings arrives as "/start CODE".
  const plain = typed.replace(/^\/([a-z]+)(@\w+)?/, "$1");

  const link = (typed.startsWith("/") ? /^(?:link|start)\s+([a-z0-9]{6,12})$/ : /^link\s+([a-z0-9]{6,12})$/)
    .exec(plain);
  if (link) return { type: "link", code: link[1].toUpperCase() };

  if (/^(agenda|hari ini|today|jadwal|tugas|tasks?|todo|to-do)$/.test(plain)) return { type: "agenda" };
  if (/^(batal|undo|cancel|batalkan)$/.test(plain)) return { type: "undo" };
  if (/^(bantuan|help|menu|\?|halo|hai|hi|hello|start)$/.test(plain)) return { type: "help" };

  const done = /^(selesai|done|beres|sudah|centang)\s*([\d\s,]*)$/.exec(plain);
  if (done) {
    const numbers = [...new Set((done[2].match(/\d+/g) ?? []).map(Number))]
      .filter((value) => value >= 1 && value <= 99)
      .slice(0, maxDoneNumbers);
    return { type: "done", numbers };
  }

  return { type: "capture", text };
}

// ---- Webhook ------------------------------------------------------------

export type Incoming = {
  id: string;
  chatId: string;
  text?: string;
  audio?: { fileId: string; mimeType?: string; size?: number };
};

// Only new messages in private chats: in a group, anyone could read or write
// the linked member's account.
export function readMessage(update: unknown): Incoming | null {
  const { update_id: updateId, message } = (update ?? {}) as {
    update_id?: number;
    message?: {
      chat?: { id?: number; type?: string };
      text?: string;
      voice?: { file_id?: string; mime_type?: string; file_size?: number };
      audio?: { file_id?: string; mime_type?: string; file_size?: number };
    };
  };
  const chat = message?.chat;
  if (typeof updateId !== "number" || chat?.type !== "private" || typeof chat.id !== "number") return null;
  const sound = message?.voice ?? message?.audio;
  return {
    id: `tg:${updateId}`,
    chatId: String(chat.id),
    text: message?.text,
    audio: sound?.file_id ? { fileId: sound.file_id, mimeType: sound.mime_type, size: sound.file_size } : undefined,
  };
}

// Telegram repeats this value in a header on every call, which proves the call
// came from the webhook we registered. Deriving it from the bot token means
// there is only one secret to set.
export async function webhookSecret(botToken: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`nexus-webhook:${botToken}`));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function sameSecret(given: string | null, expected: string) {
  if (!given || !expected || given.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) {
    difference |= expected.charCodeAt(index) ^ given.charCodeAt(index);
  }
  return difference === 0;
}

// ---- Time zones ---------------------------------------------------------

export function safeTimeZone(value: unknown, fallback = "Asia/Jakarta") {
  if (typeof value !== "string" || !value || value.length > 64) return fallback;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return value;
  } catch {
    return fallback;
  }
}

function zoneParts(date: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date).map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
    asUtc: Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    ),
  };
}

export function localDate(date: Date, timeZone: string) {
  return zoneParts(date, timeZone).date;
}

export function localDateTime(date: Date, timeZone: string) {
  const parts = zoneParts(date, timeZone);
  return `${parts.date}T${parts.time}`;
}

// "2026-12-15T23:59" in a zone to the matching UTC instant.
export function localToUtcIso(local: string, timeZone: string) {
  const [datePart, timePart = "00:00"] = local.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute] = timePart.split(":").map(Number);
  const wanted = Date.UTC(year, month - 1, day, hour, minute, 0);
  // The offset depends on the instant, so settle it in two passes (this also
  // lands correctly around daylight saving changes).
  let guess = wanted;
  for (let pass = 0; pass < 2; pass += 1) {
    const shown = zoneParts(new Date(guess), timeZone).asUtc;
    guess += wanted - shown;
  }
  return new Date(guess).toISOString();
}

export function addDaysLocal(local: string, days: number) {
  const [datePart, timePart] = local.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const moved = new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
  return timePart ? `${moved}T${timePart}` : moved;
}

// The UTC start and end of one local calendar day.
export function dayRangeUtc(dateKey: string, timeZone: string) {
  return {
    start: localToUtcIso(`${dateKey}T00:00`, timeZone),
    end: localToUtcIso(`${addDaysLocal(dateKey, 1)}T00:00`, timeZone),
  };
}

// ---- Turning proposals into rows ----------------------------------------

export type RowPlan = { table: string; rows: Array<Record<string, unknown>> };

const maxRepeatWeeks = 16;

function text(value: ActionValue | undefined, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

export function actionToRows(
  action: CaptureAction,
  context: { userId: string; timeZone: string; now: Date; newId: () => string },
): RowPlan | null {
  const { data } = action;
  const base = { user_id: context.userId };
  switch (action.type) {
    case "task":
      return {
        table: "tasks",
        rows: [{
          ...base,
          title: text(data.title),
          description: text(data.description),
          due_at: typeof data.due_at === "string" ? localToUtcIso(data.due_at, context.timeZone) : null,
          priority: ["low", "medium", "high"].includes(text(data.priority)) ? data.priority : "medium",
        }],
      };
    case "schedule": {
      if (typeof data.starts_at !== "string" || typeof data.ends_at !== "string") return null;
      const requested = Math.floor(Number(data.repeat_weeks));
      const weeks = Number.isFinite(requested) ? Math.min(maxRepeatWeeks, Math.max(1, requested)) : 1;
      const seriesId = weeks > 1 ? context.newId() : null;
      const rows = Array.from({ length: weeks }, (_, index) => ({
        ...base,
        title: text(data.title),
        description: text(data.description),
        starts_at: localToUtcIso(addDaysLocal(data.starts_at as string, index * 7), context.timeZone),
        ends_at: localToUtcIso(addDaysLocal(data.ends_at as string, index * 7), context.timeZone),
        ...(seriesId ? { series_id: seriesId } : {}),
      }));
      return { table: "schedules", rows };
    }
    case "habit":
      return {
        table: "habits",
        rows: [{
          ...base,
          title: text(data.title),
          description: text(data.description),
          target_value: Number(data.target_value) || 1,
          unit: text(data.unit, "times") || "times",
        }],
      };
    case "goal":
      return {
        table: "goals",
        rows: [{
          ...base,
          title: text(data.title),
          description: text(data.description),
          target_date: typeof data.target_date === "string" ? data.target_date : null,
        }],
      };
    case "transaction":
      return {
        table: "finance_transactions",
        rows: [{
          ...base,
          kind: data.kind === "income" ? "income" : "expense",
          amount: Number(data.amount),
          category: text(data.category, "Other") || "Other",
          note: text(data.note),
          occurred_on: typeof data.occurred_on === "string"
            ? data.occurred_on
            : localDate(context.now, context.timeZone),
        }],
      };
    case "note":
      return {
        table: "notes",
        rows: [{ ...base, title: text(data.title), content: text(data.content) }],
      };
    default:
      return null;
  }
}

// ---- Replies (Indonesian, short) ------------------------------------------

export function rupiah(amount: number) {
  return `Rp${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(amount)}`;
}

// A local "YYYY-MM-DDTHH:mm" shown as "Sel, 15 Des 23.59".
export function shortWhen(local: string) {
  const date = new Date(local.length === 10 ? `${local}T00:00:00Z` : `${local}:00Z`);
  if (Number.isNaN(date.getTime())) return local;
  const day = new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);
  return local.length === 10 ? day : `${day} ${local.slice(11, 16).replace(":", ".")}`;
}

export function describeAction(action: CaptureAction) {
  const { data } = action;
  const title = text(data.title) || "Tanpa judul";
  switch (action.type) {
    case "task":
      return `✅ Tugas: ${title}${typeof data.due_at === "string" ? ` (tenggat ${shortWhen(data.due_at)})` : ""}`;
    case "schedule": {
      const weekly = Number(data.repeat_weeks) > 1 ? `, tiap minggu × ${data.repeat_weeks}` : "";
      return `📅 Jadwal: ${title} (${shortWhen(text(data.starts_at))}${weekly})`;
    }
    case "habit":
      return `🔁 Kebiasaan: ${title} (${data.target_value} ${data.unit}/hari)`;
    case "goal":
      return `🎯 Target: ${title}`;
    case "transaction":
      return `${data.kind === "income" ? "💰 Pemasukan" : "💸 Pengeluaran"}: ${text(data.category)} ${
        rupiah(Number(data.amount))
      }${text(data.note) ? ` (${text(data.note)})` : ""}`;
    case "note":
      return `📝 Catatan: ${title}`;
    default:
      return `• ${title}`;
  }
}

export type AgendaTask = { title: string; due_at: string | null };
export type AgendaEvent = { title: string; starts_at: string; ends_at: string };

function clock(iso: string, timeZone: string) {
  return localDateTime(new Date(iso), timeZone).slice(11, 16).replace(":", ".");
}

export function formatAgenda(
  input: { events: AgendaEvent[]; tasks: AgendaTask[]; timeZone: string; now: Date },
) {
  const { events, tasks, timeZone, now } = input;
  const today = localDate(now, timeZone);
  const lines = [`Agenda hari ini (${shortWhen(today)})`];

  lines.push("", "📅 Jadwal");
  if (!events.length) lines.push("Kosong.");
  events.forEach((event) => {
    lines.push(`• ${clock(event.starts_at, timeZone)}–${clock(event.ends_at, timeZone)} ${event.title}`);
  });

  lines.push("", "✅ Tugas (balas \"selesai 1\" untuk mencentang)");
  if (!tasks.length) lines.push("Tidak ada tugas terbuka. 🎉");
  tasks.forEach((task, index) => {
    let note = "";
    if (task.due_at) {
      const dueDay = localDate(new Date(task.due_at), timeZone);
      if (new Date(task.due_at) < now) note = dueDay === today ? " ⚠️ lewat jam" : " ⚠️ lewat tenggat";
      else note = ` (tenggat ${clock(task.due_at, timeZone)})`;
    }
    lines.push(`${index + 1}. ${task.title}${note}`);
  });
  return lines.join("\n");
}

export const helpText = [
  "NEXUS di Telegram 👋",
  "",
  "Tanya apa aja soal datamu:",
  "• agenda gua hari ini apa?",
  "• pengeluaran minggu ini berapa?",
  "",
  "Atau tulis / kirim voice note, aku catat:",
  "• makan siang 25rb",
  "• besok jam 3 meeting dengan Dina",
  "• tugas laporan deadline Jumat",
  "",
  "Kalau mau ubah atau hapus data, aku tanya dulu: tinggal tekan tombol Terapkan.",
  "",
  "Perintah cepat:",
  "• /agenda — jadwal dan tugas hari ini",
  "• selesai 2 — centang tugas nomor 2",
  "• /batal — batalkan catatan terakhir",
].join("\n");

// Telegram rejects text over 4096 characters.
export function splitMessage(body: string, limit = 3800) {
  if (body.length <= limit) return [body];
  const chunks: string[] = [];
  let rest = body;
  while (rest.length > limit) {
    const cut = rest.lastIndexOf("\n", limit);
    const at = cut > limit / 2 ? cut : limit;
    chunks.push(rest.slice(0, at).trimEnd());
    rest = rest.slice(at).trimStart();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

export function baseMime(mime: string) {
  return mime.split(";")[0].trim().toLowerCase() || "audio/ogg";
}
