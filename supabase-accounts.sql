-- Bowler accounts and saved bowlers for duxbowling.com.
-- Additive: no existing row is changed or removed. Safe to run again.
--
-- How it fits together: accounts are ordinary Supabase Auth users (auth.users). The website's own server is the only
-- thing that writes here, with the service-role key. The browser never talks to Supabase, so these tables have no
-- write policies, and the ones holding codes and sessions can't be read by anyone but the server.

/* ------------------------------------------------------------------ 1. saved bowlers
 * One account can hold a few (a parent keeps the kids' bowlers too). One is the main one: board, profile, lane screens.
 * The picture columns are for lane screens later; the website draws bowlers from the recipe. */
create table if not exists public.dux_avatars (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  kind           text not null default 'bowler-v2' check (kind in ('bowler-v2', 'toy-v1', 'svg-v1', 'lifelike-v1')),
  recipe         jsonb not null check (jsonb_typeof(recipe) = 'object' and pg_column_size(recipe) < 16000),
  recipe_version int not null default 2,
  label          text check (char_length(label) <= 40),
  is_primary     boolean not null default false,
  headshot_path  text,
  fullbody_path  text,
  pose_paths     jsonb not null default '{}'::jsonb,
  sheets         jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index if not exists dux_avatars_one_primary on public.dux_avatars (user_id) where is_primary;
create index if not exists dux_avatars_user on public.dux_avatars (user_id);
drop trigger if exists dux_avatars_updated_at on public.dux_avatars;
create trigger dux_avatars_updated_at before update on public.dux_avatars for each row execute function public.dux_touch_updated_at();
alter table public.dux_avatars enable row level security;
drop policy if exists "avatars: owner reads" on public.dux_avatars;
create policy "avatars: owner reads" on public.dux_avatars for select to authenticated using ((select auth.uid()) = user_id);

/* ------------------------------------------------------------------ 2. what an account needs to know
 * The birth date itself is never stored, only which group it puts someone in. */
alter table public.dux_bowler_profiles
  add column if not exists age_group text check (age_group in ('teen', 'adult')),
  add column if not exists terms_at timestamptz,          -- when they joined and accepted the terms
  add column if not exists show_on_board boolean;         -- null = not asked yet

/* ------------------------------------------------------------------ 3. codes, sessions and limits: server only */
create table if not exists public.dux_email_codes (
  email      text primary key,
  code_hash  text not null,                               -- keyed hash; the code itself is only ever in the email
  tries      int not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create table if not exists public.dux_sessions (
  token_hash   text primary key,                          -- hash of a random cookie value
  user_id      uuid not null references auth.users (id) on delete cascade,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at   timestamptz not null
);
create index if not exists dux_sessions_user on public.dux_sessions (user_id);
create table if not exists public.dux_rate_hits (key text not null, at timestamptz not null default now());
create index if not exists dux_rate_hits_key_at on public.dux_rate_hits (key, at);
create index if not exists dux_rate_hits_at on public.dux_rate_hits (at);
alter table public.dux_email_codes enable row level security;
alter table public.dux_sessions    enable row level security;
alter table public.dux_rate_hits   enable row level security;

/* ------------------------------------------------------------------ 4. functions the server calls */

-- Housekeeping: counts and unfinished sign-ups go after a day, old sessions when they run out. Runs whenever the board is read or a limit is checked.
create or replace function public.dux_tidy() returns void language sql security definer set search_path = '' as $$
  delete from public.dux_rate_hits where at < now() - interval '1 day';
  delete from public.dux_email_codes where expires_at < now() - interval '1 day';
  delete from public.dux_sessions where expires_at < now();
$$;

-- True if this is within p_max per p_seconds, and counts it.
create or replace function public.dux_rate_ok(p_key text, p_max int, p_seconds int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_key, 0));
  perform public.dux_tidy();
  select count(*) into n from public.dux_rate_hits where key = p_key and at > now() - make_interval(secs => p_seconds);
  if n >= p_max then return false; end if;
  insert into public.dux_rate_hits (key) values (p_key);
  return true;
end $$;

-- 'ok' | 'wrong' | 'expired'. Every guess counts, five wrong ones kill the code, and a right one works once.
create or replace function public.dux_use_code(p_email text, p_hash text) returns text
language plpgsql security definer set search_path = '' as $$
declare c public.dux_email_codes;
begin
  select * into c from public.dux_email_codes where email = p_email for update;
  if not found then return 'expired'; end if;
  if c.expires_at < now() or c.tries >= 5 then delete from public.dux_email_codes where email = p_email; return 'expired'; end if;
  if c.code_hash = p_hash then delete from public.dux_email_codes where email = p_email; return 'ok'; end if;
  update public.dux_email_codes set tries = tries + 1 where email = p_email;
  return case when c.tries + 1 >= 5 then 'expired' else 'wrong' end;
end $$;

-- The account behind an email address. joined = finished signing up on the website (age and terms).
create or replace function public.dux_find_account(p_email text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'joined', exists (select 1 from public.dux_bowler_profiles b where b.user_id = u.id and b.terms_at is not null))
  from auth.users u where lower(u.email) = lower(p_email) limit 1
$$;

create or replace function public.dux_join(p_user uuid, p_email text, p_first text, p_last text, p_display text, p_home text, p_age text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, first_name, last_name) values (p_user, p_email, p_first, p_last)
    on conflict (id) do update set email = excluded.email, first_name = excluded.first_name, last_name = excluded.last_name;
  insert into public.dux_bowler_profiles (user_id, display_name, home_alley, age_group, terms_at) values (p_user, p_display, p_home, p_age, now())
    on conflict (user_id) do update set display_name = excluded.display_name, home_alley = coalesce(excluded.home_alley, public.dux_bowler_profiles.home_alley),
      age_group = excluded.age_group, terms_at = coalesce(public.dux_bowler_profiles.terms_at, now());
end $$;

create or replace function public.dux_start_session(p_user uuid, p_token_hash text, p_days int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.dux_sessions (token_hash, user_id, expires_at) values (p_token_hash, p_user, now() + make_interval(days => p_days));
  delete from public.dux_sessions s where s.user_id = p_user and s.token_hash not in (select t.token_hash from public.dux_sessions t where t.user_id = p_user order by t.created_at desc limit 10);
end $$;

-- Who a session belongs to, with their bowlers (main one first), or null. A session that is used stays alive; one left alone runs out.
create or replace function public.dux_session_account(p_token_hash text, p_days int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.dux_sessions; a jsonb;
begin
  select * into s from public.dux_sessions where token_hash = p_token_hash and expires_at > now();
  if not found then return null; end if;
  if s.last_seen_at < now() - interval '1 day' then
    update public.dux_sessions set last_seen_at = now(), expires_at = now() + make_interval(days => p_days) where token_hash = p_token_hash;
  end if;
  select jsonb_build_object('id', u.id, 'email', u.email, 'first_name', p.first_name, 'last_name', p.last_name, 'display_name', b.display_name,
      'home_alley', b.home_alley, 'age_group', b.age_group, 'show_on_board', b.show_on_board, 'joined_at', b.terms_at,
      'voted', exists (select 1 from public.bowler_signups v where lower(v.email) = lower(u.email) and v.status = 'confirmed' and v.games_want is not null),
      'bowlers', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'label', d.label, 'main', d.is_primary, 'recipe', d.recipe) order by d.is_primary desc, d.created_at)
                           from public.dux_avatars d where d.user_id = u.id), '[]'::jsonb))
    into a from auth.users u left join public.profiles p on p.id = u.id left join public.dux_bowler_profiles b on b.user_id = u.id where u.id = s.user_id;
  return a;
