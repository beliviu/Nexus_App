-- The Telegram bot saves a memory when the user presses "Simpan" under a
-- proposed memory. The bot runs as service_role, which could read memories
-- (20261206000016_ai_memory.sql) but not add them, so every save failed.
-- The bot always sets user_id to the linked account (telegram-bot/index.ts).
grant insert on public.ai_memories to service_role;
