// Telegram assistant (Bot API webhook).
//
//   GET   Registers this function as the bot's webhook and returns the bot's
//         username. Settings calls it before linking. It takes no input, so
//         anyone calling it can only repeat the same registration.
//   POST  Incoming messages. Nothing is read unless Telegram's secret header
//         matches.
//
// A linked chat talks to NEXUS Core, the same assistant as in the app: ask
// about your day, or say what happened ("tadi makan 25rb, besok jam 3 meeting")
// by text or voice note and it is saved. Edits and deletions are only
// proposed; they happen when the button under the proposal is pressed. The
// quick commands /agenda, selesai N and /batal need no AI. Setup is in
// docs/TELEGRAM.md.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { maxActions, parseActionsDetailed } from "../ai-assistant/actions.ts";
import {
  type ActionTarget,
  buildPersonalContext,
  type CoreModule,
} from "../ai-assistant/contextManager.ts";
import {
  changedWhileMessage,
  entityTables,
  isExpired,
  planDelete,
  planUpdate,
  ProposalError,
  validateMemory,
} from "./apply.ts";
import {
  type ChangeProposal,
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
  type ProposalCallback,
  readProposalCallback,
  splitActions,
  stripMarkdown,
  toHistory,
} from "./chat.ts";
import {
  actionToRows,
  baseMime,
  type CaptureAction,
  dayRangeUtc,
  describeAction,
  formatAgenda,
  helpText,
  localDate,
  localDateTime,
  type Incoming,
  parseCommand,
  readMessage,
  safeTimeZone,
  sameSecret,
  splitMessage,
  webhookSecret,
} from "./logic.ts";
import { callModel, converse, modelChain, timeLeft, withFallback } from "../_shared/gemini.ts";
import { lookupDeclaration, lookupInstruction, lookupName, runLookup } from "../ai-assistant/lookup.ts";
import { blockAction, type Callback, type DayBlock, readCallback } from "./blocks.ts";

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;

const telegram = "https://api.telegram.org";
const maxAudioBytes = 4 * 1024 * 1024;
const maxTextLength = 2000;
// Tables the "batal" command may delete from.
const undoTables = new Set(["tasks", "schedules", "habits", "goals", "notes", "finance_transactions"]);

type Link = {
  user_id: string;
  chat_id: string;
  timezone: string;
  last_list: string[];
  last_batch: Array<{ table: string; ids: string[] }>;
};

type Env = {
  admin: SupabaseClient;
  token: string;
  geminiKey: string;
  geminiModel: string;
};

// ---- Telegram ---------------------------------------------------------------

