# NEXUS database

## Setup

Apply migrations in filename order from the Supabase SQL Editor or with `supabase db push --remote`:

1. `20261129000000_initial_productivity.sql` creates profiles, goals, tasks, schedules, habits, and habit logs.
2. `20261129000001_ai_assistant.sql` creates assistant conversations, messages, usage logs, and the atomic per-user daily request reservation.
3. `20261129000002_service_role_grants.sql` lets the Edge Function read productivity tables.
4. `20261129000003_conversation_delete.sql` lets users delete their own conversations. Messages cascade; usage logs remain.
5. `20261129000004_task_completed_at.sql` adds `tasks.completed_at`, maintained by a trigger. Tasks completed earlier are backfilled from `updated_at`, so those dates are estimates.

6. `20261129000005_knowledge_finance.sql` adds `notes` and `finance_transactions`, each with RLS limited to the owner. Migration 16 later grants the Edge Function read access so it can honor the user's per-request module-sharing choice.

7. `20261129000006_note_colors.sql` adds a sticky-note `color` to `notes` (yellow, pink, blue, green, or lavender; default yellow). Until it is applied, notes still save, but choosing a color fails.

8. `20261129000007_capture_recurring.sql` adds `schedules.series_id` for weekly events and raises the daily AI allowance to 50.
9. `20261129000008_push_reminders.sql` adds `push_subscriptions`, `reminder_settings`, and `reminder_log`. Devices are registered through `claim_push_subscription`; only the Edge Function can use the log.
10. `20261201000009_note_board_positions.sql` adds `board_x` and `board_y` to `notes` for the Knowledge board. The board was replaced by the Knowledge galaxy on 2026-12-14, which places stars itself; the columns stay but nothing writes them.
11. `20261201000010_board_components.sql` adds `kind`, `mark`, `image_path`, and `details` to `notes`, and the private `note-images` Storage bucket with per-user folder policies.
12. `20261201000011_assistant_blocks.sql` adds `ai_messages.blocks` for NEXUS Core reply cards and the `set_ai_proposal_status` function, which moves one of a user's own pending proposals to saved or dismissed.
13. `20261201000012_proactive_insights.sql` adds NEXUS Core insight settings to `reminder_settings`: conflict and money alerts, the weekly review day and time, a daily alert limit, and quiet hours. `send-reminders` works these out from the user's data without any AI request.

14. `20261202000013_study_foundation.sql` adds NEXUS Study: `study_courses`, `study_topics`, `study_notes` (Tiptap JSON `body`, a `plain_text` copy for search, and a `version` that rises on every edit so two devices cannot overwrite each other), `study_knowledge_nodes` and `study_knowledge_edges`. Every row belongs to one user and every cross-table link is an `(id, user_id)` foreign key, so a row can never point at another user's data. Relations are `parent_of` (hierarchy, at most one parent per concept), `related_to`, `prerequisite_of`, `example_of` and `contrasts_with`; a trigger rejects loops in `parent_of` and `prerequisite_of`, and `related_to`/`contrasts_with` are stored once per pair. Deleting a note or topic keeps the concepts that pointed at it. These tables are separate from `notes` (Knowledge notes; the Knowledge galaxy reads both) and are not granted to `service_role`, so the AI assistant cannot read them. Study has no local demo mode.
15. `20261206000014_goal_links.sql` adds optional, owner-checked goal links to schedules, habits, Knowledge notes, and Finance transactions. Deleting a goal clears these links instead of deleting the linked records. The Assistant uses only these explicit links when it summarizes records associated with a named goal.
16. `20261206000015_controlled_action_status.sql` lets the existing proposal-status function mark an explicitly confirmed update or deletion as `applied`, so its card stays resolved after reload.
17. `20261206000016_ai_memory.sql` adds private, user-managed profile, project, and experience memories. RLS lets users manage their own entries; the Edge Function receives read-only access and reads them only when Memory is shared with NEXUS Core. The migration also grants the Edge Function read access to Notes and Finance, which are fetched only when those modules are shared.
18. `20261217000024_canvas_guard.sql` protects Study **Free pages**. A Free page is an ordinary `study_notes` row whose `body` is `{"type": "canvas", "blocks": [...], "links": [...], ...}`; it needs no new table or column. The trigger `study_notes_keep_canvas_trigger` (before update of `body`) raises error 23514 when an update would turn a Free page into anything that is not a Free page, so an old copy of the app that opens it as a normal page cannot wipe the blocks. It is optional (the app works without it) and affects no other note. Apply it with `npx supabase db push --remote`.

The app now loads 90 days of habit logs for the Growth heatmap.

If migration 5 is missing, the rest of the app still loads and a banner asks you to apply it.

Migrations 1, 2, and 6 enable RLS on the tables they create. Productivity policies allow signed-in users to manage their own rows. Assistant conversation, message, usage, and memory tables allow users to access only their own rows; conversation writes happen in the authenticated Edge Function using its server-only service-role secret. The Edge Function also filters every administrative query by the verified user's ID.

The `reserve_ai_request` database function uses a transaction-scoped per-user lock, counts requests since the database day's start, and reserves a slot before any Gemini request. Failed provider calls count against the daily allowance. The current limit is 50 requests per user per database day.

## Frontend configuration

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local`. These are browser-visible project settings; the database's RLS policies are the security boundary. Do not use the service-role key in the frontend.

Until a real Supabase project is configured and migrations are applied, NEXUS runs in local demo mode. Local demo data is browser-only and is not database persistence.

## Verification checklist

- Sign up and sign in with a test account.
- Create and edit a task, schedule block, habit log, and goal; refresh and confirm persistence.
- Confirm overlapping schedule blocks still require explicit confirmation.
- Sign in as a second test user and confirm the first user's productivity records and assistant history are not visible.
- Verify that attempts to read another user's records are blocked by RLS.
- Check that assistant usage rows are visible only to their owning user.

The repository does not include project credentials; live database, Auth, and RLS verification must be completed against the owner's Supabase project.
