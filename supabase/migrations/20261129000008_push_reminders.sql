create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique
    check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 1 and 200),
  auth text not null check (char_length(auth) between 1 and 100),
  created_at timestamptz not null default now()
);

create table public.reminder_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  timezone text not null default 'UTC' check (char_length(timezone) between 1 and 64),
  morning_enabled boolean not null default true,
  morning_time time not null default '07:00',
  event_enabled boolean not null default true,
  deadline_enabled boolean not null default true,
  habit_enabled boolean not null default true,
  habit_time time not null default '19:00',
  updated_at timestamptz not null default now()
);

-- Remembers what was sent so a reminder is never delivered twice.
create table public.reminder_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (char_length(key) <= 160),
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
create index reminder_log_sent_idx on public.reminder_log (sent_at);

create trigger reminder_settings_set_updated_at
before update on public.reminder_settings
for each row execute function public.set_updated_at();

alter table public.push_subscriptions enable row level security;
alter table public.reminder_settings enable row level security;
alter table public.reminder_log enable row level security;

create policy "Users read their own push subscriptions"
on public.push_subscriptions for select to authenticated
using (user_id = (select auth.uid()));

create policy "Users delete their own push subscriptions"
on public.push_subscriptions for delete to authenticated
using (user_id = (select auth.uid()));

create policy "Users manage their own reminder settings"
on public.reminder_settings for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

grant select, delete on public.push_subscriptions to authenticated;
grant select, insert, update on public.reminder_settings to authenticated;
grant select, delete on public.push_subscriptions to service_role;
grant select on public.reminder_settings to service_role;
grant select, insert, delete on public.reminder_log to service_role;

-- A device belongs to whoever subscribed it last. Knowing the secret endpoint
-- is what proves the caller controls that device.
create function public.claim_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication is required to enable reminders.';
  end if;

  delete from public.push_subscriptions where endpoint = p_endpoint;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (current_user_id, p_endpoint, p_p256dh, p_auth);
end;
$$;

revoke all on function public.claim_push_subscription(text, text, text) from public, anon;
grant execute on function public.claim_push_subscription(text, text, text) to authenticated;