end $$;

-- Save a bowler. With p_id: change that one's looks. Without: add it, as the main one if p_main or if it is the first.
-- Null = not theirs, or they already have p_max.
create or replace function public.dux_save_avatar(p_user uuid, p_recipe jsonb, p_version int, p_id uuid default null, p_main boolean default true, p_label text default null, p_max int default 6) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; n int; main boolean;
begin
  if p_id is not null then
    update public.dux_avatars set recipe = p_recipe, recipe_version = p_version, kind = 'bowler-v2', headshot_path = null, fullbody_path = null, pose_paths = '{}', sheets = '{}' where id = p_id and user_id = p_user returning id into v;
    return v;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('dux_avatars:' || p_user::text, 0));
  select count(*) into n from public.dux_avatars where user_id = p_user;
  if n >= p_max then return null; end if;
  main := p_main or n = 0;
  if main then update public.dux_avatars set is_primary = false where user_id = p_user and is_primary; end if;
  insert into public.dux_avatars (user_id, recipe, recipe_version, is_primary, label) values (p_user, p_recipe, p_version, main, p_label) returning id into v;
  return v;
end $$;

create or replace function public.dux_main_avatar(p_user uuid, p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.dux_avatars where id = p_id and user_id = p_user) then return false; end if;
  update public.dux_avatars set is_primary = false where user_id = p_user and is_primary and id <> p_id;
  update public.dux_avatars set is_primary = true where id = p_id;
  return true;
