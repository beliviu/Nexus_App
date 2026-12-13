-- How the owner's days go: when they start and end, how much focus fits, and
-- the routines that repeat (work, class, prayer, exercise). Kept on the server
-- so phone and tablet agree, and so the Telegram bot knows when the day ends.
create table public.day_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  wake time not null default '06:00',
  sleep time not null default '22:00',
  focus_hours smallint not null default 5 check (focus_hours between 1 and 12),
  routines jsonb not null default '[]'::jsonb
    check (jsonb_typeof(routines) = 'array' and jsonb_array_length(routines) <= 20),
  updated_at timestamptz not null default now()
);

alter table public.day_settings enable row level security;

create policy "Users read their own day settings"
on public.day_settings for select to authenticated
using (user_id = (select auth.uid()));

create policy "Users create their own day settings"
on public.day_settings for insert to authenticated
with check (user_id = (select auth.uid()));

create policy "Users update their own day settings"
on public.day_settings for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

revoke all on public.day_settings from anon, authenticated;
grant select, insert, update on public.day_settings to authenticated;
grant select on public.day_settings to service_role;
