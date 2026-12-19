-- Bidly accounts. One row per member, and one row per thing a member keeps (their choices, saved tenders and so on).
-- Every table is closed by default; a member can reach only their own rows.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  created_at timestamptz not null default now()
);
create table public.user_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null check (key in ('prefs', 'saved', 'briefs', 'follow', 'watch', 'labour', 'estimate', 'compare', 'pro')),
  value jsonb not null check (pg_column_size(value) < 200000),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.profiles enable row level security;
alter table public.user_state enable row level security;
create policy "a member reads their own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "a member reads their own state" on public.user_state for select to authenticated using (user_id = (select auth.uid()));
create policy "a member adds their own state" on public.user_state for insert to authenticated with check (user_id = (select auth.uid()));
create policy "a member changes their own state" on public.user_state for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "a member removes their own state" on public.user_state for delete to authenticated using (user_id = (select auth.uid()));
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.user_state to authenticated;
-- A profile is made the moment someone signs up. The plan can be changed only by the server, never by the member.
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
-- A member can delete their own account and everything kept for it.
create function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = (select auth.uid());
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
