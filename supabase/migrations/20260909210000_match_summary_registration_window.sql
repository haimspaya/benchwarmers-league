-- =====================================================================
-- The history list needs to know when the list opens.
--
-- `matches.status = 'open'` means the night is on - not cancelled, not
-- finished. Whether it is taking names right now is a different question,
-- answered by registration_opens_at / registration_closes_at, and the
-- badge was reading the first as if it were the second: a night whose
-- registration opens on Thursday sat under a green "הרשמה פתוחה" while
-- the tab below it correctly said it opens on Thursday.
--
-- The two moments were simply not in the view, so carry them through.
-- =====================================================================

-- `create or replace` cannot slot a column in mid-list, and appending the two
-- moments after winner_color would read as an afterthought - they belong next
-- to the status they qualify. Nothing else selects from this view, so it is
-- dropped and rebuilt.
drop view public.match_summary;
create view public.match_summary as
select
  m.id,
  m.match_date,
  m.location,
  m.status,
  m.max_players,
  m.registration_opens_at,
  m.registration_closes_at,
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

alter view public.match_summary set (security_invoker = on);
