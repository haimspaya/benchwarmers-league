-- =====================================================================
-- The list stays sealed until registration opens.
--
-- Until now the window only decided who could *join*; the names already
-- on the list were readable the whole week. The league wants the race to
-- start clean: for a Tuesday match whose window opens Sunday 21:00,
-- nobody sees who signed up until 21:00 strikes.
--
-- Two things change:
--   * a member reads another player's registration row only once the
--     window has opened (or the night has left 'open' - closed, teams,
--     live, finished all stay fully visible). Your own row is always
--     visible, so the app can still tell you that you are in.
--   * an admin sees everything, always, to set the night up.
--   * match_summary's headline count is taken with a definer function so
--     the history list is not skewed by the reader's narrowed view.
-- =====================================================================

-- ---------- is the list open for reading yet? ----------
create or replace function public.registration_list_visible(match_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select m.status <> 'open'
      or m.registration_opens_at is null
      or now() >= m.registration_opens_at
  from public.matches m
  where m.id = match_id;
$$;
revoke all on function public.registration_list_visible(uuid) from anon, public;
grant execute on function public.registration_list_visible(uuid) to authenticated;

-- ---------- the read policy now watches the same clock ----------
drop policy "registrations readable by approved members" on public.registrations;
create policy "registrations readable by approved members"
  on public.registrations for select to authenticated
  using (
    (select public.is_approved())
    and (
      player_id = (select auth.uid())
      or (select public.is_admin())
      or (select public.registration_list_visible(match_id))
    )
  );

-- ---------- keep the history count honest ----------
-- match_summary runs security_invoker, so its "registered" subquery would
-- now count only the rows the reader may see. The number is a headline,
-- not a name list, so it is taken past the policy with a definer function.
create or replace function public.match_registered_count(match_id uuid)
returns bigint
language sql
security definer
stable
set search_path = public
as $$
  select count(*)
  from public.registrations r
  where r.match_id = match_registered_count.match_id
    and r.status = 'in';
$$;
revoke all on function public.match_registered_count(uuid) from anon, public;
grant execute on function public.match_registered_count(uuid) to authenticated;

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
  public.match_registered_count(m.id)                                                         as registered,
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
