import { functionDeclarations } from "./actions.ts";
import { displayDeclarations } from "./blocks.ts";
import type { ContextOptions } from "./contextManager.ts";

// One bounded orchestrator selects only the tools that fit the user's intent.
// Domain context and user sharing still determine which data the tool can see.
// When the intent is to create something, it is better to offer too many
// propose_ tools than none, so unclear create or planning requests get every
// create tool for the modules the user shares.

const createToolNames = [
  "propose_task",
  "propose_schedule",
  "propose_habit",
  "propose_goal",
  "propose_transaction",
  "propose_note",
];

// Casual Indonesian is the main input, so verb stems cover bikin/bikinin,
// buat/buatin/buatkan, tambah/tambahin, jadwalin, rencanain and similar.
const createVerbPattern = /\b(add|create|make|record|log|save|capture|set ?up|setup|set|schedule (?:a|an|my|the|me|it|this|that|these|those|some|\d+)|plan (?:a|an|my|the|out|me)|input|bikin\w*|buat\w*|tambah\w*|catat\w*|rekam|simpan\w*|masuk(?:in|kin|kan|kkan)|jadwal(?:in|kan)|rencana(?:in|kan)|susun\w*|atur\w*|isi(?:in|kan)|generate)\b/i;
// "atur ulang" and "jadwalkan ulang" mean reschedule, which is an update.
const rescheduleWords = /\b(atur\w*|jadwal(?:in|kan)|rencana(?:in|kan)|susun\w*|schedule)\s+ulang\b/gi;
const spendVerbPattern = /\b(jajan|bayar\w*|beli\w*|belanja|spent|paid|bought|top ?up|transfer\w*|gajian|nabung|ngutang|utang)\b/i;
const queryWordPattern = /\b(berapa|how much|how many|total|apa saja|what is|what's|apakah|kenapa|why)\b/i;
const strongPlanningPattern = /\b(seminggu|satu minggu|sebulan|satu bulan|minggu depan|bulan depan|next week|tiap hari|setiap hari|tiap minggu|setiap minggu|every day|everyday|daily|harian|mingguan|weekly|rutinitas|routine|rencana\w*|plan my (day|week|month)|plan the (day|week|month)|plan for the (day|week|month)|weekly plan|daily plan|plan a schedule|jadwal mingguan|rencanakan hari\w*)\b/i;
// "today" or "this month" alone is only planning when something is being created.
const weakPlanningPattern = /\b(minggu ini|bulan ini|besok|lusa|hari ini|this week|this month|tomorrow|today)\b/i;

export function routeToolDeclarations(message: string, context: ContextOptions) {
  const modules = new Set(context.modules);
  const mentionsTasks = /\b(task|tasks|todo|todos|to-do|assignment|deadline|due date|tenggat|jatuh tempo|tugas|kerjaan|pr|pekerjaan rumah)\b/i.test(message);
  const mentionsSchedule = /\b(schedule|calendar|agenda|planner|time block|lesson|lecture|session|class|meeting|event|appointment|jadwal|kelas|rapat|sesi|kuliah|pelajaran|jam|acara|olahraga|gym|belajar|les|ujian|janji)\b/i.test(message);
  const mentionsHabit = /\b(habit|habits|routine|kebiasaan|rutin|rutinitas|olahraga harian|minum air|tidur|baca|membaca|meditasi)\b/i.test(message);
  const mentionsGoal = /\b(goal|goals|target|tujuan|resolusi|resolution|progress)\b/i.test(message);
  const mentionsGrowth = mentionsHabit || mentionsGoal;
  const mentionsFinance = /\b(money|spend|expense|income|budget|finance|transaction|uang|duit|saldo|pengeluaran|pemasukan|keuangan|transaksi|jajan|belanja|bayar\w*|gaji|transfer\w*|rp|ribu|juta)\b/i.test(message) || /\d\s?(rb|k|jt|ribu|juta)\b/i.test(message);
  const mentionsKnowledge = /\b(note|notes|idea|ideas|knowledge|catatan|ide|memo)\b/i.test(message);
  const mentionsMemory = /\b(memory|memories|profile|preference|preferences|memori|preferensi)\b/i.test(message);
  const actionIntent = /\b(edit|update|change|adjust|lower|reduce|increase|move|reschedule|delete|remove|modify|mark|complete|finish|rename|ubah\w*|ganti\w*|pindah\w*|hapus\w*|tandai\w*|selesaikan|centang\w*|kurangi\w*|turunkan\w*|naikkan\w*|sesuaikan\w*|jadwalkan ulang|jadwalin ulang|atur ulang|aturin ulang|rencanakan ulang|rencanain ulang|susun ulang|susunin ulang|batalkan|batalin)\b/i.test(message);
  const memoryWriteIntent = /\b(remember that|remember i|remember my|save (this|that|my|a memory)|store (this|that|my|a memory)|create (a )?memory|add (a )?memory|keep in mind|ingat (ya|bahwa|kalau|gw|gue|aku|saya)|inget (ya|bahwa|kalau|gw|gue|aku|saya)|simpan (ini|memori|preferensi|proyek|pengalaman)|catat (ini|preferensi))\b/i.test(message);
  const scenarioIntent = /\b(what if|scenario|simulate|simulation|if i|kalau|andaikan|seandainya|misal|simulasi)\b/i.test(message);

  const createText = message.replace(rescheduleWords, " ");
  const isQuery = queryWordPattern.test(message);
  const explicitCreate = createVerbPattern.test(createText) ||
    // "jajan 25rb sama bayar kos 1jt" logs spending without a create verb.
    (spendVerbPattern.test(message) && /\d/.test(message) && !isQuery);
  const planningIntent = (strongPlanningPattern.test(message) ||
    (weakPlanningPattern.test(message) && explicitCreate)) &&
    !(isQuery && !explicitCreate);
  const createIntent = explicitCreate || planningIntent || (!actionIntent && /\b(propose|suggest|usul\w*|saran\w*)\b/i.test(message));
  const analysisBase = /\b(how much|berapa|total|analy[sz]e|review|summari[sz]e|check|compare|priorit|insight|what if|scenario|simulate|simulation|if i|kalau|andaikan|seandainya|misal|simulasi|tinjau|analisis|bandingkan)\b/i.test(message);
  // "plan" asks for proposals when something is being created, not for an analysis.
  const analysisIntent = analysisBase || (/\bplan\b/i.test(message) && !createIntent);
  const selected = new Set<string>();

  if (createIntent) {
    const anyEntity = mentionsTasks || mentionsSchedule || mentionsGrowth || mentionsFinance || mentionsKnowledge;
    const skipFallback = memoryWriteIntent && !planningIntent;
    const offerAll = planningIntent || (!anyEntity && !skipFallback);
    if (modules.has("planner") && (mentionsTasks || offerAll)) selected.add("propose_task");
    if (modules.has("planner") && (mentionsSchedule || offerAll)) selected.add("propose_schedule");
    if (modules.has("growth") && (mentionsHabit || offerAll)) selected.add("propose_habit");
    if (modules.has("growth") && (mentionsGoal || offerAll)) selected.add("propose_goal");
    if (modules.has("finance") && (mentionsFinance || offerAll)) selected.add("propose_transaction");
    if (modules.has("knowledge") && (mentionsKnowledge || offerAll)) selected.add("propose_note");
  }
  if (memoryWriteIntent || (explicitCreate && mentionsMemory)) selected.add("propose_memory");
  if (actionIntent) {
    selected.add("propose_update");
    selected.add("propose_delete");
  }

  const displays = new Set<string>();
  if (analysisIntent) {
    displays.add("show_analysis");
    displays.add("raise_alert");
    if (modules.has("finance") && (mentionsFinance || scenarioIntent)) displays.add("show_finance_report");
    if (modules.has("growth") && (mentionsGrowth || scenarioIntent)) displays.add("show_habit_report");
  }
  return [
    ...functionDeclarations.filter((declaration) => selected.has(declaration.name)),
    ...displayDeclarations.filter((declaration) => displays.has(declaration.name)),
  ];
}

export function offersCreateTools(declarations: Array<{ name: string }>) {
  return declarations.some((declaration) => createToolNames.includes(declaration.name));
}

// A simple word check is enough to pick the language of short server notes.
export function looksIndonesian(message: string) {
  return /\b(yang|dan|sama|tolong|bikin\w*|buat\w*|tambah\w*|jadwal\w*|tugas|besok|lusa|minggu|seminggu|sebulan|bulan|hari|jam|gua|gue|gw|aku|saya|nggak|gak|dong|biar|untuk|dengan|rencana\w*|hapus\w*|ubah\w*|berapa|uang|duit|kalau|ini|itu|lagi|bayar\w*|jajan|ribu|juta|kebiasaan|catatan|tiap|setiap)\b/i
    .test(message);
}
