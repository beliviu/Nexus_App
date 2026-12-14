// What happens when a Telegram button approves a proposal. These are the app's
// own rules (src/services/productivity/repository.js, src/lib/productivityValidation.js,
// src/features/assistant/proposals.js), ported so the bot applies a change the
// same way the Assistant page does. Pure: the caller does the database work.
import { localToUtcIso } from "./logic.ts";

// A message that is safe to show the user as it is.
export class ProposalError extends Error {}

export const entityTables: Record<string, string> = {
  task: "tasks",
  schedule: "schedules",
  habit: "habits",
  goal: "goals",
  transaction: "finance_transactions",
  note: "notes",
};

type Row = Record<string, unknown>;

// ---- Versions -------------------------------------------------------------

export const changedMessage = "Data ini berubah setelah NEXUS menyiapkan usulan. Minta lagi ke NEXUS ya.";
export const changedWhileMessage = "Data ini berubah saat usulan diterapkan. Minta lagi ke NEXUS ya.";

// The record must still be exactly the one the preview was made from.
export function assertVersion(current: Row | null | undefined, expectedUpdatedAt: unknown) {
  if (typeof expectedUpdatedAt !== "string" || !expectedUpdatedAt) {
    throw new ProposalError("Usulan ini tidak punya versi data. Minta NEXUS menyiapkannya lagi.");
  }
  if (!current) throw new ProposalError("Datanya sudah tidak ketemu. Minta lagi ke NEXUS ya.");
  if (current.updated_at !== expectedUpdatedAt) throw new ProposalError(changedMessage);
}

// ---- Validation (a port of productivityValidation.js) ---------------------

const limits = { task: 200, schedule: 160, habit: 120, goal: 120, description: 2000 };

function requiredText(value: unknown, label: string, maxLength: number) {
  const normalized = String(value ?? "").trim();
  if (!normalized) throw new ProposalError(`${label} wajib diisi.`);
  if (normalized.length > maxLength) throw new ProposalError(`${label} maksimal ${maxLength} karakter.`);
  return normalized;
}

function optionalText(value: unknown, label = "Deskripsi") {
  const normalized = String(value ?? "").trim();
  if (normalized.length > limits.description) {
    throw new ProposalError(`${label} maksimal ${limits.description} karakter.`);
  }
  return normalized;
}

function dateTimeOrNull(value: unknown, label: string) {
  if (!value) return null;
  const parsed = new Date(value as string);
  if (Number.isNaN(parsed.getTime())) throw new ProposalError(`${label} tidak valid.`);
  return parsed.toISOString();
}

function validateTask(input: Row) {
  const priority = input.priority ?? "medium";
  if (!["low", "medium", "high"].includes(priority as string)) throw new ProposalError("Prioritas tugas tidak valid.");
  const completed = input.completed ?? false;
  if (typeof completed !== "boolean") throw new ProposalError("Status selesai harus ya atau tidak.");
  return {
    title: requiredText(input.title, "Judul tugas", limits.task),
    description: optionalText(input.description),
    due_at: dateTimeOrNull(input.due_at, "Tenggat"),
    priority,
    completed,
    goal_id: input.goal_id || null,
  };
}

function validateSchedule(input: Row) {
  const startsAt = dateTimeOrNull(input.starts_at, "Jam mulai");
  const endsAt = dateTimeOrNull(input.ends_at, "Jam selesai");
  if (!startsAt || !endsAt || new Date(endsAt) <= new Date(startsAt)) {
    throw new ProposalError("Jam selesai harus setelah jam mulai.");
  }
  return {
    title: requiredText(input.title, "Judul jadwal", limits.schedule),
    description: optionalText(input.description),
    starts_at: startsAt,
    ends_at: endsAt,
    goal_id: input.goal_id || null,
    // Only sent when present, so editing a block keeps what the planner set.
    ...("kind" in input ? { kind: ["focus", "rest"].includes(input.kind as string) ? input.kind : "fixed" } : {}),
    ...("task_id" in input ? { task_id: input.task_id || null } : {}),
    ...("done_at" in input ? { done_at: dateTimeOrNull(input.done_at, "Waktu selesai") } : {}),
  };
}

