create table public.ai_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  memory_type text not null check (memory_type in ('profile', 'project', 'experience')),
  title text not null check (char_length(trim(title)) between 1 and 120),
  content text not null check (char_length(trim(content)) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index ai_memories_user_updated_idx
  on public.ai_memories (user_id, updated_at desc);

create trigger ai_memories_set_updated_at
before update on public.ai_memories
for each row execute function public.set_updated_at();

alter table public.ai_memories enable row level security;

create policy "Users manage their own AI memories"
on public.ai_memories for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.ai_memories to authenticated;
grant select on public.ai_memories to service_role;

-- These modules are now read only when the user explicitly shares them with NEXUS Core.
grant select on public.notes, public.finance_transactions to service_role;
