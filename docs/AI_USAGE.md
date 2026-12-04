# NEXUS AI usage and privacy

## Request path

The browser sends a user's message to the authenticated `ai-assistant` Supabase Edge Function. Gemini API credentials and model selection stay in Edge Function secrets. The browser never calls Gemini directly and never receives the API key.

The function:

1. Validates the Supabase access token and request shape.
2. Checks and atomically reserves one of 50 requests per user per database day.
3. Retrieves a bounded subset of the user's data, limited to the modules the user shares in NEXUS Core (see below) and to what the question or its `focus` calls for.
4. Sends at most ten prior messages, the current user message, and relevant context to the configured Gemini model.
5. Limits output tokens (512 by default, configurable up to 2048; conversations get at least 1024 so cards fit), saves successful messages, and logs provider token usage when returned. If token counts are absent, it stores an estimate.

Context is intentionally limited: no account email or profile is included, and nothing from a module the user has not shared. Users should still avoid sending sensitive personal information and review Google's current Gemini API terms and Free Tier data-use rules.

## Shared modules and focus

The NEXUS Core page (the Assistant) has a toggle for each module: Planner, Growth, Finance, and Knowledge. The choice is stored on the device (`localStorage` key `nexus-core-modules`) and sent with every request as `modules`; the function reads nothing outside that list. Planner and Growth start shared, matching what the assistant read before; Finance and Knowledge start private. A request from an older app without `modules` is treated as Planner and Growth only.

What is read from a shared module:

- **Planner:** up to five relevant open tasks; the next seven days of schedule when the question mentions time or comes from Planner or Home.
- **Growth:** habits with today's progress and active goals, when the question mentions them or comes from Growth or Analytics.
- **Finance:** when the question mentions money or comes from Finance, a summary computed by the function: balance, amount carried over from earlier months, this month's income and spending, spending on the same days last month, spending by category, and the latest ten transactions of the month (category, amount, date, and the first 80 characters of the note). The model is told to quote these figures, not compute them.
- **Knowledge:** the open note (first 5,000 characters) when the question is about a specific note (`noteId`), otherwise excerpts of up to five notes that match the question's words.

`focus` (`home`, `planner`, `growth`, `finance`, `knowledge`, `analytics`) names the part of the app a question comes from. The NEXUS Companion (the orb in the corner of every page except NEXUS Core) sends the focus of the page it was opened on, and in Knowledge's Notes view the open note's id. It starts a fresh conversation, which is saved like any other and can be continued in NEXUS Core. If a question needs a module that is not shared, the context says so (`notShared`) and the reply tells the user where to share it; the app also asks before sending such a question from a command or insight.

## Quick capture

Requests with `mode: "capture"` send only the typed or transcribed sentence and the local date. No tasks, schedule, history, notes, or finance records are read, and no conversation is saved. Gemini can propose expenses, income, and notes from the sentence, up to ten proposals per request; nothing is saved until the user confirms. A sentence containing money or private notes is sent to Gemini as written.

The daily allowance is 50 requests per user after migration `20261129000007`. Gemini's own quota still applies.

## Proposals

Gemini can call `propose_task`, `propose_schedule`, `propose_habit`, or `propose_goal` (`supabase/functions/ai-assistant/actions.ts`). It can also call `propose_transaction` and `propose_note`. The function validates up to ten proposals and returns them; it never writes productivity data. The browser saves a proposal only when the user presses **Save**, through the same validation and RLS as manual entry. Proposals can be edited before saving and are kept with the conversation (see Reply cards). Editing and deleting existing records is not supported.

## Reply cards

In a conversation Gemini can also call `show_analysis`, `show_finance_report`, `show_habit_report`, and `raise_alert` (`supabase/functions/ai-assistant/blocks.ts`). These only choose which cards to show. Figures on the finance and habit cards come from the summary the function computed, never from the model's arguments, and a report card is dropped when its data was not read. Every reply with personal context also gets a `sources` card listing what was read, such as "8 open tasks · Finance summary for 2026-12".

Cards and proposals are saved in `ai_messages.blocks` (migration `20261201000011`), so they survive a reload. Users cannot write messages; the `set_ai_proposal_status` function lets them move one of their own pending proposals to saved or dismissed, once. The app shows a pending proposal as expired once its time has passed or it is a week old; editing it makes it usable again. An edited proposal is saved through the same validation as manual entry.

## Study: tree drafts and summaries

Two functions send Study note text to Gemini, only when the user presses a button, and write nothing to Study tables. Both read notes with the user's own session and count toward the daily allowance.

- `study-tree`: one course or one chapter, up to 200 notes and 200,000 characters shared fairly between them; returns a draft of up to 60 concepts.
- `study-summary`: one note (at least 200 characters); returns an overview, key points and key terms, which the app adds to the top of the note only on Save.

`STUDY_MODEL` (optional secret) selects the model for these two; without it they use `GEMINI_MODEL`.

## Usage view

The app shows its own allowance (50 requests per UTC day, so it resets at 07:00 WIB) and requests and tokens per day from `ai_usage_logs`. Gemini's own quota is per Google project and cannot be queried; the app only reports a refusal that happened. A 429 is logged as `provider_quota_exceeded_day`, `_minute` or without suffix, and daily quotas reset at midnight Pacific time.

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
