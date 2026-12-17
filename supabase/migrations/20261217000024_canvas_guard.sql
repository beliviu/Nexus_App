-- A Free page keeps its blocks in study_notes.body as {"type": "canvas", ...}.
-- An old copy of the app (or a stale tab) opens every note as a normal page,
-- and saving one back would write a plain document over the blocks and wipe
-- them. This refuses any update that turns a Free page into something else.
-- Normal pages (body {} or a document) are not affected, and a Free page can
-- be edited and saved as before. No other schema change.
create or replace function public.study_notes_keep_canvas()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.body ->> 'type' = 'canvas' and new.body ->> 'type' is distinct from 'canvas' then
    raise exception 'A free page cannot be saved as a normal page.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger study_notes_keep_canvas_trigger
before update of body on public.study_notes
for each row execute function public.study_notes_keep_canvas();
