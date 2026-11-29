-- Owners may delete their conversations; messages are removed by the cascading
-- foreign key. Usage logs are untouched, so the daily request limit still holds.
create policy "Users delete their own AI conversations"
on public.ai_conversations for delete to authenticated
using (user_id = (select auth.uid()));

grant delete on public.ai_conversations to authenticated;
