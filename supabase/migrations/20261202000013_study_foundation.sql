-- NEXUS Study, phase 1: the knowledge foundation.
--
--   study_courses           a course (mata kuliah)
--   study_topics            chapters inside a course; can nest
--   study_notes             rich-text notes (Tiptap JSON + a plain-text copy)
--   study_knowledge_nodes   concepts that form the Knowledge Tree
--   study_knowledge_edges   typed relations between concepts
--
-- Everything is owned by one user and protected by row-level security.
-- Related rows are tied together with (id, user_id) foreign keys, so a row
-- can never point at something that belongs to another user. These tables
-- are deliberately separate from `notes` (the Knowledge sticky board) and
-- are not read by the AI assistant: no grant to service_role is made here.

create table public.study_courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  color text not null default 'lavender'
    check (color in ('lavender', 'sage', 'blue', 'rose', 'amber', 'slate')),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.study_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid not null,
  parent_topic_id uuid,
  title text not null check (char_length(trim(title)) between 1 and 120),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  constraint study_topics_course_owner_fkey
    foreign key (course_id, user_id)
    references public.study_courses (id, user_id)
    on delete cascade,
  constraint study_topics_parent_owner_fkey
    foreign key (parent_topic_id, user_id)
    references public.study_topics (id, user_id)
    on delete cascade,
  constraint study_topics_not_own_parent check (parent_topic_id is null or parent_topic_id <> id)
);

-- `body` is the Tiptap document. `plain_text` is the same text without
-- formatting, kept by the app for search and, later, for the AI tutor.
-- `version` rises on every edit so two devices cannot silently overwrite
-- each other: the app saves with "where version = what I loaded".
create table public.study_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid not null,
  topic_id uuid,
  title text not null default '' check (char_length(title) <= 160),
  body jsonb not null default '{}'::jsonb
    check (jsonb_typeof(body) = 'object' and pg_column_size(body) <= 500000),
  plain_text text not null default '' check (char_length(plain_text) <= 100000),
  preview text generated always as (left(plain_text, 200)) stored,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  constraint study_notes_course_owner_fkey
    foreign key (course_id, user_id)
    references public.study_courses (id, user_id)
    on delete cascade,
  constraint study_notes_topic_owner_fkey
    foreign key (topic_id, user_id)
    references public.study_topics (id, user_id)
    on delete set null (topic_id)
);

create table public.study_knowledge_nodes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid not null,
  topic_id uuid,
  title text not null check (char_length(trim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 2000),
  -- The note that holds the full write-up. Deleting the note keeps the node.
  content_note_id uuid,
  node_type text not null default 'concept'
    check (node_type in ('concept', 'definition', 'formula', 'example', 'process', 'reference')),
  understanding_status text not null default 'new'
    check (understanding_status in ('new', 'learning', 'understood', 'review')),
  last_reviewed_at timestamptz,
  -- Where the node sits in the Knowledge Tree. Null until placed.
  position_x real check (position_x is null or position_x between -100000 and 100000),
  position_y real check (position_y is null or position_y between -100000 and 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  constraint study_nodes_course_owner_fkey
    foreign key (course_id, user_id)
    references public.study_courses (id, user_id)
    on delete cascade,
  constraint study_nodes_topic_owner_fkey
    foreign key (topic_id, user_id)
    references public.study_topics (id, user_id)
    on delete set null (topic_id),
  constraint study_nodes_note_owner_fkey
    foreign key (content_note_id, user_id)
    references public.study_notes (id, user_id)
    on delete set null (content_note_id)
);

-- parent_of: hierarchy (source is the parent). prerequisite_of: source must
-- be understood first. related_to and contrasts_with have no direction.
-- example_of: source is an example of target.
create table public.study_knowledge_edges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_node_id uuid not null,
  target_node_id uuid not null,
  relation_type text not null
    check (relation_type in ('parent_of', 'related_to', 'prerequisite_of', 'example_of', 'contrasts_with')),
  label text check (label is null or char_length(label) <= 80),
  created_at timestamptz not null default now(),
  constraint study_edges_source_owner_fkey
    foreign key (source_node_id, user_id)
    references public.study_knowledge_nodes (id, user_id)
    on delete cascade,
  constraint study_edges_target_owner_fkey
    foreign key (target_node_id, user_id)
    references public.study_knowledge_nodes (id, user_id)
    on delete cascade,
  constraint study_edges_no_self_link check (source_node_id <> target_node_id),
  unique (source_node_id, target_node_id, relation_type)
);

