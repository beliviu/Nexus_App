// Runs a button pressed on a push notification ("Done", "Tomorrow"). The
// service worker has no login, so the request carries the signed token that
// send-reminders put in the notification (see _shared/actionToken.ts). The
// token names one user, one record and one expiry, and nothing else is read
// from the request.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isKnownAction, readActionToken } from "../_shared/actionToken.ts";

// The service worker calls from the app's origin; the token is the credential.
const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);

  const secret = Deno.env.get("CRON_SECRET") ?? "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (secret.length < 16 || !supabaseUrl || !serviceRoleKey) return json({ error: "Not configured." }, 503);

  // Sent as text/plain so the browser makes no preflight request.
  let body: { token?: unknown; action?: unknown };
  try {
    body = JSON.parse(await request.text());
  } catch {
    return json({ error: "Bad request." }, 400);
  }
  const claim = await readActionToken(body.token, secret);
  if (!claim) return json({ error: "Tombolnya sudah kedaluwarsa. Buka NEXUS aja." }, 401);
  if (!isKnownAction(claim.k, body.action)) return json({ error: "Unknown action." }, 400);

  const client = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });

  if (claim.k === "task") {
    // Both actions are repeatable: "tomorrow" moves from the original due time
    // in the token, so pressing it twice does not move the task two days.
    const changes = body.action === "done"
      ? { completed: true }
      : { due_at: new Date(Date.parse(claim.due) + 24 * 60 * 60 * 1000).toISOString() };
    const { data, error } = await client.from("tasks").update(changes)
      .eq("id", claim.i).eq("user_id", claim.u).eq("completed", false).select("title");
    if (error) {
      console.error("Could not update a task:", error.message);
      return json({ error: "Database error." }, 500);
    }
    if (!data?.length) return json({ ok: true, text: "Tugas itu sudah selesai atau sudah dihapus." });
    return json({ ok: true, text: body.action === "done" ? `Selesai: ${data[0].title}` : `Diundur sehari: ${data[0].title}` });
  }

  const { data: habit, error: habitError } = await client.from("habits").select("title,target_value")
    .eq("id", claim.i).eq("user_id", claim.u).eq("archived", false).maybeSingle();
  if (habitError) {
    console.error("Could not read a habit:", habitError.message);
    return json({ error: "Database error." }, 500);
  }
  if (!habit) return json({ ok: true, text: "Habit itu sudah tidak ada." });
  const { error } = await client.from("habit_logs").upsert(
    { user_id: claim.u, habit_id: claim.i, log_date: claim.date, value: habit.target_value, completed: true },
    { onConflict: "habit_id,log_date" },
  );
  if (error) {
    console.error("Could not log a habit:", error.message);
    return json({ error: "Database error." }, 500);
  }
  return json({ ok: true, text: `Dicentang: ${habit.title}` });
});
