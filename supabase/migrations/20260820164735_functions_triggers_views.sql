-- auto-create player profile on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.players (id, full_name, nickname)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'nickname'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- admin check helper (security definer avoids RLS recursion)
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce((select is_admin from public.players where id = auth.uid()), false);
$$;

-- updated_at
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;

create trigger registrations_touch
  before update on public.registrations
  for each row execute function public.touch_updated_at();

-- keep game score in sync with goals
create or replace function public.sync_game_score()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare gid uuid;
begin
  gid := coalesce(new.game_id, old.game_id);
  update public.games g
  set score_a = (select count(*) from public.goals x where x.game_id = gid and x.team_id = g.team_a_id),
      score_b = (select count(*) from public.goals x where x.game_id = gid and x.team_id = g.team_b_id)
  where g.id = gid;
  return null;
end;
$$;

create trigger goals_sync_score
  after insert or update or delete on public.goals
  for each row execute function public.sync_game_score();

-- ============ VIEWS ============

-- per player, per finished game: win / draw / loss
create or replace view public.player_game_results as
select
  tm.player_id,
  g.id            as game_id,
  g.match_id,
  tm.team_id,
  case when tm.team_id = g.team_a_id then g.score_a else g.score_b end as goals_for,
  case when tm.team_id = g.team_a_id then g.score_b else g.score_a end as goals_against,
  case
    when (case when tm.team_id = g.team_a_id then g.score_a else g.score_b end) >
         (case when tm.team_id = g.team_a_id then g.score_b else g.score_a end) then 'win'
    when (case when tm.team_id = g.team_a_id then g.score_a else g.score_b end) <
         (case when tm.team_id = g.team_a_id then g.score_b else g.score_a end) then 'loss'
    else 'draw'
  end as result
from public.games g
join public.team_members tm on tm.team_id in (g.team_a_id, g.team_b_id)
where g.status = 'finished';

-- headline stats per player
create or replace view public.player_stats as
select
  p.id                         as player_id,
  p.full_name,
  p.nickname,
  p.avatar_url,
  p.position,
  p.tier,
  p.skill_rating,
  p.is_active,
  p.joined_at,
  coalesce(a.matches_registered, 0)  as matches_registered,
  coalesce(a.matches_attended, 0)    as matches_attended,
  coalesce(t.total_matches, 0)       as total_matches_since_joining,
  case when coalesce(t.total_matches,0) = 0 then 0
       else round(coalesce(a.matches_attended,0)::numeric / t.total_matches * 100, 0)
  end                                as attendance_pct,
  coalesce(r.wins, 0)                as wins,
  coalesce(r.draws, 0)               as draws,
  coalesce(r.losses, 0)              as losses,
  coalesce(r.games_played, 0)        as games_played,
  case when coalesce(r.games_played,0) = 0 then 0
       else round(coalesce(r.wins,0)::numeric / r.games_played * 100, 0)
  end                                as win_pct,
  coalesce(gl.goals, 0)              as goals,
  coalesce(gl.assists, 0)            as assists,
  coalesce(rt.avg_rating, 0)         as avg_rating,
  coalesce(rt.rating_count, 0)       as rating_count,
  coalesce(mv.mvp_count, 0)          as mvp_count,
  a.last_attended
from public.players p
left join lateral (
  select
    count(*) filter (where reg.status = 'in')                   as matches_registered,
    count(*) filter (where reg.attended is true)                as matches_attended,
    max(m.match_date) filter (where reg.attended is true)       as last_attended
  from public.registrations reg
  join public.matches m on m.id = reg.match_id
  where reg.player_id = p.id
) a on true
left join lateral (
  select count(*) as total_matches
  from public.matches m
  where m.status = 'finished' and m.match_date >= p.joined_at
) t on true
left join lateral (
  select
    count(*)                                as games_played,
    count(*) filter (where result = 'win')  as wins,
    count(*) filter (where result = 'draw') as draws,
    count(*) filter (where result = 'loss') as losses
  from public.player_game_results pgr
  where pgr.player_id = p.id
) r on true
left join lateral (
  select
    (select count(*) from public.goals x where x.player_id = p.id and not x.is_own_goal) as goals,
    (select count(*) from public.goals x where x.assist_id = p.id)                        as assists
) gl on true
left join lateral (
  select round(avg(rating), 1) as avg_rating, count(*) as rating_count
  from public.ratings rr where rr.player_id = p.id
) rt on true
left join lateral (
  select count(*) as mvp_count from public.mvp_votes v where v.player_id = p.id
) mv on true;
