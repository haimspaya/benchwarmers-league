-- =========================================
-- Benchwarmers: weekly football group app
-- =========================================

create extension if not exists "pgcrypto";

-- ---------- players ----------
create table public.players (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name    text not null,
  nickname     text,
  phone        text,
  avatar_url   text,
  position     text check (position in ('GK','DEF','MID','ATT')) default 'MID',
  skill_rating numeric(3,1) not null default 5.0 check (skill_rating between 1 and 10),
  tier         text check (tier in ('A','B','C')) default 'B',
  is_admin     boolean not null default false,
  is_active    boolean not null default true,
  joined_at    timestamptz not null default now(),
  created_at   timestamptz not null default now()
);

-- ---------- matches (weekly game night) ----------
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  match_date   timestamptz not null,
  location     text,
  status       text not null default 'open'
                 check (status in ('open','closed','teams','live','finished','cancelled')),
  max_players  int not null default 18,
  team_size    int not null default 6,
  notes        text,
  created_by   uuid references public.players(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index matches_date_idx on public.matches (match_date desc);

-- ---------- registrations / attendance ----------
create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  match_id   uuid not null references public.matches(id) on delete cascade,
  player_id  uuid not null references public.players(id) on delete cascade,
  status     text not null default 'in' check (status in ('in','out','maybe')),
  attended   boolean,
  is_guest   boolean not null default false,
  guest_name text,
  note       text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (match_id, player_id)
);
create index registrations_match_idx on public.registrations (match_id);
create index registrations_player_idx on public.registrations (player_id);

-- ---------- teams ----------
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  match_id   uuid not null references public.matches(id) on delete cascade,
  name       text not null,
  color      text not null default '#22c55e',
  created_at timestamptz not null default now()
);
create index teams_match_idx on public.teams (match_id);

create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id   uuid not null references public.teams(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  unique (team_id, player_id)
);
create index team_members_team_idx on public.team_members (team_id);

-- ---------- games (individual matches within the night) ----------
create table public.games (
  id uuid primary key default gen_random_uuid(),
  match_id    uuid not null references public.matches(id) on delete cascade,
  team_a_id   uuid not null references public.teams(id) on delete cascade,
  team_b_id   uuid not null references public.teams(id) on delete cascade,
  score_a     int not null default 0,
  score_b     int not null default 0,
  status      text not null default 'pending' check (status in ('pending','live','paused','finished')),
  duration_seconds int not null default 480,
  started_at  timestamptz,
  ended_at    timestamptz,
  elapsed_seconds int not null default 0,
  game_order  int not null default 1,
  created_at  timestamptz not null default now()
);
create index games_match_idx on public.games (match_id);

-- ---------- goals ----------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  game_id    uuid not null references public.games(id) on delete cascade,
  team_id    uuid not null references public.teams(id) on delete cascade,
  player_id  uuid references public.players(id) on delete set null,
  assist_id  uuid references public.players(id) on delete set null,
  minute     int,
  is_own_goal boolean not null default false,
  created_at timestamptz not null default now()
);
create index goals_game_idx on public.goals (game_id);
create index goals_player_idx on public.goals (player_id);

-- ---------- post-match ratings ----------
create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  match_id   uuid not null references public.matches(id) on delete cascade,
  rater_id   uuid not null references public.players(id) on delete cascade,
  player_id  uuid not null references public.players(id) on delete cascade,
  rating     numeric(3,1) not null check (rating between 1 and 10),
  created_at timestamptz not null default now(),
  unique (match_id, rater_id, player_id),
  check (rater_id <> player_id)
);
create index ratings_player_idx on public.ratings (player_id);
create index ratings_match_idx on public.ratings (match_id);

-- ---------- MVP votes ----------
create table public.mvp_votes (
  id uuid primary key default gen_random_uuid(),
  match_id  uuid not null references public.matches(id) on delete cascade,
  voter_id  uuid not null references public.players(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (match_id, voter_id)
);