function validateHabit(input: Row) {
  const targetValue = Number(input.target_value);
  if (!Number.isFinite(targetValue) || targetValue <= 0) throw new ProposalError("Target kebiasaan harus lebih dari nol.");
  return {
    title: requiredText(input.title, "Nama kebiasaan", limits.habit),
    description: optionalText(input.description),
    target_value: targetValue,
    unit: requiredText(input.unit || "times", "Satuan", 32),
    archived: false,
    goal_id: input.goal_id || null,
  };
}

const noteColors = ["yellow", "pink", "blue", "green", "lavender"];
const noteKinds = ["sticky", "photo", "clipping", "person"];
const noteMarks = ["circle", "cross"];
const detailLimits: Record<string, number> = { role: 80, contact: 120, source: 120 };

function validateNoteDetails(value: unknown) {
  const details: Record<string, string> = {};
  for (const [key, limit] of Object.entries(detailLimits)) {
    const text = String((value as Row | null | undefined)?.[key] ?? "").trim();
    if (text.length > limit) throw new ProposalError(`Detail catatan maksimal ${limit} karakter.`);
    if (text) details[key] = text;
  }
  return details;
}

function validateNote(input: Row) {
  const title = String(input.title ?? "").trim();
  if (title.length > 160) throw new ProposalError("Judul catatan maksimal 160 karakter.");
  const content = String(input.content ?? "");
  if (content.length > 20000) throw new ProposalError("Catatan maksimal 20.000 karakter.");
  const note: Row = { title, content, pinned: Boolean(input.pinned) };
  if (input.goal_id !== undefined) note.goal_id = input.goal_id || null;
  if (input.color !== undefined) {
    if (!noteColors.includes(input.color as string)) throw new ProposalError("Warna catatan tidak valid.");
    note.color = input.color;
  }
  if (input.kind !== undefined) {
    if (!noteKinds.includes(input.kind as string)) throw new ProposalError("Jenis catatan tidak valid.");
    note.kind = input.kind;
  }
  if (input.mark !== undefined) {
    if (input.mark !== null && !noteMarks.includes(input.mark as string)) throw new ProposalError("Penanda catatan tidak valid.");
    note.mark = input.mark;
  }
  // Stored paths were checked when they were saved; they are only carried over.
  if (input.image_path !== undefined) note.image_path = input.image_path;
  if (input.details !== undefined) note.details = validateNoteDetails(input.details);
  return note;
}

function validateTransaction(input: Row) {
  if (!["income", "expense"].includes(input.kind as string)) throw new ProposalError("Pilih pemasukan atau pengeluaran.");
  const amount = Math.round(Number(input.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0 || amount >= 1e12) throw new ProposalError("Jumlah harus lebih dari nol.");
  const occurredOn = String(input.occurred_on ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn) || Number.isNaN(Date.parse(`${occurredOn}T00:00:00`))) {
    throw new ProposalError("Tanggal tidak valid.");
  }
  const note = String(input.note ?? "").trim();
  if (note.length > 500) throw new ProposalError("Catatan transaksi maksimal 500 karakter.");
  return {
    kind: input.kind,
    amount,
    category: requiredText(input.category || "Other", "Kategori", 40),
    note,
    occurred_on: occurredOn,
    goal_id: input.goal_id || null,
  };
}

