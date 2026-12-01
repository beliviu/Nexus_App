-- Structured parts of an assistant reply: proposals, analysis, reports,
-- alerts, and the list of what was read to answer. Saving them keeps the
-- cards after a reload instead of only a text summary.
alter table public.ai_messages
  add column blocks jsonb not null default '[]'::jsonb
    check (jsonb_typeof(blocks) = 'array' and pg_column_size(blocks) <= 24000);

-- Users still cannot write messages directly. This only moves one of their
-- own pending proposals to saved or dismissed, once, so a reload cannot
-- offer the same proposal again.
create function public.set_ai_proposal_status(
  target_message_id uuid,
  target_proposal_id text,
  new_status text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  changed_rows integer;
begin
  if current_user_id is null then
    raise exception 'Authentication is required.';
  end if;
  if new_status not in ('saved', 'dismissed') then
    raise exception 'A proposal can only be saved or dismissed.';
  end if;

  update public.ai_messages as message
  set blocks = (
    select pg_catalog.jsonb_agg(
      case
        when block->>'type' = 'proposal'
          and block->>'id' = target_proposal_id
          and block->>'status' = 'pending'
        then pg_catalog.jsonb_set(block, '{status}', pg_catalog.to_jsonb(new_status))
        else block
      end
      order by position
    )
    from pg_catalog.jsonb_array_elements(message.blocks) with ordinality as item(block, position)
  )
  where message.id = target_message_id
    and message.user_id = current_user_id
    and message.role = 'assistant'
    and exists (
      select 1
      from pg_catalog.jsonb_array_elements(message.blocks) as item(block)
      where block->>'type' = 'proposal'
        and block->>'id' = target_proposal_id
        and block->>'status' = 'pending'
    );

  get diagnostics changed_rows = row_count;
  return changed_rows > 0;
end;
$$;

revoke all on function public.set_ai_proposal_status(uuid, text, text) from public, anon;
grant execute on function public.set_ai_proposal_status(uuid, text, text) to authenticated;
