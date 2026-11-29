# NEXUS AI usage and privacy

## Request path

The browser sends a user's message to the authenticated `ai-assistant` Supabase Edge Function. Gemini API credentials and model selection stay in Edge Function secrets. The browser never calls Gemini directly and never receives the API key.

The function:

1. Validates the Supabase access token and request shape.
2. Checks and atomically reserves one of 50 requests per user per database day.
3. Retrieves a bounded subset of the user's open tasks and only retrieves schedules, habits, or goals when the prompt calls for them.
4. Sends at most ten prior messages, the current user message, and relevant context to the configured Gemini model.
5. Limits output tokens (512 by default, configurable up to 2048), saves successful messages, and logs provider token usage when returned. If token counts are absent, it stores an estimate.

Context is intentionally limited: no account email, full profile, finance records, or unrelated modules are included. Users should still avoid sending sensitive personal information and review Google's current Gemini API terms and Free Tier data-use rules.

## Quick capture

Requests with `mode: "capture"` send only the typed or transcribed sentence and the local date. No tasks, schedule, history, notes, or finance records are read, and no conversation is saved. Gemini can propose expenses, income, and notes from the sentence, up to ten proposals per request; nothing is saved until the user confirms. A sentence containing money or private notes is sent to Gemini as written.

The daily allowance is 50 requests per user after migration `20261129000007`. Gemini's own quota still applies.

## Proposals

Gemini can call `propose_task`, `propose_schedule`, `propose_habit`, or `propose_goal` (`supabase/functions/ai-assistant/actions.ts`). It can also call `propose_transaction` and `propose_note`. The function validates up to ten proposals and returns them; it never writes productivity data. The browser saves a proposal only when the user presses **Save**, through the same validation and RLS as manual entry. The Save buttons last for the open chat session; a reloaded conversation keeps a text summary of what was proposed. Editing and deleting existing records is not supported.

## Configure server secrets

Create a key in [Google AI Studio](https://aistudio.google.com/). Choose a model ID currently available to that key and with suitable Free Tier quota. Model availability and quotas change, so the model ID is supplied as configuration rather than hardcoded in the app.

Set the following in Supabase Edge Function secrets:

- `GEMINI_API_KEY` — secret from Google AI Studio.
- `GEMINI_MODEL` — the current model ID from AI Studio.
- `GEMINI_MAX_OUTPUT_TOKENS` — optional; defaults to `512`, capped at `2048`.
- `APP_ORIGIN` — optional production origin for CORS; leave unset while testing locally.

The Supabase runtime provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Do not expose or paste the service-role key or Gemini API key into frontend variables, source files, commits, or chat.

## Failure behavior and monitoring

- No Supabase setup: the Assistant uses a labeled, deterministic local response based on already-loaded local productivity data. It makes no AI request and does not persist chat history.
- Gemini unavailable, misconfigured, or over quota: the app shows the error and a labeled local fallback. Tasks, schedules, habits, goals, and dashboard rules continue to work.
- Successful requests and failed provider requests are recorded in `ai_usage_logs`; the Assistant shows the last 30 days of request and token totals.
- The Edge Function does not retry automatically and does not make background or autonomous calls.

Check `ai_usage_logs` and the Supabase Edge Function logs when diagnosing provider quota or configuration errors.
