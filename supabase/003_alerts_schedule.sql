-- Bidly alert emails: what starts the sender (supabase/functions/alerts) by itself. Run after 002_alerts.sql. Safe to run again.
-- The key the database shows the function is made here, kept in Supabase's own vault, and never leaves the project: nobody has to
-- copy it. The function asks alerts_key_ok() whether the key it was shown is the one in the vault.
create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$ begin
  if not exists (select 1 from vault.secrets where name = 'alerts_key') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'alerts_key', 'Shown by the database to the alerts function');
  end if;
end $$;

create or replace function public.alerts_key_ok(p_key text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select decrypted_secret = p_key from vault.decrypted_secrets where name = 'alerts_key'), false)
$$;
revoke execute on function public.alerts_key_ok(text) from public, anon, authenticated;
grant execute on function public.alerts_key_ok(text) to service_role;

-- select public.alerts_run('{"dry": true}');   then, a few seconds later, the answer:
-- select status_code, content from net._http_response where id = <the number it gave>;
create or replace function public.alerts_run(p_body jsonb default '{}'::jsonb) returns bigint language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://yshqpizlwajqiwuozdcd.supabase.co/functions/v1/alerts',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-alerts-key', (select decrypted_secret from vault.decrypted_secrets where name = 'alerts_key')),
    body := p_body,
    timeout_milliseconds := 140000)
$$;
revoke execute on function public.alerts_run(jsonb) from public, anon, authenticated, service_role;

-- Every 15 minutes from 07:00 to 18:45 UTC. The day's notices reach bidly.guru between about noon and 3 PM UTC; the function waits
-- for them until 16:00 UTC. A run with nobody due ends at once.
select cron.schedule('bidly-alerts', '*/15 7-18 * * *', 'select public.alerts_run()');