// The bot token is part of every URL, so URLs are never logged.
function api(token: string, method: string, payload: Record<string, unknown>) {
  return fetch(`${telegram}/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000),
  });
}

async function sendText(env: Env, chatId: string, body: string, buttons?: unknown) {
  const chunks = splitMessage(body);
  for (const [index, chunk] of chunks.entries()) {
    const response = await api(env.token, "sendMessage", {
      chat_id: chatId,
      text: chunk,
      link_preview_options: { is_disabled: true },
      // Buttons go under the last piece, so they come after everything said.
      ...(buttons && index === chunks.length - 1 ? { reply_markup: buttons } : {}),
    });
    if (!response.ok) {
      console.error("Telegram send failed:", response.status, (await response.text()).slice(0, 300));
      return;
    }
    await response.body?.cancel();
  }
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

async function downloadAudio(env: Env, audio: NonNullable<Incoming["audio"]>) {
  if ((audio.size ?? 0) > maxAudioBytes) throw new Error("That voice note is too long.");
  const lookup = await api(env.token, "getFile", { file_id: audio.fileId });
  if (!lookup.ok) throw new Error(`Media lookup failed (${lookup.status}).`);
  const path = (await lookup.json() as { result?: { file_path?: string } }).result?.file_path;
  if (!path) throw new Error("Telegram returned no file.");
  const file = await fetch(`${telegram}/file/bot${env.token}/${path}`, { signal: AbortSignal.timeout(30_000) })
    .catch(() => { throw new Error("Media download failed."); });
  if (!file.ok) throw new Error(`Media download failed (${file.status}).`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > maxAudioBytes) throw new Error("That voice note is too long.");
  return { data: toBase64(bytes), mimeType: baseMime(audio.mimeType ?? "audio/ogg") };
}

// ---- Gemini -----------------------------------------------------------------

function thinkingConfigFor(model: string) {
  if (/gemini-2\.5/i.test(model)) return { thinkingBudget: 512 };
  if (/gemini-3/i.test(model)) return { thinkingLevel: "low" };
  return null;
}

type GeminiPart = { text?: string } | { inlineData: { mimeType: string; data: string } };
type GeminiTurn = { role: "user" | "model"; parts: GeminiPart[] };

// One turn: the backup model steps in when the main one cannot answer, and
// the model may look records up (only inside the shared modules) first.
async function askGemini(
  env: Env,
  userId: string,
  timeZone: string,
  modules: CoreModule[],
  systemInstruction: string,
  contents: GeminiTurn[],
) {
  const lookup = lookupDeclaration(modules);
  const declarations: Array<{ name: string }> = lookup ? [...chatTools(), lookup] : chatTools();
  const models = modelChain(env.geminiModel, Deno.env.get("GEMINI_FALLBACK_MODEL")?.trim());
  const deadline = Date.now() + 75_000;

  return await withFallback(models, async (model) => {
    const found: ActionTarget[] = [];
    const thinking = thinkingConfigFor(model);
    const result = await converse({
      contents,
      declarations,
      lookupName,
      lookup: async (args) => {
        const looked = await runLookup(env.admin, userId, args, modules, timeZone);
        found.push(...looked.targets);
        return looked.result;
      },
      call: (turns, tools) =>
        callModel({
          apiKey: env.geminiKey,
          model,
          timeoutMs: timeLeft(deadline, 40_000),
          request: {
            systemInstruction: {
              parts: [{ text: lookup ? `${systemInstruction}\n${lookupInstruction}` : systemInstruction }],
            },
            contents: turns,
            tools: [{ functionDeclarations: tools }],
            generationConfig: { maxOutputTokens: 4096, temperature: 0.3, ...(thinking ? { thinkingConfig: thinking } : {}) },
          },
        }),
    });
    return { ...result, targets: found };
  });
}

// ---- The conversation -------------------------------------------------------

const chatTitle = "Telegram";
// Generic words so a voice note still pulls in today's schedule and tasks.
const voiceContextSeed = "agenda jadwal tugas hari ini";
const maxProposals = 10;

type Buttons = ReturnType<typeof proposalKeyboard>;
type Reply = { text: string; proposals: Array<{ text: string; buttons: Buttons }> };
type Message = { text?: string; audio?: { mimeType: string; data: string } };

// The modules the user shares with NEXUS Core are kept on the account by the app.
async function sharedModules(env: Env, userId: string) {
  try {
    const { data, error } = await env.admin.auth.admin.getUserById(userId);
    if (error) throw new Error(error.message);
    return cleanModules(data.user?.user_metadata?.core_modules);
  } catch (error) {
    console.error("Could not read the shared modules:", error instanceof Error ? error.message : "unknown");
    return [...defaultModules];
  }
}

// One conversation per user, shown in the app as "Telegram".
async function findConversation(env: Env, userId: string) {
  const { data, error } = await env.admin.from("ai_conversations").select("id")
    .eq("user_id", userId).eq("title", chatTitle).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.id as string | undefined) ?? null;
}

async function loadHistory(env: Env, userId: string, conversationId: string, now: Date) {
  const { data, error } = await env.admin.from("ai_messages").select("role,content,blocks,created_at")
    .eq("conversation_id", conversationId).eq("user_id", userId)
    .gte("created_at", historySince(now)).order("created_at", { ascending: false }).limit(historyLimit);
  if (error) throw new Error(error.message);
  return toHistory(data ?? [], now);
}

// Saved so the chat also shows on the app's Assistant page. Returns the id of
// the assistant message, which the proposal buttons point at.
async function remember(
  env: Env,
  userId: string,
  conversationId: string | null,
  userText: string,
  replyText: string,
  blocks: unknown[],
) {
  try {
    let id = conversationId;
    if (!id) {
      const created = await env.admin.from("ai_conversations").insert({ user_id: userId, title: chatTitle })
        .select("id").single();
      if (created.error || !created.data) throw new Error(created.error?.message ?? "No conversation returned.");
      id = created.data.id as string;
    }
    const sent = await env.admin.from("ai_messages")
      .insert({ conversation_id: id, user_id: userId, role: "user", content: userText });
    if (sent.error) throw new Error(sent.error.message);
    const answered = await env.admin.from("ai_messages")
      .insert({ conversation_id: id, user_id: userId, role: "assistant", content: replyText.slice(0, 10000), blocks })
      .select("id").single();
    if (answered.error || !answered.data) throw new Error(answered.error?.message ?? "No message returned.");
    await env.admin.from("ai_conversations").update({ updated_at: new Date().toISOString() })
      .eq("id", id).eq("user_id", userId);
    return answered.data.id as string;
  } catch (error) {
    console.error("Could not save the Telegram conversation:", error instanceof Error ? error.message : "unknown");
    return null;
  }
}

async function saveCreates(env: Env, userId: string, timeZone: string, creates: CaptureAction[]) {
  const context = { userId, timeZone, now: new Date(), newId: () => crypto.randomUUID() };
  const saved: string[] = [];
  const batch: Array<{ table: string; ids: string[] }> = [];
  let failed = 0;
  for (const action of creates) {
    const plan = actionToRows(action, context);
    if (!plan) { failed += 1; continue; }
    const { data, error } = await env.admin.from(plan.table).insert(plan.rows).select("id");
    if (error || !data) {
      console.error("Could not save a Telegram record:", plan.table, error?.message);
      failed += 1;
      continue;
    }
    batch.push({ table: plan.table, ids: data.map((row: { id: string }) => row.id) });
    saved.push(describeAction(action));
  }
  if (batch.length) await env.admin.from("chat_links").update({ last_batch: batch }).eq("user_id", userId);
  return { saved, failed };
}

// ---- Commands ---------------------------------------------------------------

async function chat(env: Env, link: Link, message: Message): Promise<Reply> {
  const plain = (text: string): Reply => ({ text, proposals: [] });
  const timeZone = safeTimeZone(link.timezone);
  const { data: reservationData, error: reservationError } = await env.admin
    .rpc("reserve_ai_request_for", { p_user_id: link.user_id });
  const reservation = Array.isArray(reservationData) ? reservationData[0] : reservationData;
  if (reservationError || !reservation) {
    console.error("Could not reserve an AI request:", reservationError?.message);
    return plain("Maaf, aku belum bisa memeriksa batas pemakaian AI. Coba lagi sebentar ya.");
  }
  if (!reservation.allowed) {
    return plain(`Batas AI harian (${reservation.daily_limit} permintaan) sudah habis. Perintah /agenda, selesai N, dan /batal tetap bisa dipakai.`);
  }
  const requestId = reservation.request_id as string;
  const finish = (updates: Record<string, unknown>) =>
    env.admin.from("ai_usage_logs").update(updates).eq("id", requestId).eq("user_id", link.user_id);

  try {
    const now = new Date();
    const weekday = new Intl.DateTimeFormat("en", { timeZone, weekday: "long" }).format(now);
    const localNow = `The user's local date and time is ${localDateTime(now, timeZone).replace("T", " ")} (${weekday}).`;
    const modules = await sharedModules(env, link.user_id);
    const conversationId = await findConversation(env, link.user_id);
    const [personal, history] = await Promise.all([
      buildPersonalContext(env.admin, link.user_id, message.text ?? voiceContextSeed, timeZone, {
        modules,
        focus: "home",
        noteId: null,
      }),
      conversationId ? loadHistory(env, link.user_id, conversationId, now) : [],
    ]);
    const userParts: GeminiPart[] = message.audio
      ? [
        { text: "Pesan suara dari pengguna. Dengarkan, lalu jawab atau catat sesuai isinya." },
        { inlineData: message.audio },
      ]
      : [{ text: message.text ?? "" }];
    const system = chatInstruction(localNow, personal.text);

    let result: Awaited<ReturnType<typeof askGemini>>;
    try {
      result = await askGemini(env, link.user_id, timeZone, modules, system, [...history, { role: "user", parts: userParts }]);
    } catch (error) {
      console.error("Gemini request failed:", error instanceof Error ? error.name : "unknown");
      await finish({ status: "failed", error_code: "provider_timeout_or_network_error" });
      return plain("Gemini belum menjawab. Coba kirim lagi sebentar lagi.");
    }
    if (!result.ok) {
      console.error("Gemini rejected the request:", result.status, result.body?.error?.message ?? "");
      await finish({ status: "failed", error_code: result.status === 429 ? "provider_quota_exceeded" : "provider_request_failed" });
      return plain(result.status === 429
        ? "Kuota Gemini sedang habis. Coba lagi nanti."
        : "Gemini tidak bisa memproses ini sekarang. Coba lagi nanti.");
    }

    const candidate = result.body?.candidates?.[0];
    const allowed = new Set(chatTools().map((declaration) => declaration.name));
    const parts = (candidate?.content?.parts ?? []).filter((part: { functionCall?: { name?: string } }) =>
      !part.functionCall?.name || allowed.has(part.functionCall.name));
    let replyText = stripMarkdown(
      parts.map((part: { text?: string; thought?: boolean }) => (part.thought ? "" : part.text ?? "")).join(""),
    ).trim();
    // Records found along the way can be edited too.
    const targets = [...personal.actionTargets, ...result.targets];
    const { actions, dropped, invalid } = parseActionsDetailed(parts, targets, allowed);
    const usage = result.usage;
    await finish({
      status: "succeeded",
      input_tokens: usage?.promptTokenCount ?? 0,
      output_tokens: usage?.candidatesTokenCount ?? 0,
      estimated_tokens: !usage,
    });

    const { creates, proposals } = splitActions(actions);
    const triedChange = parts.some((part: { functionCall?: { name?: string } }) =>
      ["propose_update", "propose_delete"].includes(part.functionCall?.name ?? ""));
    const { saved, failed } = await saveCreates(env, link.user_id, timeZone, creates);
    const shown = proposals.slice(0, maxProposals);
    if (dropped > 0) replyText = [replyText, `Aku siapkan ${maxActions} yang pertama; minta lagi untuk sisanya.`].filter(Boolean).join("\n");
    if (proposals.length > shown.length) replyText = [replyText, `Aku siapkan ${shown.length} usulan pertama; minta lagi untuk sisanya.`].filter(Boolean).join("\n");

    // Like the app: a change that could not be made safe is not "skipped", it is explained.
    const skipped = failed + (invalid > 0 && (actions.length > 0 || !triedChange) ? invalid : 0);
    let text = composeReply({
      replyText,
      saved,
      attempted: creates.length,
      skipped,
      proposals: shown.length,
      unsafeChange: triedChange && !actions.length,
    });
    if (!text) {
      text = candidate?.finishReason === "MAX_TOKENS"
        ? "Jawabannya terpotong karena terlalu panjang. Coba tanya lebih singkat."
        : "Belum ada yang bisa kujawab atau kucatat. Coba tulis lebih jelas, misalnya 'agenda gua hari ini apa?' atau 'makan siang 25rb'.";
    }

    const blocks = proposalBlocks(shown, () => crypto.randomUUID());
    const assistantId = await remember(
      env,
      link.user_id,
      conversationId,
      message.audio ? "🎤 Pesan suara" : (message.text ?? "").slice(0, 2000),
      text,
      blocks,
    );
    if (!blocks.length) return plain(text);
    // A button needs a saved message to point at; without one there is nothing to approve later.
    if (!assistantId) {
      return plain(`${text}\n\nUsulan perubahannya belum bisa disiapkan. Coba kirim lagi sebentar lagi.`);
    }
    return {
      text,
      proposals: blocks.map((block, index) => ({
        text: describeProposal(block.proposal),
        buttons: proposalKeyboard(assistantId, index),
      })),
    };
  } catch (error) {
    console.error("Chat request failed:", error instanceof Error ? error.message : "unknown");
    try {
      await finish({ status: "failed", error_code: "assistant_request_failed" });
    } catch { /* the log is only bookkeeping */ }
    return plain("Maaf, ada masalah di sisiku. Coba lagi sebentar ya.");
  }
}

