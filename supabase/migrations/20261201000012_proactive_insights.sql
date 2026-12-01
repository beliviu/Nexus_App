-- Proactive NEXUS Core insights sent as push notifications, worked out on
-- the server from the user's own data (no AI request):
--   conflict alerts  overlapping events in the next 24 hours
--   money alerts     balance below zero, or spending well above the same
--                    days of last month (checked once a day, 8 PM local)
--   weekly review    tasks done, habit consistency and spending for the week
-- insight_limit caps conflict and money alerts per 24 hours, and none are
-- sent during quiet hours. Event, deadline and habit reminders are unchanged.
alter table public.reminder_settings
  add column conflict_enabled boolean not null default true,
  add column money_enabled boolean not null default true,
  add column weekly_enabled boolean not null default true,
  add column weekly_day smallint not null default 0 check (weekly_day between 0 and 6),
  add column weekly_time time not null default '19:00',
  add column insight_limit smallint not null default 3 check (insight_limit between 1 and 10),
  add column quiet_start time not null default '22:00',
  add column quiet_end time not null default '07:00';
