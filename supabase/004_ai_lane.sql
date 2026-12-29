-- The AI lane's key, kept in Supabase Vault, and a small daily sign of life (28 Dec 2026). Safe to run again.
--
-- The key can only leave the company's safe as an HTTP request header, so it comes in that way:
--   1. SQL, as the database owner:  select public.bidly_lane_ticket();      -> a one-time ticket, good for 15 minutes
--   2. POST <project>/rest/v1/rpc/bidly_store_lane   (body {}), headers: apikey (the publishable key), x-setup-ticket (the ticket),
--      and any of x-lane-key, x-lane-account, x-lane-accounts. It answers with the NAMES of what it kept, never a value.
-- A ticket is needed because the caller has only the publishable key: no service_role key has to be shown to anyone.
-- Only service_role (the edge functions) can read the values back, with bidly_lane_get().
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.lane_ticket (hash bytea primary key, expires timestamptz not null);
create table if not exists private.heartbeat (one boolean primary key default true check (one), at timestamptz not null default now());
alter table private.lane_ticket enable row level security;
alter table private.heartbeat enable row level security;
revoke all on private.lane_ticket, private.heartbeat from public, anon, authenticated;

create or replace function public.bidly_lane_ticket() returns text language plpgsql security definer set search_path = '' as $$
declare t text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  delete from private.lane_ticket;      -- one at a time: a new ticket ends the last one
  insert into private.lane_ticket (hash, expires) values (sha256(convert_to(t, 'UTF8')), now() + interval '15 minutes');
  return t;
end $$;
revoke execute on function public.bidly_lane_ticket() from public, anon, authenticated, service_role;

create or replace function public.bidly_store_lane() returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  names text[] := array['x-lane-key', 'x-lane-account', 'x-lane-accounts'];
  vaults text[] := array['bidly_lane_key', 'bidly_lane_account', 'bidly_lane_accounts'];
  kept text[] := '{}'; v text; sid uuid; i int;
begin
  delete from private.lane_ticket where hash = sha256(convert_to(coalesce(h->>'x-setup-ticket', ''), 'UTF8')) and expires > now();
  if not found then raise exception 'no valid ticket' using errcode = '42501'; end if;
  for i in 1..3 loop
    v := btrim(coalesce(h->>names[i], ''));
    continue when v = '';
    -- the value itself is never put in a message
    if i = 1 and (v !~ '^[!-~]+$' or length(v) not between 16 and 512) then raise exception 'x-lane-key does not look like a key' using errcode = '22023'; end if;
    if i > 1 then
      v := lower(v);
      if v !~ '^[^@\s,]+@[^@\s,]+(\s*,\s*[^@\s,]+@[^@\s,]+)*$' or (i = 2 and position(',' in v) > 0) then
        raise exception '% is not in shape', names[i] using errcode = '22023';
      end if;
    end if;
    select s.id into sid from vault.secrets s where s.name = vaults[i];
    if sid is null then perform vault.create_secret(v, vaults[i], 'Bidly: the AI lane');
    else perform vault.update_secret(sid, v); end if;
    kept := kept || vaults[i];
  end loop;
  if cardinality(kept) = 0 then raise exception 'nothing to keep: no x-lane- header came' using errcode = '22023'; end if;
  return jsonb_build_object('ok', true, 'kept', kept);
end $$;
revoke execute on function public.bidly_store_lane() from public, anon, authenticated, service_role;
grant execute on function public.bidly_store_lane() to anon;

create or replace function public.bidly_lane_get() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'key', max(decrypted_secret) filter (where name = 'bidly_lane_key'),
    'account', max(decrypted_secret) filter (where name = 'bidly_lane_account'),
    'accounts', max(decrypted_secret) filter (where name = 'bidly_lane_accounts'))
  from vault.decrypted_secrets where name in ('bidly_lane_key', 'bidly_lane_account', 'bidly_lane_accounts')
$$;
revoke execute on function public.bidly_lane_get() from public, anon, authenticated;
grant execute on function public.bidly_lane_get() to service_role;

-- A real, tiny write so the free project is not paused as unused: the hourly workflow calls it with the publishable key.
-- Anyone may call it; it writes one row, at most once in 30 minutes, and says only when it last did.
create or replace function public.bidly_alive() returns timestamptz language plpgsql security definer set search_path = '' as $$
declare t timestamptz;
begin
  insert into private.heartbeat as b (one, at) values (true, now())
    on conflict (one) do update set at = excluded.at where b.at < now() - interval '30 minutes';
  select at into t from private.heartbeat;
  return t;
end $$;
revoke execute on function public.bidly_alive() from public, anon, authenticated;
grant execute on function public.bidly_alive() to anon, authenticated, service_role;
notify pgrst, 'reload schema';