async function agenda(env: Env, link: Link) {
  const timeZone = safeTimeZone(link.timezone);
  const now = new Date();
  const { start, end } = dayRangeUtc(localDate(now, timeZone), timeZone);
  const [events, dated, undated] = await Promise.all([
    env.admin.from("schedules").select("title,starts_at,ends_at").eq("user_id", link.user_id)
      .gte("starts_at", start).lt("starts_at", end).order("starts_at").limit(15),
    env.admin.from("tasks").select("id,title,due_at").eq("user_id", link.user_id).eq("completed", false)
      .not("due_at", "is", null).lt("due_at", end).order("due_at").limit(10),
    env.admin.from("tasks").select("id,title,due_at").eq("user_id", link.user_id).eq("completed", false)
      .is("due_at", null).order("created_at", { ascending: false }).limit(5),
  ]);
  const failure = events.error ?? dated.error ?? undated.error;
  if (failure) {
    console.error("Could not load the agenda:", failure.message);
    return "Maaf, agenda belum bisa dimuat. Coba lagi sebentar.";
  }
  const tasks = [...(dated.data ?? []), ...(undated.data ?? [])];
  await env.admin.from("chat_links").update({ last_list: tasks.map((task) => task.id) }).eq("user_id", link.user_id);
  return formatAgenda({ events: events.data ?? [], tasks, timeZone, now });
}