end $$;

create or replace function public.dux_drop_avatar(p_user uuid, p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare main boolean;
begin
  delete from public.dux_avatars where id = p_id and user_id = p_user returning is_primary into main;
  if not found then return false; end if;
  if main then update public.dux_avatars set is_primary = true where id = (select id from public.dux_avatars where user_id = p_user order by updated_at desc limit 1); end if;
  return true;
end $$;

-- The public board: confirmed names from the form, plus adults who chose to show their bowler. No emails leave this function,
-- and an account's own choice always wins over an older tick in the form.
create or replace function public.dux_board(p_limit int default 200) returns jsonb
language sql stable security definer set search_path = '' as $$
  with accounts as (
    select lower(u.email) as email, b.display_name, b.home_alley, b.terms_at, b.show_on_board and b.age_group = 'adult' as shown, a.recipe
    from public.dux_bowler_profiles b join auth.users u on u.id = b.user_id left join public.dux_avatars a on a.user_id = b.user_id and a.is_primary
    where b.terms_at is not null
  ), rows as (
    select coalesce(ac.display_name, s.display_name) as display_name, coalesce(ac.home_alley, s.home_alley) as home_alley, s.created_at, s.games_bowled, case when ac.shown then ac.recipe end as recipe
    from public.bowler_signups s left join accounts ac on ac.email = lower(s.email)
    where s.status = 'confirmed' and coalesce(ac.shown, s.show_on_board)
    union all
    select ac.display_name, ac.home_alley, ac.terms_at, null::text[], ac.recipe from accounts ac
    where ac.shown and not exists (select 1 from public.bowler_signups s where lower(s.email) = ac.email and s.status = 'confirmed')
  )
  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb) from (select * from rows order by created_at desc limit p_limit) r
$$;

/* ------------------------------------------------------------------ 5. who may touch what
 * A signed-in person can read their own rows and nothing else. Every change goes through the website's server. */
revoke all on public.dux_avatars, public.dux_email_codes, public.dux_sessions, public.dux_rate_hits from anon, authenticated;
grant select on public.dux_avatars to authenticated;
grant select, insert, update, delete on public.dux_avatars, public.dux_email_codes, public.dux_sessions, public.dux_rate_hits to service_role;
revoke all on public.profiles, public.dux_bowler_profiles from anon;
revoke insert, update, delete, truncate, references, trigger on public.profiles, public.dux_bowler_profiles from authenticated;
do $$
declare f text;
begin
  foreach f in array array['dux_tidy()', 'dux_rate_ok(text,int,int)', 'dux_use_code(text,text)', 'dux_find_account(text)', 'dux_join(uuid,text,text,text,text,text,text)', 'dux_start_session(uuid,text,int)',
    'dux_session_account(text,int)', 'dux_save_avatar(uuid,jsonb,int,uuid,boolean,text,int)', 'dux_main_avatar(uuid,uuid)', 'dux_drop_avatar(uuid,uuid)', 'dux_board(int)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
