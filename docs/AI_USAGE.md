# NEXUS AI usage and privacy

## Request path

The browser sends a user's message to the authenticated `ai-assistant` Supabase Edge Function. Gemini API credentials and model selection stay in Edge Function secrets. The browser never calls Gemini directly and never receives the API key.

The function:

1. Validates the Supabase access token and request shape.
2. Checks and atomically reserves one of 50 requests per user per database day.
3. Retrieves a bounded subset of the user's data, limited to the modules the user shares in NEXUS Core (see below) and to what the question or its `focus` calls for.
4. Sends at most ten prior messages, the current user message, and relevant context to the configured Gemini model.
5. Limits output tokens (512 by default, configurable up to 2048; conversations get at least 1024 so cards fit), saves successful messages, and logs provider token usage when returned. If token counts are absent, it stores an estimate.

Context is intentionally limited: no account email or profile is included, and nothing from a module the user has not shared. Saved memories are opt-in and limited to five relevant entries per request. Users should still avoid sending sensitive personal information and review Google's current Gemini API terms and Free Tier data-use rules.

## Shared modules and focus

The NEXUS Core page (the Assistant) has a toggle for each module: Planner, Growth, Finance, Knowledge, and Memory. The choice is stored on the device (`localStorage` key `nexus-core-modules`) and sent with every request as `modules`; the function reads nothing outside that list. Planner and Growth start shared, matching what the assistant read before; Finance, Knowledge, and Memory start private. A request from an older app without `modules` is treated as Planner and Growth only.

What is read from a shared module:

- **Planner:** up to five relevant open tasks; the next seven days of schedule when the question mentions time or a goal, or comes from Planner or Home.
- **Growth:** habits with today's progress and active goals, when the question mentions habits or goals or comes from Growth or Analytics.
- **Finance:** when the question mentions money or comes from Finance, a summary computed by the function: balance, amount carried over from earlier months, this month's income and spending, spending on the same days last month, spending by category, and the latest ten transactions of the month (category, amount, date, and the first 80 characters of the note). A goal question also reads Finance, but includes only the explicitly linked totals for that goal. The model is told to quote figures, not compute them.
- **Knowledge:** the open note (first 5,000 characters) when the question is about a specific note (`noteId`), otherwise excerpts of up to five notes that match the question's words, including when asking about a goal.
- **Memory:** when shared, up to five relevant profile, project, or experience entries (up to 1,000 characters each) are available for personalization. The Memory section on the Core page lets the user inspect, edit, and delete entries. NEXUS never saves conversation details silently: an explicit "remember this" request creates a proposal, and the user must confirm it. Memories are structured summaries, not raw conversation history.

The Core also calculates a local adaptive habit suggestion without an AI call. It considers a habit only after it is at least 28 days old and has at least ten positive progress logs in the last 28 days. If the median recorded amount is below 70% of the current target, it offers a review based on that measured median. Following the suggestion sends a grounded request to the Assistant; any target change is a preview and still requires user approval.

The Assistant uses one lightweight request router rather than activating multiple AI agents. It selects only the proposal/report tools that match the request. Hypothetical scenario requests can use up to 28 days of shared Planner context plus shared Growth, Finance, Knowledge, and Memory context; these remain bounded to summaries/relevant records and one Gemini request. The model must call out missing assumptions and cannot apply scenario changes.

Records in Planner, Growth, Finance, and Knowledge can be linked manually to a goal. When a question names a goal, NEXUS Core checks the shared modules and includes matching linked records with date/progress evidence; if none are found, it says so rather than guessing. It does not infer a relationship from similar titles. The goal-link source card lists which modules were checked.

`focus` (`home`, `planner`, `growth`, `finance`, `knowledge`, `memory`, `analytics`) names the part of the app a question comes from. The NEXUS Companion (the orb in the corner of every page except NEXUS Core) sends the focus of the page it was opened on, and in Knowledge's Notes view the open note's id. It starts a fresh conversation, which is saved like any other and can be continued in NEXUS Core. If a question needs a module that is not shared, the context says so (`notShared`) and the reply tells the user where to share it; the app also asks before sending such a question from a command or insight.

The **Daily review** quick command asks for a read-only summary across shared Planner, Growth, and Finance data, and uses Memory only if the user has shared it. It requests a short overview, at most one risk, and up to three next steps, with source modules and time periods. Only shared modules are read; unavailable or unshared data must not be guessed. Knowledge notes are not included in this general review; ask about a specific note or topic to use Knowledge context. The command does not create or save records.

