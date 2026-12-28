-- Dux Lanes, the game at duxbowling.com/play: bowlers' records, finished games, unlocked items and sponsor spots.
-- Run after supabase-accounts.sql. Additive: no existing row is changed or removed. Safe to run again.
--
-- Same rules as accounts: only the website's own server writes here, with the service-role key. The browser never reads or
-- writes these tables. Live play between phones goes over Realtime channels and is never stored.

/* ------------------------------------------------------------------ 1. one record per account
 * stats is the object public/play/rewards.js keeps: points, totals, bests and awards. The server works it out by replaying each
 * finished game, so a browser can't write its own awards. v goes up by one with each game. */
create table if not exists public.dux_play_stats (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  stats      jsonb not null check (jsonb_typeof(stats) = 'object' and pg_column_size(stats) < 16000),
  v          int not null default 1,
  updated_at timestamptz not null default now()
);

/* ------------------------------------------------------------------ 2. finished games */
create table if not exists public.dux_play_games (
  user_id   uuid not null references auth.users (id) on delete cascade,
  game_id   text not null check (char_length(game_id) between 4 and 24),
  form      text not null check (form in ('tenpin', 'duckpin', 'rbduck', 'candlepin', 'fivepin', 'ninepin', 'texas9')),
  mode      text not null check (mode in ('standard', 'practice', 'hunt', 'spare', 'derby', 'golf', 'notap', 'trip', 'ville')),
  length    int not null default 10,                      -- frames; holes in golf; pins that count as all ten in no tap; turns on a Road Trip (0: last one driving); pins to win Duxville
  bowlers   int not null default 1 check (bowlers between 1 and 6),
  score     int not null,
  strikes   int not null default 0,
  spares    int not null default 0,
  pins      int not null default 0,
  won       boolean not null default false,
  venue     text not null default 'online' check (venue in ('online', 'lane')), -- 'lane' is for games bowled on real Dux lanes later
  played_at timestamptz not null default now(),
  primary key (user_id, game_id)
);
-- Games added since the table was first made (December 28, 2026: notap, trip and ville). A table that already exists keeps its old list, so set it again.
alter table public.dux_play_games drop constraint if exists dux_play_games_mode_check;
alter table public.dux_play_games add constraint dux_play_games_mode_check check (mode in ('standard', 'practice', 'hunt', 'spare', 'derby', 'golf', 'notap', 'trip', 'ville'));
create index if not exists dux_play_games_recent on public.dux_play_games (user_id, played_at desc);
create index if not exists dux_play_games_best on public.dux_play_games (form, mode, length, score desc);

/* ------------------------------------------------------------------ 3. things given to someone by name
 * Levels and awards open most items by themselves. This is for the rest: the digital twin of something they bought, or a gift. */
create table if not exists public.dux_play_items (
  user_id    uuid not null references auth.users (id) on delete cascade,
  item       text not null check (item ~ '^[a-z0-9-]{2,40}$'),
  source     text not null check (source in ('merch', 'gift')),
  note       text check (char_length(note) <= 120),       -- an order number, say
  created_at timestamptz not null default now(),
  primary key (user_id, item)
);

/* ------------------------------------------------------------------ 4. sponsor spots
 * A row shows while it is active and inside its dates. image is a file on this site, such as /ads/acme.png. */
create table if not exists public.dux_play_ads (
  id         text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name       text not null check (char_length(name) <= 28),
  line       text not null default '' check (char_length(line) <= 40),
  url        text check (url ~ '^https://' and char_length(url) <= 300),
  image      text check (image ~ '^/[A-Za-z0-9_./-]+\.(png|jpg|jpeg|webp|svg)$'),
  bg         text not null default '#efe2c4' check (bg ~ '^#[0-9A-Fa-f]{6}$'),
  ink        text not null default '#141a30' check (ink ~ '^#[0-9A-Fa-f]{6}$'),
  accent     text not null default '#d96a29' check (accent ~ '^#[0-9A-Fa-f]{6}$'),
  spots      text[] not null default array['mask', 'wall', 'screens', 'card'] check (spots <@ array['mask', 'wall', 'screens', 'card']),
  starts_on  date not null default current_date,
  ends_on    date,
  active     boolean not null default false,              -- nothing shows until you switch it on
  notes      text,                                        -- for you: who bought it, for how much
  created_at timestamptz not null default now()
);
/** Plain totals for each day. Nothing about who was looking. */
create table if not exists public.dux_play_ad_days (
  ad_id text not null references public.dux_play_ads (id) on delete cascade,
  day   date not null default current_date,
  views int not null default 0,
  taps  int not null default 0,
  primary key (ad_id, day)
);

