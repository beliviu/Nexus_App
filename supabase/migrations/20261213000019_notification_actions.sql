-- Notification buttons ("Done today" on a habit reminder) are handled by the
-- reminder-action function, which checks in a habit for the user named in a
-- signed token. Tasks and habits were already writable by the service role
-- (migration 18); habit check-ins were read-only.
grant select, insert, update on public.habit_logs to service_role;
