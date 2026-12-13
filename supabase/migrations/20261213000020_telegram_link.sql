-- The chat assistant moved from WhatsApp to Telegram: a link now holds a
-- Telegram chat id. Telegram lets a bot write at any time, so the time of the
-- last inbound message is no longer needed. Column grants follow the rename.

-- WhatsApp numbers are not Telegram chats; those links cannot be carried over.
delete from public.chat_links;

alter table public.chat_links rename column wa_id to chat_id;
alter table public.chat_links drop constraint chat_links_wa_id_check;
alter table public.chat_links add constraint chat_links_chat_id_check check (chat_id ~ '^[0-9]{1,20}$');
alter table public.chat_links rename constraint chat_links_wa_id_key to chat_links_chat_id_key;
alter table public.chat_links drop column last_inbound_at;