alter table public.dux_play_stats enable row level security;
alter table public.dux_play_games enable row level security;
alter table public.dux_play_items enable row level security;
alter table public.dux_play_ads enable row level security;
alter table public.dux_play_ad_days enable row level security;

/* ------------------------------------------------------------------ 5. what the server calls */
/** One bowler's record and gifts. stats is null until their first game. */
create or replace function public.dux_play_me(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'stats', (select s.stats from public.dux_play_stats s where s.user_id = p_user),
    'v', coalesce((select s.v from public.dux_play_stats s where s.user_id = p_user), 0),
    'given', coalesce((select jsonb_agg(i.item order by i.created_at) from public.dux_play_items i where i.user_id = p_user), '[]'::jsonb))
$$;

/** Save a finished game and the new record together. 'again' means another game got in first: read the record and work it out again. */
create or replace function public.dux_play_save(p_user uuid, p_v int, p_stats jsonb, p_game jsonb default null) returns text
language plpgsql security definer set search_path = '' as $$
declare now_v int;
begin
  perform pg_advisory_xact_lock(hashtextextended('dux_play' || p_user::text, 0));
  select s.v into now_v from public.dux_play_stats s where s.user_id = p_user;
  if coalesce(now_v, 0) <> p_v then return 'again'; end if;
  if p_game is not null then
    insert into public.dux_play_games (user_id, game_id, form, mode, length, bowlers, score, strikes, spares, pins, won)
    values (p_user, p_game->>'id', p_game->>'form', p_game->>'mode', (p_game->>'length')::int, (p_game->>'bowlers')::int, (p_game->>'score')::int,
      (p_game->>'strikes')::int, (p_game->>'spares')::int, (p_game->>'pins')::int, (p_game->>'won')::boolean)
    on conflict (user_id, game_id) do nothing;
    if not found then return 'seen'; end if;              -- the same game sent twice counts once
  end if;
  insert into public.dux_play_stats as s (user_id, stats, v) values (p_user, p_stats, 1)
    on conflict (user_id) do update set stats = excluded.stats, v = s.v + 1, updated_at = now();
  return 'ok';
end $$;

/** The sponsors showing today. */
create or replace function public.dux_play_ads_now() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'line', a.line, 'url', a.url, 'image', a.image, 'bg', a.bg, 'ink', a.ink, 'accent', a.accent, 'spots', a.spots) order by a.created_at), '[]'::jsonb)
  from public.dux_play_ads a where a.active and a.starts_on <= current_date and (a.ends_on is null or a.ends_on >= current_date)
$$;

/** Add up views and taps. p_seen: [{ "id", "views", "taps" }]. Unknown or finished ads are ignored. */
create or replace function public.dux_play_ad_seen(p_seen jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.dux_play_ad_days as d (ad_id, day, views, taps)
  select a.id, current_date, least(sum((x->>'views')::int), 50), least(sum((x->>'taps')::int), 10)
  from jsonb_array_elements(p_seen) x join public.dux_play_ads a on a.id = x->>'id' and a.active and a.starts_on <= current_date and (a.ends_on is null or a.ends_on >= current_date)
  group by a.id
  on conflict (ad_id, day) do update set views = d.views + excluded.views, taps = d.taps + excluded.taps
$$;

/* ------------------------------------------------------------------ 6. who may touch what: the server, and nobody else */
revoke all on public.dux_play_stats, public.dux_play_games, public.dux_play_items, public.dux_play_ads, public.dux_play_ad_days from anon, authenticated;
grant select, insert, update, delete on public.dux_play_stats, public.dux_play_games, public.dux_play_items, public.dux_play_ads, public.dux_play_ad_days to service_role;
do $$
declare f text;
begin
  foreach f in array array['dux_play_me(uuid)', 'dux_play_save(uuid,int,jsonb,jsonb)', 'dux_play_ads_now()', 'dux_play_ad_seen(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