async function completeTasks(env: Env, link: Link, numbers: number[]) {
  if (!numbers.length) return "Sebut nomor tugasnya, misalnya 'selesai 2'. Ketik /agenda untuk melihat daftarnya.";
  if (!link.last_list.length) return "Aku belum punya daftar tugas. Ketik /agenda dulu, lalu balas 'selesai 1'.";
  const ids = numbers.map((number) => link.last_list[number - 1]).filter(Boolean);
  if (!ids.length) return `Nomornya tidak ada. Pilih 1–${link.last_list.length}, atau ketik /agenda untuk daftar terbaru.`;
  const { data, error } = await env.admin.from("tasks").update({ completed: true })
    .in("id", ids).eq("user_id", link.user_id).select("title");
  if (error) {
    console.error("Could not complete tasks:", error.message);
    return "Maaf, tugasnya belum bisa dicentang. Coba lagi sebentar.";
  }
  if (!data?.length) return "Tugas itu sudah tidak ada atau sudah selesai.";
  return ["Selesai ✅", ...data.map((task: { title: string }) => `• ${task.title}`)].join("\n");
}

async function undo(env: Env, link: Link) {
  const batch = link.last_batch.filter((item) => undoTables.has(item.table) && Array.isArray(item.ids));
  if (!batch.length) return "Tidak ada catatan terakhir yang bisa dibatalkan.";
  let removed = 0;
  for (const item of batch) {
    const { data, error } = await env.admin.from(item.table).delete()
      .in("id", item.ids).eq("user_id", link.user_id).select("id");
    if (error) console.error("Could not undo:", item.table, error.message);
    removed += data?.length ?? 0;
  }
  await env.admin.from("chat_links").update({ last_batch: [] }).eq("user_id", link.user_id);
  return removed ? `Dibatalkan (${removed} item dihapus). 👍` : "Catatan itu sudah tidak ada.";
}

