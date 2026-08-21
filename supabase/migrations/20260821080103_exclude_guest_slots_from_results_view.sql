-- guest squad slots have no player_id and must not create null rows here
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
where g.status = 'finished'
  and tm.player_id is not null;

alter view public.player_game_results set (security_invoker = on);
