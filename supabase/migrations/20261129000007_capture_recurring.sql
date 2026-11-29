-- Weekly repeats are stored as ordinary rows that share a series id.
alter table public.schedules add column series_id uuid;
create index schedules_user_series_idx
  on public.schedules (user_id, series_id)
  where series_id is not null;

-- Quick capture shares the assistant's allowance, so raise it from 20 to 50.
create or replace function public.reserve_ai_request()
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
  request_limit constant integer := 50;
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