async function linkChat(env: Env, chatId: string, code: string) {
  const { data: row } = await env.admin.from("chat_link_codes")
    .select("user_id,timezone,expires_at").eq("code", code).maybeSingle();
  if (!row || Date.parse(row.expires_at) < Date.now()) {
    return "Kode itu tidak valid atau sudah kedaluwarsa. Buka NEXUS → Settings → Telegram untuk membuat kode baru.";
  }
  const timeZone = safeTimeZone(row.timezone);
  // A chat belongs to one account: whoever proves they hold the newest code wins.
  await env.admin.from("chat_links").delete().eq("chat_id", chatId).neq("user_id", row.user_id);
  const { error } = await env.admin.from("chat_links").upsert({
    user_id: row.user_id,
    chat_id: chatId,
    timezone: timeZone,
    last_list: [],
    last_batch: [],
  }, { onConflict: "user_id" });
  if (error) {
    console.error("Could not link a chat:", error.message);
    return "Maaf, chat ini belum bisa ditautkan. Coba buat kode baru.";
  }
  await env.admin.from("chat_link_codes").delete().eq("user_id", row.user_id);
  // Reminders are decided per account; make sure this one has a row.
  await env.admin.from("reminder_settings")
    .upsert({ user_id: row.user_id, timezone: timeZone }, { onConflict: "user_id", ignoreDuplicates: true });
  return `Tersambung! ✅\n\n${helpText}`;
}

// ---- One message ------------------------------------------------------------

// The answer first, then each proposed change as its own message with buttons.
async function deliver(env: Env, chatId: string, reply: Reply) {
  await sendText(env, chatId, reply.text);
  for (const proposal of reply.proposals) await sendText(env, chatId, proposal.text, proposal.buttons);
}


