-- Approved updates and deletions use the same one-way status transition as
-- create proposals, but are marked applied rather than saved.
create or replace function public.set_ai_proposal_status(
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
  if new_status not in ('saved', 'dismissed', 'applied') then
    raise exception 'A proposal can only be saved, dismissed, or applied.';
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
