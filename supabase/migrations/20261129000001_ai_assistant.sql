create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(trim(content)) between 1 and 10000),
  created_at timestamptz not null default now(),
  constraint ai_messages_conversation_owner_fkey
    foreign key (conversation_id, user_id)
    references public.ai_conversations (id, user_id)
    on delete cascade
);

create table public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null check (status in ('started', 'succeeded', 'failed')),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  estimated_tokens boolean not null default false,
  error_code text check (error_code is null or char_length(error_code) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index ai_conversations_user_updated_idx
  on public.ai_conversations (user_id, updated_at desc);
create index ai_messages_conversation_created_idx
  on public.ai_messages (conversation_id, user_id, created_at);
create index ai_usage_logs_user_created_idx
  on public.ai_usage_logs (user_id, created_at desc);

create trigger ai_conversations_set_updated_at
before update on public.ai_conversations
for each row execute function public.set_updated_at();

create trigger ai_usage_logs_set_updated_at
before update on public.ai_usage_logs
for each row execute function public.set_updated_at();

alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_usage_logs enable row level security;

create policy "Users read their own AI conversations"
on public.ai_conversations for select to authenticated
using (user_id = (select auth.uid()));

create policy "Users read their own AI messages"
on public.ai_messages for select to authenticated
using (user_id = (select auth.uid()));

create policy "Users read their own AI usage"
on public.ai_usage_logs for select to authenticated
using (user_id = (select auth.uid()));

grant select on public.ai_conversations to authenticated;
grant select on public.ai_messages to authenticated;
grant select on public.ai_usage_logs to authenticated;
grant all on public.ai_conversations to service_role;
grant all on public.ai_messages to service_role;
grant all on public.ai_usage_logs to service_role;

create function public.reserve_ai_request()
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
  current_user_id uuid := auth.uid();
  request_count integer;
  reserved_request_id uuid;
  request_limit constant integer := 20;
begin
  if current_user_id is null then
    raise exception 'Authentication is required to use the AI assistant.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(current_user_id::text, 0)
  );

  select count(*)::integer
    into request_count
    from public.ai_usage_logs
    where user_id = current_user_id
      and created_at >= pg_catalog.date_trunc('day', pg_catalog.now());

  if request_count >= request_limit then
    return query select null::uuid, false, request_count, request_limit;
    return;
  end if;

  insert into public.ai_usage_logs (user_id, status)
  values (current_user_id, 'started')
  returning id into reserved_request_id;

  return query select reserved_request_id, true, request_count + 1, request_limit;
end;
$$;

revoke all on function public.reserve_ai_request() from public, anon;
grant execute on function public.reserve_ai_request() to authenticated;