async function handle(env: Env, message: Incoming) {
  // Telegram retries an update it thinks we missed: handle each id once.
  const { error: seenError } = await env.admin.from("chat_seen").insert({ message_id: message.id });
  if (seenError) {
    if (seenError.code !== "23505") console.error("Could not record a message id:", seenError.message);
    return;
  }

  const reply = (body: string) => sendText(env, message.chatId, body);
  const command = message.text ? parseCommand(message.text.slice(0, maxTextLength)) : null;

  if (command?.type === "link") return reply(await linkChat(env, message.chatId, command.code));

  const { data: link } = await env.admin.from("chat_links")
    .select("user_id,chat_id,timezone,last_list,last_batch").eq("chat_id", message.chatId).maybeSingle();
  if (!link) {
    return reply("Chat ini belum tersambung ke NEXUS. Buka NEXUS → Settings → Telegram, lalu tekan Connect Telegram.");
  }

  if (message.audio) {
    try {
      const audio = await downloadAudio(env, message.audio);
      return deliver(env, message.chatId, await chat(env, link, { audio }));
    } catch (error) {
      console.error("Voice note failed:", error instanceof Error ? error.message : "unknown");
      return reply("Voice note-nya belum bisa kubaca. Coba kirim ulang atau tulis saja.");
    }
  }
  if (!command) return reply("Aku baru bisa membaca teks dan voice note. 🙏");

  switch (command.type) {
    case "help": return reply(helpText);
    case "agenda": return reply(await agenda(env, link));
    case "done": return reply(await completeTasks(env, link, command.numbers));
    case "undo": return reply(await undo(env, link));
    case "capture": return deliver(env, message.chatId, await chat(env, link, { text: command.text }));
    default: return;
  }
}

// ---- Buttons under a "Sekarang: …" message ----------------------------------

async function handleButton(env: Env, callback: Callback) {
  // Stops the spinner on the button, whatever happens next.
  await api(env.token, "answerCallbackQuery", { callback_query_id: callback.callbackId })
    .then((response) => response.body?.cancel()).catch(() => {});
  const { error: seenError } = await env.admin.from("chat_seen").insert({ message_id: callback.id });
  if (seenError) {
    if (seenError.code !== "23505") console.error("Could not record a button press:", seenError.message);
    return;
  }

  const { data: link } = await env.admin.from("chat_links")
    .select("user_id,timezone").eq("chat_id", callback.chatId).maybeSingle();
  if (!link || !callback.action) return;

  const now = new Date();
  const hours = (offset: number) => new Date(now.getTime() + offset * 3600_000).toISOString();
  const [schedules, settings] = await Promise.all([
    env.admin.from("schedules").select("id,title,starts_at,ends_at,kind,done_at,task_id").eq("user_id", link.user_id)
      .gte("starts_at", hours(-36)).lte("starts_at", hours(36)).limit(200),
    env.admin.from("day_settings").select("sleep").eq("user_id", link.user_id).maybeSingle(),
  ]);
  if (schedules.error) throw new Error(schedules.error.message);

  const result = blockAction({
    action: callback.action,
    blockId: callback.blockId,
    blocks: (schedules.data ?? []) as DayBlock[],
    now,
    timeZone: safeTimeZone(link.timezone),
    sleep: String(settings.data?.sleep ?? "22:00").slice(0, 5),
  });

  for (const { id, ...changes } of result.changes) {
    const { error } = await env.admin.from("schedules").update(changes).eq("id", id).eq("user_id", link.user_id);
    if (error) throw new Error(error.message);
  }
  if (result.completeTaskId) {
    const { error } = await env.admin.from("tasks").update({ completed: true })
      .eq("id", result.completeTaskId).eq("user_id", link.user_id);
    if (error) throw new Error(error.message);
  }
  // Buttons go once used, so a second press cannot move the day twice.
  await api(env.token, "editMessageReplyMarkup", { chat_id: callback.chatId, message_id: callback.messageId })
    .then((response) => response.body?.cancel()).catch(() => {});
  await sendText(env, callback.chatId, result.reply);
}

// ---- Buttons under a proposed change -----------------------------------------

type Block = { type?: string; status?: string; proposal?: ChangeProposal };

// Applies an approved proposal with the admin client, always scoped to the
// user. The rules are the app's own (see apply.ts). Returns the status the
// block takes and a line about what happened.
async function applyProposal(env: Env, userId: string, timeZone: string, proposal: ChangeProposal) {
  if (proposal.type === "memory") {
    const memory = validateMemory(proposal.data);
    const { error } = await env.admin.from("ai_memories").insert({ ...memory, user_id: userId });
    if (error?.code === "42501") {
      throw new ProposalError("Memori belum bisa disimpan dari Telegram. Simpan lewat halaman Assistant di aplikasi.");
    }
    if (error) throw new Error(error.message);
    return { status: "saved", line: `Disimpan ke memori: ${memory.title}` };
  }

  const table = entityTables[proposal.entity];
  if (!table) throw new ProposalError("Jenis data itu tidak bisa diubah NEXUS.");
  if (typeof proposal.targetId !== "string") throw new ProposalError("Usulan ini rusak. Minta NEXUS menyiapkannya lagi.");
  const { data: current, error: readError } = await env.admin.from(table).select("*")
    .eq("id", proposal.targetId).eq("user_id", userId).maybeSingle();
  if (readError) throw new Error(readError.message);

  if (proposal.type === "delete") {
    planDelete(current, proposal.expectedUpdatedAt);
    const { data, error } = await env.admin.from(table).delete()
      .eq("id", proposal.targetId).eq("user_id", userId).eq("updated_at", proposal.expectedUpdatedAt)
      .select("id").maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new ProposalError(changedWhileMessage);
    return { status: "applied", line: `Dihapus: ${proposal.targetTitle}` };
  }

  const updates = planUpdate(proposal.entity, current, proposal.data, proposal.expectedUpdatedAt, timeZone);
  const { data, error } = await env.admin.from(table).update(updates)
    .eq("id", proposal.targetId).eq("user_id", userId).eq("updated_at", proposal.expectedUpdatedAt)
    .select("id").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new ProposalError(changedWhileMessage);
  return { status: "applied", line: `Diubah: ${proposal.targetTitle}` };
}

