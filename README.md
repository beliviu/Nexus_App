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
- Planner (tasks and time blocks), Growth (habits and goals), and an Analytics page.
- Planner calendar with Day and Week views. Click an empty hour to plan a block there; click a block to edit it.
- Knowledge: a sticky-note board in five colors, plus a full editor with pinning and filtering.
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

## What is protected and what is sent

- Productivity tables and AI tables use RLS; records are scoped to the authenticated user.
- Gemini is called only by `supabase/functions/ai-assistant`. The function verifies the user, checks a 20-request-per-user daily limit, caps message history and output tokens, and logs usage.
- The server retrieves only a small, relevant subset of open tasks and, when asked, schedules, habits, or goals. It does not send account email, profile, or finance data.
- Assistant conversations are saved in Supabase when the request succeeds. A local fallback is explicitly labeled and is not saved as a Gemini response.
- When AI is down, productivity CRUD and deterministic dashboard recommendations remain available.

See [Database setup](docs/DATABASE.md) and [AI usage and privacy](docs/AI_USAGE.md) for details.
