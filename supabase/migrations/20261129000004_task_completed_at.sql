alter table public.tasks add column completed_at timestamptz;

-- Best available estimate for tasks completed before this column existed.
update public.tasks set completed_at = updated_at where completed;

create function public.set_task_completed_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not new.completed then
    new.completed_at = null;
  elsif tg_op = 'INSERT' then
    new.completed_at = now();
  elsif not old.completed then
    new.completed_at = now();
  else
    new.completed_at = old.completed_at;
  end if;
  return new;
end;
$$;

create trigger tasks_set_completed_at
before insert or update on public.tasks
for each row execute function public.set_task_completed_at();

create index tasks_user_completed_idx on public.tasks (user_id, completed_at desc);
