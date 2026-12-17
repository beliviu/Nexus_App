# NEXUS — Your Personal Intelligence System

NEXUS is a mobile-first personal productivity workspace built with React, Vite, JavaScript, Tailwind CSS, and Supabase. Core tasks, schedules, habits, and goals use deterministic application logic; Gemini is optional.

## Run locally

```sh
npm install
npm run dev
```

Without both Supabase frontend settings, the app runs in **local demo mode**. Productivity data is saved in this browser only. The Assistant uses clearly labeled deterministic local guidance and does not send a request to an AI service.

## Features

- Home: greeting, daily focus, today's schedule and tasks, progress, a weekly habit tracker, and quick actions.
- Ink Focus (header icon): a full-screen Pomodoro timer. Ink drifts through a glass bowl as the session runs, settles when it is paused or done, and clears during the break. Ink color (emerald, navy, ink black) and an alternative Sun style, where the sun crosses your scenery, are in Settings. Sessions are stored in this browser only. If a phone locks or closes the app, the end alert appears when it is opened again.
- Settings (gear icon): theme, scenery, focus timer, phone reminders, name, password, and sign out.
- Scenery: choose mountain, beach, forest, garden, or rice field in Settings (saved per device). The sky, sun, and moon follow local time; sunrise is fixed at 05:30 and sunset at 18:00.
- Quick capture (button, or Ctrl+J): type or speak one sentence in Indonesian or English and review the tasks, events, expenses, income, and notes it produces. Needs Supabase and Gemini. Voice input uses the browser's speech service.
- What to do now: next event countdown, a suggested task with its reason, deadlines for the next 7 days, and **Plan my day**, which fills free time without using AI.
- Weekly events (up to 16 weeks), with deletion of one occurrence or the whole series.
- Installable app with optional phone reminders (see below).
- Weekly review comparing the last 7 days with the 7 before, with up to three rule-based suggestions computed in the browser.
- Planner (tasks and time blocks), Growth (habits and goals), and an Analytics page.
- Planner calendar with Day and Week views. Click an empty hour to plan a block there; click a block to edit it.
- Knowledge: a sticky-note board in five colors, plus a full editor with pinning and filtering.
- Study free pages: besides normal pages, a course can hold a **Free page**, a blank sheet where you put text, table, callout, checklist and sticky-note blocks anywhere and join them with lines (tables side by side, mind maps). Pan with one finger or the mouse wheel, pinch or Ctrl+wheel to zoom, tap a block twice to type, drag its top strip to move it, drag its corner to resize it, and use the **+** on a selected block to grow a mind map. The paper can follow the theme, be transparent, plain white (HVS) or lined. Free pages keep their blocks in the note's `body`, so search, Summarise, practice questions and the Mind Palace reader work on them like on any note. Existing pages are not changed. Handwriting is planned for later; the page already reserves room for it.
- Finance: a monthly balance card, money in and out, a savings jar, spending pockets by category, and a transaction list (shown in IDR).
- Growth: a habit garden where plants grow with each streak, a 12-week consistency heatmap, and a goal journey trail.
- Calm Productivity design: warm white, muted lavender, and sage, in light and dark themes.
- Search across loaded tasks, schedule, habits, and goals (header button or Ctrl+K).
- In-app reminders for due tasks, blocks starting within an hour, and unfinished habits after 6 PM. These are not push notifications.
- The Assistant can propose new tasks, schedule blocks, habits, and goals. Nothing is saved until you press **Save**.
- Email password reset and deletion of saved Assistant conversations.

## Connect Supabase

1. Create a Supabase project and copy `.env.example` to `.env.local`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the project's API settings. The publishable/anon key is browser-safe when Row Level Security (RLS) is enabled.
3. Apply every file in `supabase/migrations/` in filename order.
4. Apply migrations with the Supabase SQL Editor, or with the Supabase CLI: run `npx supabase link --project-ref <project-ref>`, then `npx supabase db push --remote`.
5. In Supabase Authentication settings, enable email/password sign-in and add your local URL (for example `http://localhost:5173`) and eventual production URL to the redirect/site URL configuration.
6. Restart Vite, create an account, and sign in. Existing productivity records and assistant history are user-scoped by RLS.

Never put a Supabase service-role key or a Gemini API key in `.env.local`, browser code, or any `VITE_` variable.

## Enable Gemini

1. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/).
2. In AI Studio, select a model that is currently available to your API key and has Free Tier quota. Copy its model ID; availability and quotas can change.
3. Install the [Supabase CLI](https://supabase.com/docs/guides/cli), link the project as above, and set secrets from the workspace root:

   ```powershell
   supabase secrets set GEMINI_API_KEY="your-key" GEMINI_MODEL="model-id-from-ai-studio" GEMINI_MAX_OUTPUT_TOKENS="512"
   ```

   `GEMINI_MAX_OUTPUT_TOKENS` is optional (defaults to 512 and is capped at 2048). Models that "think" count that against the limit, so 2048 is safer for them. These are server-side Edge Function secrets, not frontend environment variables. Do not paste the key into chat or commit it.
4. Deploy the authenticated function:

   ```powershell
   supabase functions deploy ai-assistant --project-ref <project-ref>
   ```

5. If deploying to a public site, optionally set `APP_ORIGIN` as an Edge Function secret to that exact site origin. Leave it unset for local development.
6. Refresh NEXUS and send a short test prompt in Assistant. The Gemini response, conversation, and token usage should appear in the signed-in account. If Gemini quota is unavailable, the UI shows an explicit local fallback.

Model ID is configured in the Edge Function secret, not embedded in frontend code. Never use a service-role key in the browser. Review Google's current [Gemini API terms and data-use settings](https://ai.google.dev/gemini-api/terms) before sending personal information.

## Phone reminders

Reminders need a deployed `send-reminders` function, a schedule that calls it, and a web push key pair.

1. Apply the migrations: `npx supabase db push --remote`.
2. Generate a key pair once: `npx web-push generate-vapid-keys`.
3. Set the function secrets. `CRON_SECRET` is any random string of at least 16 characters; `VAPID_SUBJECT` is a `mailto:` address or your site URL.

   ```powershell
   npx supabase secrets set VAPID_PUBLIC_KEY="..." VAPID_PRIVATE_KEY="..." VAPID_SUBJECT="mailto:you@example.com" CRON_SECRET="..."
   npx supabase functions deploy send-reminders
   ```

4. Set `VITE_VAPID_PUBLIC_KEY` to the **public** key in `.env.local` and in the hosting provider, then rebuild or redeploy.
5. In the Supabase SQL Editor, run `docs/reminders-cron.example.sql` after filling in its placeholders. Do not commit the filled-in copy.
6. In the app, open **Settings → Phone reminders** and turn them on. On iPhone, add NEXUS to the Home Screen first.

Reminders arrive within about five minutes of their set time. Signing out turns them off for that device.

**Buttons on notifications.** A "Due tomorrow" reminder for a single task shows **Done** and **Tomorrow** (moves the deadline a day), and
a habit reminder for a single unfinished habit shows **Done today**. They work without opening NEXUS, through the
`reminder-action` function. Deploy it and apply the migrations, then redeploy `send-reminders` and open the app once so the
updated service worker installs:

```sh
npx supabase db push --remote
npx supabase functions deploy reminder-action --no-verify-jwt
npx supabase functions deploy send-reminders
```

The function trusts only a token signed with `CRON_SECRET` that expires after 24 hours and names one task or habit. Reminders about
several tasks or habits have no buttons, so a button can never be ambiguous. Browsers that do not show notification buttons
(for example iOS Safari) still get the plain reminder.

## Telegram assistant

Send a message or voice note to your NEXUS bot on Telegram ("makan siang 25rb", "besok jam 3 meeting") and it is saved, or
ask for `/agenda`, `selesai 2`, or `/batal`. Reminders also arrive there. Connect it in **Settings → Telegram**. Setup,
limits and privacy notes are in [Telegram assistant](docs/TELEGRAM.md).

## What is protected and what is sent

- Productivity tables and AI tables use RLS; records are scoped to the authenticated user.
- Gemini is called only by `supabase/functions/ai-assistant`. The function verifies the user, checks a 50-request-per-user daily limit (shared by chat and quick capture), caps message history and output tokens, and logs usage.
- The server retrieves only a small, relevant subset of open tasks and, when asked, schedules, habits, or goals. It does not send account email, profile, or finance data.
- Assistant conversations are saved in Supabase when the request succeeds. A local fallback is explicitly labeled and is not saved as a Gemini response.
- When AI is down, productivity CRUD and deterministic dashboard recommendations remain available.

See [Database setup](docs/DATABASE.md) and [AI usage and privacy](docs/AI_USAGE.md) for details.
