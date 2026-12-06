-- Explicit, optional links let NEXUS reason about a goal across modules
-- without guessing relationships from titles or notes.
alter table public.schedules add column goal_id uuid;
alter table public.habits add column goal_id uuid;
alter table public.notes add column goal_id uuid;
alter table public.finance_transactions add column goal_id uuid;

alter table public.schedules
  add constraint schedules_goal_owner_fkey
  foreign key (goal_id, user_id)
  references public.goals (id, user_id)
  on delete set null (goal_id);

alter table public.habits
  add constraint habits_goal_owner_fkey
  foreign key (goal_id, user_id)
  references public.goals (id, user_id)
  on delete set null (goal_id);

alter table public.notes
  add constraint notes_goal_owner_fkey
  foreign key (goal_id, user_id)
  references public.goals (id, user_id)
  on delete set null (goal_id);

alter table public.finance_transactions
  add constraint finance_transactions_goal_owner_fkey
  foreign key (goal_id, user_id)
  references public.goals (id, user_id)
  on delete set null (goal_id);

create index schedules_user_goal_idx on public.schedules (user_id, goal_id) where goal_id is not null;
create index habits_user_goal_idx on public.habits (user_id, goal_id) where goal_id is not null;
create index notes_user_goal_idx on public.notes (user_id, goal_id) where goal_id is not null;
create index finance_transactions_user_goal_idx
  on public.finance_transactions (user_id, goal_id) where goal_id is not null;
