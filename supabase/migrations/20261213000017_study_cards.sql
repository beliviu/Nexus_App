-- NEXUS Study: quiz cards and flashcards.
--
-- One row is one question. `choices` holds three wrong answers when the card
-- can be asked as multiple choice, or nothing for a plain flashcard. The
-- review columns drive spaced repetition and are worked out by the app.

create table public.study_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid not null,
  note_id uuid,
  question text not null check (char_length(trim(question)) between 1 and 600),
  answer text not null check (char_length(trim(answer)) between 1 and 600),
  choices jsonb not null default '[]'::jsonb
    check (jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) in (0, 3) and pg_column_size(choices) <= 4000),
  explanation text not null default '' check (char_length(explanation) <= 1200),
  interval_days integer not null default 0 check (interval_days between 0 and 365),
  ease real not null default 2.3 check (ease between 1.3 and 3.5),
  reps integer not null default 0 check (reps >= 0),
  lapses integer not null default 0 check (lapses >= 0),
  due_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint study_cards_course_owner_fkey
    foreign key (course_id, user_id)
    references public.study_courses (id, user_id)
    on delete cascade,
  -- Deleting the note keeps what was learned from it.
  constraint study_cards_note_owner_fkey
    foreign key (note_id, user_id)
    references public.study_notes (id, user_id)
    on delete set null (note_id)
);

create index study_cards_due_idx on public.study_cards (user_id, due_at);
create index study_cards_course_idx on public.study_cards (user_id, course_id);
create index study_cards_note_idx on public.study_cards (note_id) where note_id is not null;

alter table public.study_cards enable row level security;

create policy "Users manage their own study cards"
on public.study_cards for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.study_cards to authenticated;
