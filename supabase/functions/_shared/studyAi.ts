// What the Study AI functions share: sign-in check, the daily allowance, one
// Gemini call that answers in JSON, and closing the usage log.
//
// Study data is read with the caller's own session, so row-level security
// decides what is visible. The service role is used only for the usage log.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { quotaErrorCode } from "./quota.ts";

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const modelPattern = /^[A-Za-z0-9._-]{1,100}$/;

export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

export const failure = (code: string, message: string, status: number) =>
  jsonResponse({ error: { code, message } }, status);

export type StudyRequest = {
  body: Record<string, unknown>;
  userId: string;
  userClient: SupabaseClient;
  admin: SupabaseClient;
  apiKey: string;
  model: string;
};

// Returns the checked request, or the Response to send back instead.
export async function openStudyRequest(request: Request): Promise<StudyRequest | Response> {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return failure("method_not_allowed", "Use POST.", 405);

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return failure("unauthorized", "Sign in before using NEXUS Core.", 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  // Study may use its own, stronger model; chat keeps GEMINI_MODEL.
  const model = Deno.env.get("STUDY_MODEL")?.trim() || Deno.env.get("GEMINI_MODEL")?.trim();
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return failure("server_configuration", "The NEXUS Core backend is not configured yet.", 503);
  }
  if (!apiKey || !model || !modelPattern.test(model)) {
    return failure("provider_configuration", "Gemini is not configured on the server yet.", 503);
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return failure("invalid_json", "The request body must be a JSON object.", 400);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: { user }, error } = await userClient.auth.getUser(authorization.slice("Bearer ".length));
  if (error || !user) return failure("unauthorized", "Your session is invalid or expired. Sign in again.", 401);

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
  return { body: body as Record<string, unknown>, userId: user.id, userClient, admin, apiKey, model };
}

type Generation = {
  instruction: string;
  prompt: string;
  schema: unknown;
  maxOutputTokens: number;
  // Turns the parsed answer into the reply body, or null when it holds nothing.
  build: (parsed: unknown) => Record<string, unknown> | null;
  emptyMessage: string;
};

const timeoutMs = 120_000;

// Reserves one request of the daily allowance, asks Gemini and records the result.
export async function generate(study: StudyRequest, job: Generation) {
  const { data, error } = await study.userClient.rpc("reserve_ai_request");
  const reservation = Array.isArray(data) ? data[0] : data;
  if (error || !reservation) {
    console.error("Could not reserve AI request:", error?.message);
    return failure("usage_limit_unavailable", "Could not verify the AI usage limit. Try again shortly.", 503);
  }
  if (!reservation.allowed) {
    return failure("daily_limit_reached", `Daily AI limit reached (${reservation.daily_limit} requests).`, 429);
  }

  const close = async (updates: Record<string, unknown>) => {
    const { error: logError } = await study.admin.from("ai_usage_logs").update(updates)
      .eq("id", reservation.request_id).eq("user_id", study.userId);
    if (logError) console.error("Could not update AI usage log:", logError.message);
  };
  const fail = async (code: string, message: string, status: number, logCode = code) => {
    await close({ status: "failed", error_code: logCode });
    return failure(code, message, status);
  };

  try {
    const ask = () =>
      fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(study.model)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": study.apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: job.instruction }] },
            contents: [{ role: "user", parts: [{ text: job.prompt }] }],
            generationConfig: {
              maxOutputTokens: job.maxOutputTokens,
              temperature: 0.2,
              responseMimeType: "application/json",
              responseSchema: job.schema,
            },
          }),
          signal: AbortSignal.timeout(timeoutMs),
        },
      );
    let response = await ask();
    // Gemini is now and then briefly overloaded; one more try usually passes.
    if (response.status === 500 || response.status === 503) {
      await response.body?.cancel();
      await new Promise((resolve) => setTimeout(resolve, 2000));
      response = await ask();
    }
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      console.error("Gemini request failed:", response.status, payload?.error?.message ?? "No error message.");
      if (response.status === 429) {
        return await fail("provider_quota_exceeded", "Gemini's available quota is exhausted right now.", 429, quotaErrorCode(payload));
      }
      return response.status === 404
        ? await fail("provider_model_unavailable", "The configured Gemini model is unavailable. Check the server's model setting.", 502)
        : await fail("provider_request_failed", "Gemini could not complete this request. Try again later.", 502);
    }

    const candidate = payload?.candidates?.[0];
    const answer = (candidate?.content?.parts ?? [])
      .map((part: { text?: string; thought?: boolean }) => part.thought ? "" : part.text ?? "")
      .join("");
    let parsed: unknown;
    try {
      parsed = JSON.parse(answer);
    } catch {
      console.error("Gemini returned unreadable JSON:", candidate?.finishReason);
      return await fail("unreadable_response", "NEXUS Core's answer came back incomplete. Try again with less text.", 502);
    }
    const reply = job.build(parsed);
    if (!reply) return await fail("empty_answer", job.emptyMessage, 502);

    const usage = payload?.usageMetadata;
    const counted = Number.isInteger(usage?.promptTokenCount) && Number.isInteger(usage?.candidatesTokenCount);
    await close({
      status: "succeeded",
      input_tokens: counted ? usage.promptTokenCount : Math.ceil(job.prompt.length / 4),
      // Thinking tokens count against the quota too.
      output_tokens: counted ? usage.candidatesTokenCount + (usage.thoughtsTokenCount ?? 0) : Math.ceil(answer.length / 4),
      estimated_tokens: !counted,
    });
    return jsonResponse({ ...reply, usage: { usedToday: reservation.used_today, dailyLimit: reservation.daily_limit } });
  } catch (requestError) {
    console.error("Study AI request failed:", requestError instanceof Error ? `${requestError.name}: ${requestError.message}` : "Unknown error.");
    return await fail("provider_unavailable", "Gemini could not be reached in time. Your data is unchanged.", 504);
  }
}
