-- Board components. A note can be a sticky, a polaroid photo, a newspaper
-- clipping or a person card, and can carry a red marker: a circle for
-- something urgent or a cross for an idea that has been ruled out.
alter table public.notes
  add column kind text not null default 'sticky'
    check (kind in ('sticky', 'photo', 'clipping', 'person')),
  add column mark text check (mark in ('circle', 'cross')),
  add column image_path text check (image_path is null or char_length(image_path) between 1 and 300),
  -- Small per-kind fields: role and contact for a person, source for a clipping.
  add column details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 2000);

-- Changing any of these is an edit; moving the note still is not.
drop trigger notes_set_updated_at on public.notes;

create trigger notes_set_updated_at
before update of title, content, pinned, color, kind, mark, image_path, details on public.notes
for each row execute function public.set_updated_at();

-- Photos for polaroids and person cards. The bucket is private: each user
-- reads and writes only files in a folder named after their user id, and
-- the app shows them through short-lived signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('note-images', 'note-images', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Users read their own note images"
on storage.objects for select to authenticated
using (bucket_id = 'note-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users add their own note images"
on storage.objects for insert to authenticated
with check (bucket_id = 'note-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users delete their own note images"
on storage.objects for delete to authenticated
using (bucket_id = 'note-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
