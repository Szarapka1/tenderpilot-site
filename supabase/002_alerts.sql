-- Bidly alert emails (28 Dec 2026). Off for everyone until the member switches them on in Settings.
-- Needs 001_accounts.sql. Safe to run again. The schedule is a separate file, 003_alerts_schedule.sql.
--
-- alert_settings  one row for a member who has ever used the switch: on or off, daily or weekly, and the code in their stop link.
-- alert_sends     one row per member per UK day an email went out (or was tried). The unique pair (user_id, sent_on) is what makes
--                 "at most one email a day" and "never sent twice" true: the row is written BEFORE the email is sent.
-- alert_runs      what each run of the sender did, in counts. No email address is in it.
--
-- A member never touches these tables: they use my_alerts() and set_my_alerts(). The stop link uses stop_alerts(code), with no
-- sign-in. Everything else is for the server (service_role) only.

create table if not exists public.alert_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  is_on boolean not null default false,
  frequency text not null default 'weekly' check (frequency in ('daily', 'weekly')),
  stop_code text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  turned_on_at timestamptz,              -- when the member asked for the emails (their consent), kept after they stop
  turned_off_at timestamptz,
  turned_off_how text check (turned_off_how in ('settings', 'link')),
  covered_on date,                       -- tenders Bidly first saw before this day have been dealt with
  checked_on date                        -- the last UK day this member was dealt with (emailed, or nothing new)
);
create table if not exists public.alert_sends (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  sent_on date not null,                 -- the UK day
  frequency text not null,
  -- claimed: about to be sent (left like this if the sender stopped half-way: treated as sent, never tried again)
  -- sent: the relay said yes. unknown: no clear answer, so it may have gone: treated as sent. failed: the relay said no.
  status text not null default 'claimed' check (status in ('claimed', 'sent', 'unknown', 'failed')),
  tenders integer not null,
  tender_keys text[] not null,           -- which tenders it told them about, so none is sent to them twice
  error text,
  created_at timestamptz not null default now(),
  unique (user_id, sent_on)
);
create index if not exists alert_sends_day on public.alert_sends (sent_on);
create table if not exists public.alert_runs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  summary jsonb not null
);

alter table public.alert_settings enable row level security;
alter table public.alert_sends enable row level security;
alter table public.alert_runs enable row level security;
-- No policies and no grants: closed to members and visitors. (Supabase grants new tables to these roles by default.)
revoke all on public.alert_settings, public.alert_sends, public.alert_runs from public, anon, authenticated;
grant select, insert, update, delete on public.alert_settings, public.alert_sends, public.alert_runs to service_role;

create or replace function public.alerts_uk_today() returns date language sql stable set search_path = '' as
$$ select (now() at time zone 'Europe/London')::date $$;

-- ── the member ──
create or replace function public.my_alerts() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s public.alert_settings; d date;
begin
  if (select auth.uid()) is null then raise exception 'not signed in'; end if;
  select * into s from public.alert_settings where user_id = (select auth.uid());
  select max(sent_on) into d from public.alert_sends where user_id = (select auth.uid()) and status = 'sent';
  return jsonb_build_object('on', coalesce(s.is_on, false), 'frequency', coalesce(s.frequency, 'weekly'), 'last_sent_on', d);
end $$;

create or replace function public.set_my_alerts(p_on boolean, p_frequency text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); today date := public.alerts_uk_today();
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_on is null then raise exception 'on or off is needed'; end if;
  if p_frequency is null or p_frequency not in ('daily', 'weekly') then raise exception 'daily or weekly is needed'; end if;
  insert into public.alert_settings (user_id) values (me) on conflict (user_id) do nothing;
  update public.alert_settings s set
    is_on = p_on,
    frequency = p_frequency,
    -- switched on now: only tenders from today on. checked_on is yesterday, so a weekly choice made on a Monday starts that day
    -- and any other day starts the next Monday.
    turned_on_at = case when p_on and not s.is_on then now() else s.turned_on_at end,
    covered_on = case when p_on and not s.is_on then today else s.covered_on end,
    checked_on = case when p_on and not s.is_on then today - 1 else s.checked_on end,
    turned_off_at = case when not p_on and s.is_on then now() else s.turned_off_at end,
    turned_off_how = case when not p_on and s.is_on then 'settings' else s.turned_off_how end
  where s.user_id = me;
  return public.my_alerts();
end $$;

