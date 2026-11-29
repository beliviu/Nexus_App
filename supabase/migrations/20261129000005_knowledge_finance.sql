create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 160),
  content text not null default '' check (char_length(content) <= 20000),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.finance_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  amount numeric(14, 2) not null check (amount > 0),
  category text not null check (char_length(trim(category)) between 1 and 40),
  note text not null default '' check (char_length(note) <= 500),
  occurred_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index notes_user_updated_idx on public.notes (user_id, updated_at desc);
create index finance_transactions_user_date_idx
  on public.finance_transactions (user_id, occurred_on desc);

create trigger notes_set_updated_at
before update on public.notes
for each row execute function public.set_updated_at();

create trigger finance_transactions_set_updated_at
before update on public.finance_transactions
for each row execute function public.set_updated_at();

alter table public.notes enable row level security;
alter table public.finance_transactions enable row level security;

create policy "Users manage their own notes"
on public.notes for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "Users manage their own transactions"
on public.finance_transactions for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

-- Not granted to service_role: the AI assistant never reads notes or finances.
grant select, insert, update, delete on public.notes to authenticated;
grant select, insert, update, delete on public.finance_transactions to authenticated;