-- A node has at most one parent, so the hierarchy stays a tree. Other
-- relations can be as many as the user likes.
create unique index study_edges_one_parent_idx
  on public.study_knowledge_edges (target_node_id)
  where relation_type = 'parent_of';

-- related_to and contrasts_with read the same both ways: A-B and B-A are one link.
create unique index study_edges_undirected_idx
  on public.study_knowledge_edges (user_id, least(source_node_id, target_node_id), greatest(source_node_id, target_node_id), relation_type)
  where relation_type in ('related_to', 'contrasts_with');

create index study_courses_user_idx on public.study_courses (user_id, archived, created_at);
create index study_topics_course_idx on public.study_topics (course_id, sort_order);
create index study_notes_course_updated_idx on public.study_notes (user_id, course_id, updated_at desc);
create index study_notes_user_updated_idx on public.study_notes (user_id, updated_at desc);
create index study_notes_search_idx on public.study_notes
  using gin (to_tsvector('simple', title || ' ' || plain_text));
create index study_nodes_course_idx on public.study_knowledge_nodes (user_id, course_id);
create index study_nodes_note_idx on public.study_knowledge_nodes (content_note_id) where content_note_id is not null;
create index study_edges_source_idx on public.study_knowledge_edges (source_node_id);
create index study_edges_target_idx on public.study_knowledge_edges (target_node_id);
create index study_edges_user_idx on public.study_knowledge_edges (user_id);

-- updated_at. Moving a node is not an edit, so position columns are left out.
create trigger study_courses_set_updated_at
before update on public.study_courses
for each row execute function public.set_updated_at();

create trigger study_topics_set_updated_at
before update on public.study_topics
for each row execute function public.set_updated_at();

create trigger study_nodes_set_updated_at
before update of title, description, topic_id, content_note_id, node_type, understanding_status, last_reviewed_at
on public.study_knowledge_nodes
for each row execute function public.set_updated_at();

-- A note edit bumps both updated_at and version.
create function public.study_notes_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  new.version = old.version + 1;
  return new;
end;
$$;

create trigger study_notes_touch_trigger
before update of title, body, plain_text, topic_id, course_id on public.study_notes
for each row execute function public.study_notes_touch();

-- Hierarchy and prerequisites must not loop: a concept cannot end up
-- above, or required before, itself.
create function public.study_edges_reject_cycles()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.relation_type not in ('parent_of', 'prerequisite_of') then
    return new;
  end if;

  if exists (
    with recursive reachable (node_id) as (
      select new.target_node_id
      union
      select edge.target_node_id
      from public.study_knowledge_edges as edge
      join reachable on edge.source_node_id = reachable.node_id
      where edge.relation_type = new.relation_type
        and edge.id is distinct from new.id
    )
    select 1 from reachable where node_id = new.source_node_id
  ) then
    raise exception 'That link would make a loop in your %.',
      case new.relation_type when 'parent_of' then 'hierarchy' else 'prerequisites' end
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger study_edges_reject_cycles_trigger
before insert or update of source_node_id, target_node_id, relation_type
on public.study_knowledge_edges
for each row execute function public.study_edges_reject_cycles();

alter table public.study_courses enable row level security;
alter table public.study_topics enable row level security;
alter table public.study_notes enable row level security;
alter table public.study_knowledge_nodes enable row level security;
alter table public.study_knowledge_edges enable row level security;

create policy "Users manage their own study courses"
on public.study_courses for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "Users manage their own study topics"
on public.study_topics for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "Users manage their own study notes"
on public.study_notes for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "Users manage their own knowledge nodes"
on public.study_knowledge_nodes for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "Users manage their own knowledge edges"
on public.study_knowledge_edges for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.study_courses to authenticated;
grant select, insert, update, delete on public.study_topics to authenticated;
grant select, insert, update, delete on public.study_notes to authenticated;
grant select, insert, update, delete on public.study_knowledge_nodes to authenticated;
grant select, insert, update, delete on public.study_knowledge_edges to authenticated;
