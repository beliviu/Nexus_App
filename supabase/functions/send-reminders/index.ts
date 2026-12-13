// Called every few minutes by pg_cron. Signed-in users may also POST
// { "test": true } from the app to send themselves one test notification.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { actionsFor, type ActionClaim, createActionToken, tokenLifetimeMs } from "../_shared/actionToken.ts";
import {
  inQuietHours,
  isDueAt,
  isMoneyCheckDue,
  isPushEndpoint,
  isWeeklyDue,
  localParts,
  type MoneyData,
  type Reminder,
  safeTimeZone,
  selectInsights,
  selectReminders,
  type Settings,
  weeklyReview,
} from "./reminders.ts";

type Subscription = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };

const hour = 60 * 60 * 1000;

// Only the test path is called from a browser; cron ignores these headers.
const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function secretsMatch(left: string, right: string) {
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all(
    [left, right].map(async (value) =>
      new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)))
    ),
  );
  return a.reduce((difference, byte, index) => difference | (byte ^ b[index]), 0) === 0;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);

  const cronSecret = Deno.env.get("CRON_SECRET") ?? "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const subject = Deno.env.get("VAPID_SUBJECT");

  if (cronSecret.length < 16 || !supabaseUrl || !serviceRoleKey || !publicKey || !privateKey || !subject) {
    console.error("Reminder secrets are incomplete. CRON_SECRET needs at least 16 characters.");
    return json({ error: "Reminders are not configured." }, 503);
  }

  const client = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const now = new Date();
  const at = (offset: number) => new Date(now.getTime() + offset).toISOString();

  // Returns the push service's HTTP status, or 0 if it could not be reached.
  async function deliver(subscription: Subscription, reminder: Reminder, buttons?: { token: string; actions: Array<{ action: string; title: string }> }) {
    const details = webpush.generateRequestDetails(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify({
        title: reminder.title,
        body: reminder.body,
        url: reminder.url,
        tag: reminder.key,
        // Buttons on the notification; they call reminder-action with the token.
        ...(buttons ? { actions: buttons.actions, actionToken: buttons.token, actionUrl: `${supabaseUrl}/functions/v1/reminder-action` } : {}),
      }),
      { TTL: 3600, vapidDetails: { subject: subject!, publicKey: publicKey!, privateKey: privateKey! } },
    );
    let response: Response;
    try {
      response = await fetch(details.endpoint, {
        method: details.method,
        headers: details.headers as Record<string, string>,
        body: details.body,
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      console.error("Push service could not be reached.");
      return 0;
    }
    await response.body?.cancel();
    if (response.status === 404 || response.status === 410) {
      await client.from("push_subscriptions").delete().eq("id", subscription.id);
    }
    // 401 or 403 here usually means the VAPID keys do not match the ones
    // the browser subscribed with.
    if (!response.ok) console.error("Push service rejected a reminder with status", response.status);
    return response.status;
  }

  const delivered = (status: number) => status >= 200 && status < 300;

  // The same reminder to a linked WhatsApp number. WhatsApp only allows a
  // free-form message within 24 hours of the user's last message to the bot,
  // so only numbers inside that window are included (see whatsappTargets).
  const whatsappToken = Deno.env.get("WHATSAPP_TOKEN");
  const whatsappPhoneId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  async function sendWhatsApp(waId: string, reminder: Reminder) {
    if (!whatsappToken || !whatsappPhoneId) return false;
    try {
      const response = await fetch(`https://graph.facebook.com/v21.0/${whatsappPhoneId}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${whatsappToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: waId,
          type: "text",
          text: { body: `*${reminder.title}*\n${reminder.body}`, preview_url: false },
        }),
        signal: AbortSignal.timeout(10_000),
      });
      await response.body?.cancel();
      if (!response.ok) console.error("WhatsApp rejected a reminder with status", response.status);
      return response.ok;
    } catch {
      console.error("WhatsApp could not be reached.");
      return false;
    }
  }

  const body = await request.json().catch(() => ({}));
  if (body?.test === true) {
    const token = (request.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: { user }, error: authError } = token
      ? await client.auth.getUser(token)
      : { data: { user: null }, error: null };
    if (authError || !user) return json({ error: "Sign in again to send a test." }, 401);

    // At most one test per user per minute.
    const { error: claimError } = await client.from("reminder_log")
      .insert({ user_id: user.id, key: `test:${now.toISOString().slice(0, 16)}` });
    if (claimError) {
      if (claimError.code === "23505") return json({ error: "Wait a minute before sending another test." }, 429);
      console.error("Could not record a test:", claimError.message);
      return json({ error: "Database error." }, 500);
    }

    const { data: devices, error: devicesError } = await client
      .from("push_subscriptions")
      .select("id,user_id,endpoint,p256dh,auth")
      .eq("user_id", user.id)
      .limit(20);
    if (devicesError) return json({ error: "Database error." }, 500);
    const targets = (devices as Subscription[]).filter((item) => isPushEndpoint(item.endpoint));
    if (!targets.length) return json({ devices: 0, delivered: 0, statuses: [] });

    const statuses = await Promise.all(targets.map((item) => deliver(item, {
      key: "test",
      title: "NEXUS reminders work",
      body: "This device will get your reminders.",
      url: "/settings#reminders",
    })));
    return json({ devices: targets.length, delivered: statuses.filter(delivered).length, statuses });
  }

  if (!await secretsMatch(request.headers.get("x-cron-secret") ?? "", cronSecret)) {
    return json({ error: "Unauthorized." }, 401);
  }

  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const shiftDate = (date: string, days: number) => {
    const value = new Date(`${date}T12:00:00Z`);
    value.setUTCDate(value.getUTCDate() + days);
    return value.toISOString().slice(0, 10);
  };

  // Balance and spending for the money alert; read once a day at most.
  async function loadMoney(userId: string, localDate: string): Promise<MoneyData> {
    const month = localDate.slice(0, 7);
    const lastMonth = shiftDate(`${month}-01`, -1).slice(0, 7);
    const sameDay = `${lastMonth}-${localDate.slice(8)}`;
    const [earlier, recent] = await Promise.all([
      client.from("finance_transactions").select("kind,amount").eq("user_id", userId)
        .lt("occurred_on", `${month}-01`).limit(20000),
      client.from("finance_transactions").select("kind,amount,category,occurred_on").eq("user_id", userId)
        .gte("occurred_on", `${lastMonth}-01`).limit(2000),
    ]);
    const failure = earlier.error ?? recent.error;
    if (failure) throw new Error(failure.message);
    const signed = (item: { kind: string; amount: number }) => (item.kind === "income" ? 1 : -1) * Number(item.amount);
    const rows = recent.data ?? [];
    const thisMonth = rows.filter((item) => item.occurred_on.startsWith(month));
    const expenses = thisMonth.filter((item) => item.kind === "expense");
    const byCategory = new Map<string, number>();
    expenses.forEach((item) => byCategory.set(item.category, (byCategory.get(item.category) ?? 0) + Number(item.amount)));
    return {
      month,
      balance: sum((earlier.data ?? []).map(signed)) + sum(thisMonth.map(signed)),
      spent: sum(expenses.map((item) => Number(item.amount))),
      spentSameDaysLastMonth: sum(rows
        .filter((item) => item.kind === "expense" && item.occurred_on.startsWith(lastMonth) && item.occurred_on <= sameDay)
        .map((item) => Number(item.amount))),
      topCategory: [...byCategory.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] ?? null,
    };
  }

  // The last seven days against the seven before, for the weekly review.
  async function loadWeek(userId: string, localDate: string) {
    const weekStart = shiftDate(localDate, -6);
    const [tasks, habits, logs, spending] = await Promise.all([
      client.from("tasks").select("completed_at").eq("user_id", userId).eq("completed", true)
        .gte("completed_at", at(-14 * 24 * hour)).limit(2000),
      client.from("habits").select("id").eq("user_id", userId).eq("archived", false).limit(100),
      client.from("habit_logs").select("habit_id,log_date").eq("user_id", userId).eq("completed", true)
        .gte("log_date", weekStart).lte("log_date", localDate).limit(2000),
      client.from("finance_transactions").select("amount,occurred_on").eq("user_id", userId).eq("kind", "expense")
        .gte("occurred_on", shiftDate(localDate, -13)).lte("occurred_on", localDate).limit(2000),
    ]);
    const failure = tasks.error ?? habits.error ?? logs.error ?? spending.error;
    if (failure) throw new Error(failure.message);
    const weekAgo = now.getTime() - 7 * 24 * hour;
    const doneTimes = (tasks.data ?? []).map((item) => Date.parse(item.completed_at));
    const habitIds = new Set((habits.data ?? []).map((item) => item.id));
    const checkIns = new Set((logs.data ?? [])
      .filter((item) => habitIds.has(item.habit_id))
      .map((item) => `${item.habit_id}:${item.log_date}`)).size;
    const expenses = spending.data ?? [];
    return {
      tasksDone: doneTimes.filter((time) => time >= weekAgo).length,
      tasksDoneBefore: doneTimes.filter((time) => time < weekAgo).length,
      habitRate: habitIds.size ? Math.round((checkIns / (habitIds.size * 7)) * 100) : null,
      spent: sum(expenses.filter((item) => item.occurred_on >= weekStart).map((item) => Number(item.amount))),
      spentBefore: sum(expenses.filter((item) => item.occurred_on < weekStart).map((item) => Number(item.amount))),
    };
  }

  // Insights that may go out now: not sent before and within the user's
  // daily limit. Conflicts come before money. Quiet hours are checked first.
  async function allowedInsights(userId: string, settings: Settings, candidates: Reminder[]) {
    if (!candidates.length) return [];
    const [already, recent] = await Promise.all([
      client.from("reminder_log").select("key").eq("user_id", userId).in("key", candidates.map((item) => item.key)),
      client.from("reminder_log").select("key", { count: "exact", head: true }).eq("user_id", userId)
        .like("key", "insight:%").gte("sent_at", at(-24 * hour)),
    ]);
    const failure = already.error ?? recent.error;
    if (failure) throw new Error(failure.message);
    const sent = new Set((already.data ?? []).map((item) => item.key));
    const room = Math.max(0, (settings.insight_limit ?? 3) - (recent.count ?? 0));
    return candidates.filter((item) => !sent.has(item.key)).slice(0, room);
  }

  // The token the buttons of one reminder carry (see _shared/actionToken.ts).
  async function buttonsFor(userId: string, reminder: Reminder) {
    if (!reminder.act) return undefined;
    const x = now.getTime() + tokenLifetimeMs;
    const claim: ActionClaim = reminder.act.kind === "task"
      ? { k: "task", u: userId, i: reminder.act.id, due: reminder.act.due, x }
      : { k: "habit", u: userId, i: reminder.act.id, date: reminder.act.date, x };
    return { token: await createActionToken(claim, cronSecret), actions: actionsFor(claim.k) };
  }

  async function remindUser(userId: string, subscriptions: Subscription[], waId?: string) {
    const { data: settings, error: settingsError } = await client
      .from("reminder_settings")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (settingsError) throw new Error(settingsError.message);
    if (!settings) return 0;

    const today = localParts(now, safeTimeZone(settings.timezone)).date;
    const results = await Promise.all([
      client.from("tasks").select("id,title,due_at,completed").eq("user_id", userId).eq("completed", false)
        .gte("due_at", at(-36 * hour)).lte("due_at", at(60 * hour)).limit(200),
      client.from("schedules").select("id,title,starts_at,ends_at").eq("user_id", userId)
        .gte("starts_at", at(-36 * hour)).lte("starts_at", at(36 * hour)).limit(200),
      client.from("habits").select("id,title").eq("user_id", userId).eq("archived", false).limit(100),
      client.from("habit_logs").select("habit_id,log_date,completed").eq("user_id", userId).eq("log_date", today),
    ]);
    const failed = results.find((result) => result.error);
    if (failed?.error) throw new Error(failed.error.message);
    const [tasks, schedules, habits, habitLogs] = results.map((result) => result.data ?? []);

    const local = localParts(now, safeTimeZone(settings.timezone));
    let overdueCount = 0;
    if (settings.morning_enabled && isDueAt(local.minutes, settings.morning_time)) {
      const { count, error: overdueError } = await client.from("tasks").select("id", { count: "exact", head: true })
        .eq("user_id", userId).eq("completed", false).lt("due_at", now.toISOString());
      if (overdueError) throw new Error(overdueError.message);
      overdueCount = count ?? 0;
    }

    const due = selectReminders(settings, { tasks, schedules, habits, habitLogs, overdueCount } as never, now);
    if (isWeeklyDue(settings, now)) due.push(weeklyReview(settings, await loadWeek(userId, local.date), now));
    if (!inQuietHours(local.minutes, settings.quiet_start, settings.quiet_end)) {
      const money = isMoneyCheckDue(settings, now) ? await loadMoney(userId, local.date) : null;
      due.push(...await allowedInsights(userId, settings, selectInsights(settings, { schedules } as never, money, now)));
    }

    let sent = 0;
    for (const reminder of due) {
      // Claim first, so overlapping runs cannot send the same reminder.
      const { error: claimError } = await client.from("reminder_log").insert({ user_id: userId, key: reminder.key });
      if (claimError) {
        if (claimError.code !== "23505") throw new Error(claimError.message);
        continue;
      }
      const buttons = await buttonsFor(userId, reminder);
      const outcomes = await Promise.allSettled(subscriptions.map((item) => deliver(item, reminder, buttons)));
      const viaWhatsApp = waId ? await sendWhatsApp(waId, reminder) : false;
      if (viaWhatsApp || outcomes.some((outcome) => outcome.status === "fulfilled" && delivered(outcome.value))) {
        sent += 1;
      } else {
        // Nothing arrived anywhere, so allow the next run to try again.
        await client.from("reminder_log").delete().eq("user_id", userId).eq("key", reminder.key);
      }
    }
    return sent;
  }

  const { data: subscriptions, error } = await client
    .from("push_subscriptions")
    .select("id,user_id,endpoint,p256dh,auth")
    .limit(1000);
  if (error) {
    console.error("Could not load push subscriptions:", error.message);
    return json({ error: "Database error." }, 500);
  }

  const byUser = new Map<string, Subscription[]>();
  (subscriptions as Subscription[]).filter((item) => isPushEndpoint(item.endpoint)).forEach((item) => {
    byUser.set(item.user_id, [...(byUser.get(item.user_id) ?? []), item]);
  });

  // Linked WhatsApp numbers still inside the 24 hour reply window. A user with
  // no push device is reminded on WhatsApp alone.
  const whatsappTargets = new Map<string, string>();
  if (whatsappToken && whatsappPhoneId) {
    const { data: links, error: linksError } = await client
      .from("chat_links")
      .select("user_id,wa_id")
      .gte("last_inbound_at", at(-23 * hour))
      .limit(1000);
    // A database without the WhatsApp migration simply has no links.
    if (linksError) console.error("Could not load WhatsApp links:", linksError.message);
    (links ?? []).forEach((link: { user_id: string; wa_id: string }) => {
      whatsappTargets.set(link.user_id, link.wa_id);
      if (!byUser.has(link.user_id)) byUser.set(link.user_id, []);
    });
  }

  let sent = 0;
  let failedUsers = 0;
  for (const [userId, items] of byUser) {
    try {
      sent += await remindUser(userId, items, whatsappTargets.get(userId));
    } catch (userError) {
      failedUsers += 1;
      console.error("Reminders failed for one user:", userError instanceof Error ? userError.message : "Unknown error.");
    }
  }

  await client.from("reminder_log").delete().lt("sent_at", at(-30 * 24 * hour));
  return json({ users: byUser.size, sent, failedUsers });
});
