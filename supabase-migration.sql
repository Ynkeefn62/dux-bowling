-- Dux Bowling website tables. Already applied to the "duxbowling" project
-- (qqsilzezvuxsdtzaxbzn) on 2026-08-29. Kept here for reference.
create table if not exists public.alley_interest (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  contact_name text not null, email text not null, phone text, role text,
  alley_name text not null, location text, years text,
  duckpin_lanes int, tenpin_lanes int,
  satisfaction int check (satisfaction is null or (satisfaction between 1 and 10)),
  experience text, downtime text, leagues text, third_party text, maintenance text,
  like_dislike text, one_feature text, startup text, meet text, anything_else text
);
alter table public.alley_interest enable row level security;
-- Deliberately no anon policies: only the server (service-role key) reads or writes.

create table if not exists public.bowler_signups (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null, email text not null unique, home_alley text,
  display_name text not null, show_on_board boolean not null default true
);
alter table public.bowler_signups enable row level security;
create index if not exists bowler_signups_board_idx
  on public.bowler_signups (show_on_board, created_at desc);

-- ---- Double opt-in confirmation (applied 2026-08-29) ----
alter table public.alley_interest
  add column if not exists status text not null default 'pending',
  add column if not exists confirm_token uuid not null default gen_random_uuid(),
  add column if not exists confirmed_at timestamptz;
alter table public.bowler_signups
  add column if not exists status text not null default 'pending',
  add column if not exists confirm_token uuid not null default gen_random_uuid(),
  add column if not exists confirmed_at timestamptz;
alter table public.investor_interest
  add column if not exists status text not null default 'pending',
  add column if not exists confirm_token uuid not null default gen_random_uuid(),
  add column if not exists confirmed_at timestamptz;
create unique index if not exists alley_interest_token_idx on public.alley_interest (confirm_token);
create unique index if not exists bowler_signups_token_idx on public.bowler_signups (confirm_token);
create unique index if not exists investor_interest_token_idx on public.investor_interest (confirm_token);

-- ---- New form fields (applied 2026-09-03) ----
alter table public.alley_interest
  add column if not exists role_other text,
  add column if not exists zip text,
  add column if not exists replace_timing text,
  add column if not exists price_expectation text,
  add column if not exists software_interest text,
  add column if not exists feedback_culture text;
alter table public.bowler_signups
  add column if not exists frequency text,
  add column if not exists leagues text,
  add column if not exists tournaments text;

-- ---- Every form of bowling (applied 2026-11-30) ----
alter table public.alley_interest
  add column if not exists games_now jsonb,          -- lanes per game run today, e.g. {"duckpin": 12, "tenpin": 24}
  add column if not exists games_now_other text,     -- any game not in our list
  add column if not exists machines_now text,        -- which pinsetters they run today
  add column if not exists games_add text[],         -- games they would want to offer
  add column if not exists first_add text,           -- the one they would add first
  add column if not exists switch_use text,          -- how they would use lanes that switch games
  add column if not exists switch_concerns text;     -- what would make switching worth it, or worry them
alter table public.bowler_signups
  add column if not exists games_bowled text[],      -- games they bowl now
  add column if not exists games_want text[];        -- games they want on their lane

-- ---- Bowler accounts and saved bowlers: see supabase-accounts.sql ----