function validateGoal(input: Row) {
  const progress = Number(input.progress ?? 0);
  if (!Number.isInteger(progress) || progress < 0 || progress > 100) {
    throw new ProposalError("Progres target harus bilangan bulat 0 sampai 100.");
  }
  const targetDate = (input.target_date as string | null | undefined) || null;
  if (targetDate && Number.isNaN(Date.parse(`${targetDate}T00:00:00`))) throw new ProposalError("Tanggal target tidak valid.");
  const status = (input.status as string | undefined) || "active";
  if (!["active", "completed", "paused"].includes(status)) throw new ProposalError("Status target tidak valid.");
  if (status === "completed" && progress !== 100) {
    throw new ProposalError("Progres harus 100% sebelum target ditandai selesai.");
  }
  return {
    title: requiredText(input.title, "Judul target", limits.goal),
    description: optionalText(input.description),
    target_date: targetDate,
    status,
    progress,
  };
}

const validators: Record<string, (input: Row) => Row> = {
  task: validateTask,
  schedule: validateSchedule,
  habit: validateHabit,
  goal: validateGoal,
  transaction: validateTransaction,
  note: validateNote,
};

// ---- Applying ---------------------------------------------------------------

const localPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

// The model proposes times as the user's wall clock; the database holds UTC.
function toStored(changes: Row, timeZone: string) {
  const stored: Row = {};
  for (const [key, value] of Object.entries(changes)) {
    stored[key] = ["due_at", "starts_at", "ends_at"].includes(key) && typeof value === "string" && localPattern.test(value)
      ? localToUtcIso(value, timeZone)
      : value;
  }
  return stored;
}

// The validated columns to write for an approved update. Throws a ProposalError
// when the record moved on or the result would not be valid.
export function planUpdate(entity: string, current: Row | null, changes: Row, expectedUpdatedAt: unknown, timeZone: string) {
  const validate = validators[entity];
  if (!validate) throw new ProposalError("Jenis data itu tidak bisa diubah NEXUS.");
  assertVersion(current, expectedUpdatedAt);
  return validate({ ...current, ...toStored(changes ?? {}, timeZone) });
}

export function planDelete(current: Row | null, expectedUpdatedAt: unknown) {
  assertVersion(current, expectedUpdatedAt);
}

export function validateMemory(input: Row) {
  const memoryType = typeof input?.memory_type === "string" ? input.memory_type : "";
  const title = typeof input?.title === "string" ? input.title.trim() : "";
  const content = typeof input?.content === "string" ? input.content.trim() : "";
  if (!["profile", "project", "experience"].includes(memoryType)) throw new ProposalError("Jenis memori tidak valid.");
  if (!title || title.length > 120) throw new ProposalError("Judul memori harus 1 sampai 120 karakter.");
  if (!content || content.length > 2000) throw new ProposalError("Isi memori harus 1 sampai 2.000 karakter.");
  return { memory_type: memoryType, title, content };
}

// ---- Expiry (a port of isExpired in proposals.js) ----------------------------

const staleAfter = 7 * 24 * 60 * 60 * 1000;

// A pending proposal stops being offered once it is a week old, or once the
// time it would change has passed. Times in a proposal are local wall time.
export function isExpired(block: Row, createdAt: string | null | undefined, now: Date, timeZone: string) {
  if (block.status !== "pending") return false;
  if (createdAt && now.getTime() - new Date(createdAt).getTime() > staleAfter) return true;
  const proposal = (block.proposal ?? {}) as Row;
  const data = (proposal.data ?? {}) as Row;
  const before = (proposal.before ?? {}) as Row;
  const passed = (value: unknown) =>
    typeof value === "string" && value !== "" &&
    new Date(localPattern.test(value) ? localToUtcIso(value, timeZone) : value) < now;

  if (proposal.type === "schedule") return passed(data.starts_at);
  if (proposal.type === "task" && data.due_at) return passed(data.due_at);
  if (proposal.type === "update" && proposal.entity === "schedule") {
    return passed("starts_at" in data ? data.starts_at : before.starts_at);
  }
  if (proposal.type === "update" && proposal.entity === "task") {
    return passed("due_at" in data ? data.due_at : before.due_at);
  }
  return false;
}
