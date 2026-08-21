-- how each team did across the night
create or replace view public.match_team_standings as
with sides as (
  select g.match_id, g.team_a_id as team_id, g.score_a as gf, g.score_b as ga
  from public.games g where g.status = 'finished'
  union all
  select g.match_id, g.team_b_id, g.score_b, g.score_a
  from public.games g where g.status = 'finished'
)
select
  s.match_id,
  s.team_id,
  t.name,
  t.color,
  count(*)                                   as played,
  count(*) filter (where s.gf > s.ga)        as wins,
  count(*) filter (where s.gf = s.ga)        as draws,
  count(*) filter (where s.gf < s.ga)        as losses,
  coalesce(sum(s.gf), 0)                     as goals_for,
  coalesce(sum(s.ga), 0)                     as goals_against,
  count(*) filter (where s.gf > s.ga) * 3
    + count(*) filter (where s.gf = s.ga)    as points
from sides s
join public.teams t on t.id = s.team_id
group by s.match_id, s.team_id, t.name, t.color;

-- one row per match night for the history list
create or replace view public.match_summary as
select
  m.id,
  m.match_date,
  m.location,
  m.status,
  m.max_players,
  (select count(*) from public.registrations r where r.match_id = m.id and r.status = 'in')  as registered,
  (select count(*) from public.registrations r where r.match_id = m.id and r.attended is true) as attended,
  (select count(*) from public.games g where g.match_id = m.id and g.status = 'finished')     as games_played,
  (select count(*) from public.teams t where t.match_id = m.id)                               as team_count,
  (select s.name from public.match_team_standings s
    where s.match_id = m.id
    order by s.points desc, (s.goals_for - s.goals_against) desc, s.goals_for desc
    limit 1)                                                                                  as winner_team,
  (select s.color from public.match_team_standings s
    where s.match_id = m.id
    order by s.points desc, (s.goals_for - s.goals_against) desc, s.goals_for desc
    limit 1)                                                                                  as winner_color
from public.matches m;

alter view public.match_team_standings set (security_invoker = on);
alter view public.match_summary        set (security_invoker = on);
