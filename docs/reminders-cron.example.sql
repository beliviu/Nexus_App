-- Run in the Supabase SQL Editor after deploying send-reminders.
-- Replace both placeholders first. Do not commit the filled-in version.
--   <project-ref>   the part before .supabase.co in your project URL
--   <cron-secret>   the same value as the CRON_SECRET function secret

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'nexus-reminders',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://<project-ref>.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', '<cron-secret>'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);

-- Check the latest calls:
--   select status_code, content, created from net._http_response order by created desc limit 5;
-- Stop reminders:
--   select cron.unschedule('nexus-reminders');
