// Called every few minutes by pg_cron. Signed-in users may also POST
// { "test": true } from the app to send themselves one test notification.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { isPushEndpoint, localParts, type Reminder, safeTimeZone, selectReminders } from "./reminders.ts";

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
  async function deliver(subscription: Subscription, reminder: Reminder) {
    const details = webpush.generateRequestDetails(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify({ title: reminder.title, body: reminder.body, url: reminder.url, tag: reminder.key }),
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

  async function remindUser(userId: string, subscriptions: Subscription[]) {
    const { data: settings, error: settingsError } = await client
      .from("reminder_settings")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (settingsError) throw new Error(settingsError.message);
    if (!settings) return 0;

    const today = localParts(now, safeTimeZone(settings.timezone)).date;
    const results = await Promise.all([
      client.from("tasks").select("title,due_at,completed").eq("user_id", userId).eq("completed", false)
        .gte("due_at", at(-36 * hour)).lte("due_at", at(60 * hour)).limit(200),
      client.from("schedules").select("id,title,starts_at").eq("user_id", userId)
        .gte("starts_at", at(-36 * hour)).lte("starts_at", at(36 * hour)).limit(200),
      client.from("habits").select("id,title").eq("user_id", userId).eq("archived", false).limit(100),
      client.from("habit_logs").select("habit_id,log_date,completed").eq("user_id", userId).eq("log_date", today),
    ]);
    const failed = results.find((result) => result.error);
    if (failed?.error) throw new Error(failed.error.message);
    const [tasks, schedules, habits, habitLogs] = results.map((result) => result.data ?? []);

    let sent = 0;
    for (const reminder of selectReminders(settings, { tasks, schedules, habits, habitLogs } as never, now)) {
      // Claim first, so overlapping runs cannot send the same reminder.
      const { error: claimError } = await client.from("reminder_log").insert({ user_id: userId, key: reminder.key });
      if (claimError) {
        if (claimError.code !== "23505") throw new Error(claimError.message);
        continue;
      }
      const outcomes = await Promise.allSettled(subscriptions.map((item) => deliver(item, reminder)));
      if (outcomes.some((outcome) => outcome.status === "fulfilled" && delivered(outcome.value))) {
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

  let sent = 0;
  let failedUsers = 0;
  for (const [userId, items] of byUser) {
    try {
      sent += await remindUser(userId, items);
    } catch (userError) {
      failedUsers += 1;
      console.error("Reminders failed for one user:", userError instanceof Error ? userError.message : "Unknown error.");
    }
  }

  await client.from("reminder_log").delete().lt("sent_at", at(-30 * 24 * hour));
  return json({ users: byUser.size, sent, failedUsers });
});
