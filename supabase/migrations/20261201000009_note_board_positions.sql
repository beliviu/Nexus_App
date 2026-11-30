-- Where each sticky sits on the Knowledge board, in board units (the
-- top-left corner of the note). Null means "not placed yet": the board
-- puts it in the next free grid slot.
alter table public.notes
  add column board_x real check (board_x is null or board_x between 0 and 20000),
  add column board_y real check (board_y is null or board_y between 0 and 20000);

-- Moving a sticky is not an edit, so it must not mark the note as edited
-- or move it to the top of the notes list. Only writes to the note itself
-- refresh updated_at.
drop trigger notes_set_updated_at on public.notes;

create trigger notes_set_updated_at
before update of title, content, pinned, color on public.notes
for each row execute function public.set_updated_at();