## Quick capture

Requests with `mode: "capture"` send only the typed or transcribed sentence and the local date. No tasks, schedule, history, notes, or finance records are read, and no conversation is saved. Gemini can propose expenses, income, and notes from the sentence, up to ten proposals per request; nothing is saved until the user confirms. A sentence containing money or private notes is sent to Gemini as written.

The daily allowance is 50 requests per user after migration `20261129000007`. Gemini's own quota still applies.

## Proposals and controlled actions

Gemini can call `propose_task`, `propose_schedule`, `propose_habit`, or `propose_goal` (`supabase/functions/ai-assistant/actions.ts`). It can also call `propose_transaction`, `propose_note`, and `propose_memory`. The function validates up to ten proposals and returns them; it never writes the underlying records. The browser saves a create proposal only when the user presses **Save**, through the same validation and RLS as manual entry. Memory proposals are for explicit remember requests only.

For an explicit request to change or delete an existing item, the function supplies a small list of matching records from shared modules. Gemini can only propose an update/delete for an id in that list. Each card previews the affected fields; delete requires a second confirmation. Updates and deletes run through the authenticated repository, owner RLS, validation, and an `updated_at` compare-and-set. If the record changed after the preview, the operation fails and asks the user to prepare a fresh proposal. Multi-record requests produce separate cards and require approval per item; they are not an atomic batch. Proposals can be edited where applicable and are kept with the conversation.

## Reply cards

In a conversation Gemini can also call `show_analysis`, `show_finance_report`, `show_habit_report`, and `raise_alert` (`supabase/functions/ai-assistant/blocks.ts`). These only choose which cards to show. Figures on the finance and habit cards come from the summary the function computed, never from the model's arguments, and a report card is dropped when its data was not read. Every reply with personal context also gets a `sources` card listing what was read, such as "8 open tasks · Finance summary for 2026-12".

Cards and proposals are saved in `ai_messages.blocks` (migration `20261201000011`), so they survive a reload. Users cannot write messages; the `set_ai_proposal_status` function lets them resolve one of their own pending proposals as saved, dismissed, or applied. The app shows a pending proposal as expired once its time has passed or it is a week old; editing it makes it usable again. An edited proposal is saved through the same validation as manual entry.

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
- `GEMINI_MAX_OUTPUT_TOKENS` — optional; defaults to `512`, capped at `8192`. Chats always get at least 2048 tokens and create or planning requests at least 4096, because thinking tokens count against the limit. The function also keeps Gemini 2.5 and 3 thinking small. One reply can propose up to 30 cards.
- `APP_ORIGIN` — optional production origin for CORS; leave unset while testing locally.

The Supabase runtime provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Do not expose or paste the service-role key or Gemini API key into frontend variables, source files, commits, or chat.

## Failure behavior and monitoring

- No Supabase setup: the Assistant uses a labeled, deterministic local response based on already-loaded local productivity data. It makes no AI request and does not persist chat history.
- Gemini unavailable, misconfigured, or over quota: the app shows the error and a labeled local fallback. Tasks, schedules, habits, goals, and dashboard rules continue to work.
- Successful requests and failed provider requests are recorded in `ai_usage_logs`; the Assistant shows the last 30 days of request and token totals.
- The Edge Function does not retry automatically and does not make background or autonomous calls.

Check `ai_usage_logs` and the Supabase Edge Function logs when diagnosing provider quota or configuration errors.

## When the model fails, and looking records up

The assistant and the Telegram bot share `supabase/functions/_shared/gemini.ts`:

- A server error is tried once more. If the main model still cannot answer (quota, unavailable, timeout, empty
  reply), the whole turn moves to `gemini-3.8-flash`. The optional secret `GEMINI_FALLBACK_MODEL` changes it.
- In a conversation the model can call `search_records` (`ai-assistant/lookup.ts`) to read past days, older
  months or one record, only for the modules shared with Core. A message may therefore cost up to three Gemini
  requests (six if the backup model takes over), while counting as one against the app's daily limit.

## The weekly review on Telegram

On the user's weekly review day and time, `send-reminders` asks Gemini to write the review in a few lines for
Telegram (`send-reminders/weeklyStory.ts`). It uses `gemini-3.8-flash` first (the optional secret
`GEMINI_WEEKLY_MODEL` changes it) and `GEMINI_MODEL` as the backup, sends only the modules shared with Core,
and counts as one request against the daily limit. If anything fails, the plain numbers go out instead. Push
notifications always carry the short numbers.