// Two buttons pressed at once on one message would each rewrite its blocks and
// lose the other's status, so one press at a time per message. A lock older
// than a minute is left over from a crash and is cleared.
async function lockMessage(env: Env, messageId: string) {
  const key = `lock:${messageId}`;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await env.admin.from("chat_seen").delete().eq("message_id", key)
      .lt("seen_at", new Date(Date.now() - 60_000).toISOString());
    const { error } = await env.admin.from("chat_seen").insert({ message_id: key });
    if (!error) return true;
    if (error.code !== "23505") {
      console.error("Could not lock a proposal message:", error.message);
      return false;
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return false;
}

async function handleProposal(env: Env, callback: ProposalCallback) {
  await api(env.token, "answerCallbackQuery", { callback_query_id: callback.callbackId })
    .then((response) => response.body?.cancel()).catch(() => {});
  const { error: seenError } = await env.admin.from("chat_seen").insert({ message_id: callback.id });
  if (seenError) {
    if (seenError.code !== "23505") console.error("Could not record a button press:", seenError.message);
    return;
  }

  const { data: link } = await env.admin.from("chat_links")
    .select("user_id,timezone").eq("chat_id", callback.chatId).maybeSingle();
  if (!link) return;
  const say = (body: string) => sendText(env, callback.chatId, body).catch(() => {});
  // Buttons go once used, so the message cannot be pressed again.
  const clearButtons = () =>
    api(env.token, "editMessageReplyMarkup", { chat_id: callback.chatId, message_id: callback.messageId })
      .then((response) => response.body?.cancel()).catch(() => {});

  if (!await lockMessage(env, callback.assistantMessageId)) {
    return say("Lagi ada proses lain untuk usulan ini. Coba tekan lagi sebentar.");
  }
  try {
    const { data: row, error } = await env.admin.from("ai_messages").select("id,blocks,created_at")
      .eq("id", callback.assistantMessageId).eq("user_id", link.user_id).eq("role", "assistant").maybeSingle();
    if (error) throw new Error(error.message);
    const blocks = Array.isArray(row?.blocks) ? row.blocks as Block[] : [];
    const block = blocks[callback.index];
    if (!row || block?.type !== "proposal" || !block.proposal) {
      await clearButtons();
      return say("Usulan ini sudah tidak ada.");
    }
    if (block.status !== "pending") {
      await clearButtons();
      return say("Usulan ini sudah diproses.");
    }

    const setStatus = async (status: string) => {
      const next = blocks.map((item, index) => index === callback.index ? { ...item, status } : item);
      const { error: writeError } = await env.admin.from("ai_messages").update({ blocks: next })
        .eq("id", row.id).eq("user_id", link.user_id);
      return writeError;
    };

    if (callback.decision === "x") {
      const failure = await setStatus("dismissed");
      if (failure) throw new Error(failure.message);
      await clearButtons();
      return say("Dibatalkan 👍");
    }

    const timeZone = safeTimeZone(link.timezone);
    if (isExpired(block as Record<string, unknown>, row.created_at, new Date(), timeZone)) {
      await clearButtons();
      return say("Usulan ini sudah kedaluwarsa. Minta lagi ke NEXUS ya.");
    }

    let outcome: Awaited<ReturnType<typeof applyProposal>>;
    try {
      outcome = await applyProposal(env, link.user_id, timeZone, block.proposal);
    } catch (failure) {
      if (failure instanceof ProposalError) {
        await clearButtons();
        return say(failure.message);
      }
      // Not the proposal's fault: the buttons stay, so it can be tried again.
      console.error("Could not apply a proposal:", failure instanceof Error ? failure.message : "unknown");
      return say("Maaf, usulan itu belum bisa diterapkan. Coba tekan tombolnya lagi sebentar.");
    }
    // It is done now, so nothing below may undo that by failing loudly.
    const failure = await setStatus(outcome.status);
    if (failure) console.error("Could not mark a proposal as done:", failure.message);
    await clearButtons();
    return say(`Diterapkan ✅\n${outcome.line}`);
  } catch (error) {
    console.error("Proposal button failed:", error instanceof Error ? error.message : "unknown");
    return say("Maaf, ada masalah di sisiku. Coba tekan tombolnya lagi sebentar.");
  } finally {
    await env.admin.from("chat_seen").delete().eq("message_id", `lock:${callback.assistantMessageId}`);
  }
}

// ---- Entry point ------------------------------------------------------------

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function register(token: string, supabaseUrl: string) {
  const me = await api(token, "getMe", {});
  const username = me.ok ? (await me.json() as { result?: { username?: string } }).result?.username : undefined;
  if (!username) throw new Error(`Telegram refused the bot token (${me.status}).`);
  const hook = await api(token, "setWebhook", {
    url: `${supabaseUrl}/functions/v1/telegram-bot`,
    secret_token: await webhookSecret(token),
    allowed_updates: ["message", "callback_query"],
  });
  if (!hook.ok) throw new Error(`Could not set the webhook (${hook.status}).`);
  await hook.body?.cancel();
  // Only fills Telegram's command menu, so a failure here does not matter.
  await api(token, "setMyCommands", {
    commands: [
      { command: "agenda", description: "Jadwal dan tugas hari ini" },
      { command: "batal", description: "Batalkan catatan terakhir" },
      { command: "help", description: "Cara pakai" },
    ],
  }).then((response) => response.body?.cancel()).catch(() => {});
  return username;
}

// Registered once per function instance; a failure is tried again next time.
let registered: Promise<string> | null = null;

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "GET" && request.method !== "POST") return new Response("Use POST.", { status: 405 });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN")?.trim();

  if (request.method === "GET") {
    if (!supabaseUrl || !token) return json({ error: "TELEGRAM_BOT_TOKEN is not set." }, 503);
    try {
      registered ??= register(token, supabaseUrl);
      return json({ username: await registered });
    } catch (error) {
      registered = null;
      console.error("Telegram setup failed:", error instanceof Error ? error.name : "unknown");
      return json({ error: "Telegram did not accept the bot token." }, 502);
    }
  }

  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  const geminiModel = Deno.env.get("GEMINI_MODEL")?.trim();
  if (!supabaseUrl || !serviceRoleKey || !token || !geminiKey || !geminiModel) {
    console.error("Telegram bot secrets are incomplete.");
    return new Response("Not configured", { status: 503 });
  }
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(geminiModel)) {
    console.error("GEMINI_MODEL is invalid.");
    return new Response("Not configured", { status: 503 });
  }

  if (!sameSecret(request.headers.get("x-telegram-bot-api-secret-token"), await webhookSecret(token))) {
    return new Response("Unauthorized", { status: 401 });
  }
  const update = await request.json().catch(() => null);
  const message = readMessage(update);
  // A proposal button also looks like a button press, so it is read first.
  const proposal = message ? null : readProposalCallback(update);
  const callback = message || proposal ? null : readCallback(update);
  // Anything that is not from a private chat is accepted and ignored.
  const chatId = message?.chatId ?? proposal?.chatId ?? callback?.chatId;
  if (!chatId) return new Response("ok", { status: 200 });

  const env: Env = {
    admin: createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } }),
    token,
    geminiKey,
    geminiModel,
  };

  // Telegram retries if the answer is slow, and an AI reply can take a while:
  // answer now and finish in the background.
  const work = (async () => {
    try {
      if (message) await handle(env, message);
      else if (proposal) await handleProposal(env, proposal);
      else if (callback) await handleButton(env, callback);
    } catch (error) {
      console.error("Telegram message failed:", error instanceof Error ? error.name : "unknown");
      await sendText(env, chatId, "Maaf, ada masalah di sisiku. Coba lagi sebentar ya.").catch(() => {});
    }
    // Ids older than a day can no longer be retried.
    await env.admin.from("chat_seen").delete().lt("seen_at", new Date(Date.now() - 24 * 3600 * 1000).toISOString());
  })();
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(work);
  else await work;
  return new Response("ok", { status: 200 });
});
