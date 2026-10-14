-- =====================================================================
-- The post-match rating and the player-of-the-night vote are gone.
--
-- Both tables are dropped with everything in them. The admin's
-- players.skill_rating stays - it is what the balanced split runs on, and
-- it never came from these tables.
-- =====================================================================

-- player_stats reads both tables, and `create or replace` cannot take
-- columns away, so it is dropped and rebuilt without avg_rating,
-- rating_count and mvp_count. Nothing else selects from it.
drop view public.player_stats;
create view public.player_stats as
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
) gl on true;

alter view public.player_stats set (security_invoker = on);

drop table public.ratings;
drop table public.mvp_votes;
