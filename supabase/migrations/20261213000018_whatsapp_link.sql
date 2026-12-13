-- WhatsApp assistant: links one WhatsApp number to a NEXUS account.
--
--   chat_link_codes  a short one-time code, made in Settings, that the user
--                    sends to the bot as "LINK <code>" to prove the number is
--                    theirs. Only the create_chat_link_code function writes it.
--   chat_links       the linked number, plus what the bot needs between
--                    messages: the numbered task list ("selesai 2") and the
--                    last batch it saved ("batal").
--   chat_seen        WhatsApp delivers a message more than once when we are
--                    slow to answer; this makes each message count once.

create table public.chat_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  wa_id text not null unique check (wa_id ~ '^[0-9]{6,20}$'),
  timezone text not null default 'Asia/Jakarta' check (char_length(timezone) between 1 and 64),
  -- Free-form replies are only allowed within 24 hours of this time.
  last_inbound_at timestamptz,
  last_list jsonb not null default '[]'::jsonb,
  last_batch jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table public.chat_link_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z0-9]{8}$'),
  timezone text not null default 'Asia/Jakarta',
  expires_at timestamptz not null
);

create table public.chat_seen (
  message_id text primary key check (char_length(message_id) <= 200),
  seen_at timestamptz not null default now()
);
create index chat_seen_seen_at_idx on public.chat_seen (seen_at);

alter table public.chat_links enable row level security;
alter table public.chat_link_codes enable row level security;
alter table public.chat_seen enable row level security;

create policy "Users read their own chat link"
on public.chat_links for select to authenticated
using (user_id = (select auth.uid()));

create policy "Users remove their own chat link"
on public.chat_links for delete to authenticated
using (user_id = (select auth.uid()));

-- The signed-in user sees whether a number is linked and can unlink it. The
-- bot's working data (last_list, last_batch) stays server-side.
revoke all on public.chat_links from anon, authenticated;
grant select (user_id, wa_id, timezone, last_inbound_at, created_at) on public.chat_links to authenticated;
grant delete on public.chat_links to authenticated;

grant all on public.chat_links, public.chat_link_codes, public.chat_seen to service_role;

-- A new code replaces the previous one and works for 15 minutes.
create function public.create_chat_link_code(p_timezone text default 'Asia/Jakarta')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  new_code text;
  zone text := coalesce(nullif(pg_catalog.left(p_timezone, 64), ''), 'Asia/Jakarta');
begin
  if current_user_id is null then
    raise exception 'Sign in to link WhatsApp.';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = zone) then
    zone := 'Asia/Jakarta';
  end if;

  loop
    new_code := pg_catalog.upper(pg_catalog.substr(pg_catalog.md5(gen_random_uuid()::text), 1, 8));
    begin
      insert into public.chat_link_codes (user_id, code, timezone, expires_at)
      values (current_user_id, new_code, zone, pg_catalog.now() + interval '15 minutes')
      on conflict (user_id) do update
        set code = excluded.code, timezone = excluded.timezone, expires_at = excluded.expires_at;
      return new_code;
    exception when unique_violation then
      -- Another user holds this exact code; draw again.
      null;
    end;
  end loop;
end;
$$;

revoke all on function public.create_chat_link_code(text) from public, anon;
grant execute on function public.create_chat_link_code(text) to authenticated;

-- Same allowance as reserve_ai_request (50 a day, shared with the app), for a
-- caller that holds no user session: the WhatsApp webhook, which has
-- already verified the user from the linked number.
create function public.reserve_ai_request_for(p_user_id uuid)
returns table (
  request_id uuid,
  allowed boolean,
  used_today integer,
  daily_limit integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_count integer;
  reserved_request_id uuid;
  request_limit constant integer := 50;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text, 0)
  );

  select count(*)::integer
    into request_count
    from public.ai_usage_logs
    where user_id = p_user_id
      and created_at >= pg_catalog.date_trunc('day', pg_catalog.now());

  if request_count >= request_limit then
    return query select null::uuid, false, request_count, request_limit;
    return;
  end if;

  insert into public.ai_usage_logs (user_id, status)
  values (p_user_id, 'started')
  returning id into reserved_request_id;

  return query select reserved_request_id, true, request_count + 1, request_limit;
end;
$$;

revoke all on function public.reserve_ai_request_for(uuid) from public, anon, authenticated;
grant execute on function public.reserve_ai_request_for(uuid) to service_role;

-- What the bot writes on the user's behalf (it sets user_id itself, so every
-- insert is scoped to the linked account) and the reminder row it creates
-- when a number is linked.
grant select, insert, update, delete on
  public.tasks, public.schedules, public.habits, public.goals,
  public.notes, public.finance_transactions
  to service_role;
grant select, insert on public.reminder_settings to service_role;
