-- The day guide: a block knows whether it is a fixed event, planned work or a
-- rest, which task it is for, and whether it was finished. A task remembers how
-- long it takes.
alter table public.tasks add column estimated_minutes smallint check (estimated_minutes between 5 and 600);
alter table public.tasks add constraint tasks_id_user_key unique (id, user_id);

alter table public.schedules
  add column kind text not null default 'fixed' check (kind in ('fixed', 'focus', 'rest')),
  add column task_id uuid,
  add column done_at timestamptz;

alter table public.schedules add constraint schedules_task_owner_fkey
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete set null (task_id);