-- The link in every email: no sign-in. True when the code is a real one (also when the emails were already off).
create or replace function public.stop_alerts(p_code text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_code is null or p_code !~ '^[0-9a-f]{64}$' then return false; end if;
  update public.alert_settings s set
    turned_off_at = case when s.is_on then now() else s.turned_off_at end,
    turned_off_how = case when s.is_on then 'link' else s.turned_off_how end,
    is_on = false
  where s.stop_code = p_code;
  return found;
end $$;

-- ── the sender (service_role only) ──
-- Members whose email is due on this UK day: daily once a day; weekly from the Monday on, once a week (a member the daily limit
-- left out on Monday is first in line on Tuesday). Longest-waiting first.
create or replace function public.alerts_due(p_day date, p_limit integer default 200)
returns table (user_id uuid, email text, prefs jsonb, frequency text, since date, first_email boolean, stop_code text, told text[])
language sql stable security definer set search_path = '' as $$
  select s.user_id, u.email::text, coalesce(p.value, '{}'::jsonb), s.frequency, coalesce(s.covered_on, p_day),
    not exists (select 1 from public.alert_sends a where a.user_id = s.user_id and a.status <> 'failed' and a.created_at >= s.turned_on_at),
    s.stop_code,
    coalesce((select array_agg(distinct k) from public.alert_sends a, unnest(a.tender_keys) k
      where a.user_id = s.user_id and a.status <> 'failed' and a.sent_on >= p_day - 60), '{}'::text[])
  from public.alert_settings s
  join auth.users u on u.id = s.user_id
  left join public.user_state p on p.user_id = s.user_id and p.key = 'prefs'
  where s.is_on and u.email is not null and u.email_confirmed_at is not null
    and (s.checked_on is null or s.checked_on < case s.frequency when 'weekly' then date_trunc('week', p_day::timestamp)::date else p_day end)
    and not exists (select 1 from public.alert_sends a where a.user_id = s.user_id and a.sent_on = p_day)
  order by s.checked_on nulls first, s.turned_on_at, s.user_id
  limit greatest(0, least(p_limit, 1000))
$$;

create or replace function public.alerts_count(p_day date) returns integer language sql stable security definer set search_path = '' as
$$ select count(*)::integer from public.alert_sends where sent_on = p_day and status <> 'failed' $$;

-- Taken before the email is sent. Null: someone else has it, they were already emailed today, or they have just stopped.
create or replace function public.alerts_claim(p_user uuid, p_day date, p_keys text[], p_tenders integer) returns bigint
language plpgsql security definer set search_path = '' as $$
declare s public.alert_settings; n bigint;
begin
  select * into s from public.alert_settings where user_id = p_user for update;
  if not found or not s.is_on then return null; end if;
  insert into public.alert_sends (user_id, sent_on, frequency, tenders, tender_keys) values (p_user, p_day, s.frequency, p_tenders, p_keys)
    on conflict (user_id, sent_on) do nothing returning id into n;
  return n;
end $$;

-- What came of it. 'released' takes the claim back: only when the relay said clearly that nothing was sent (its daily limit).
create or replace function public.alerts_result(p_id bigint, p_status text, p_covered date, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.alert_sends;
begin
  if p_status = 'released' then delete from public.alert_sends where id = p_id and status = 'claimed'; return; end if;
  if p_status is null or p_status not in ('sent', 'unknown', 'failed') then raise exception 'unknown status'; end if;
  update public.alert_sends set status = p_status, error = left(p_error, 200) where id = p_id and status = 'claimed' returning * into r;
  if found and p_status <> 'failed' then
    update public.alert_settings set checked_on = r.sent_on, covered_on = greatest(covered_on, p_covered) where user_id = r.user_id;
  end if;
end $$;

-- Members with nothing new (no email is sent and none is recorded).
create or replace function public.alerts_nothing(p_users uuid[], p_day date, p_covered date) returns void
language sql security definer set search_path = '' as $$
  update public.alert_settings set checked_on = p_day, covered_on = greatest(covered_on, p_covered) where user_id = any(p_users)
$$;

-- A line for each run, and the tidying: the record of an email is kept 180 days, a run's counts 30 days.
create or replace function public.alerts_log(p_summary jsonb) returns void language sql security definer set search_path = '' as $$
  insert into public.alert_runs (summary) values (p_summary);
  delete from public.alert_runs where at < now() - interval '30 days';
  delete from public.alert_sends where created_at < now() - interval '180 days';
$$;

revoke execute on function public.alerts_uk_today(), public.my_alerts(), public.set_my_alerts(boolean, text), public.stop_alerts(text),
  public.alerts_due(date, integer), public.alerts_count(date), public.alerts_claim(uuid, date, text[], integer),
  public.alerts_result(bigint, text, date, text), public.alerts_nothing(uuid[], date, date), public.alerts_log(jsonb)
  from public, anon, authenticated;
grant execute on function public.my_alerts(), public.set_my_alerts(boolean, text) to authenticated;
grant execute on function public.stop_alerts(text) to anon, authenticated;
grant execute on function public.alerts_due(date, integer), public.alerts_count(date), public.alerts_claim(uuid, date, text[], integer),
  public.alerts_result(bigint, text, date, text), public.alerts_nothing(uuid[], date, date), public.alerts_log(jsonb) to service_role;
