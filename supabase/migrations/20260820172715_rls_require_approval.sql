-- A pending member may read only their own profile row, so the app can show
-- the waiting screen. Everything else in the league is closed to them.
drop policy "players readable by members" on public.players;
create policy "players readable by approved members"
  on public.players for select to authenticated
  using (id = (select auth.uid()) or (select public.is_approved()));

drop policy "matches readable by members" on public.matches;
create policy "matches readable by approved members"
  on public.matches for select to authenticated
  using ((select public.is_approved()));

drop policy "registrations readable by members" on public.registrations;
create policy "registrations readable by approved members"
  on public.registrations for select to authenticated
  using ((select public.is_approved()));

drop policy "teams readable by members" on public.teams;
create policy "teams readable by approved members"
  on public.teams for select to authenticated
  using ((select public.is_approved()));

drop policy "team members readable" on public.team_members;
create policy "team members readable by approved"
  on public.team_members for select to authenticated
  using ((select public.is_approved()));

drop policy "games readable by members" on public.games;
create policy "games readable by approved members"
  on public.games for select to authenticated
  using ((select public.is_approved()));

drop policy "goals readable by members" on public.goals;
create policy "goals readable by approved members"
  on public.goals for select to authenticated
  using ((select public.is_approved()));

drop policy "ratings readable by members" on public.ratings;
create policy "ratings readable by approved members"
  on public.ratings for select to authenticated
  using ((select public.is_approved()));

drop policy "mvp readable by members" on public.mvp_votes;
create policy "mvp readable by approved members"
  on public.mvp_votes for select to authenticated
  using ((select public.is_approved()));

-- ---------- writes also require approval ----------
drop policy "player registers self" on public.registrations;
create policy "approved player registers self"
  on public.registrations for insert to authenticated
  with check (
    (player_id = (select auth.uid()) and (select public.is_approved()))
    or (select public.is_admin())
  );

drop policy "player updates own registration" on public.registrations;
create policy "approved player updates own registration"
  on public.registrations for update to authenticated
  using (
    (player_id = (select auth.uid()) and (select public.is_approved()))
    or (select public.is_admin())
  )
  with check (
    (player_id = (select auth.uid()) and (select public.is_approved()))
    or (select public.is_admin())
  );

drop policy "members log goals" on public.goals;
create policy "approved members log goals"
  on public.goals for insert to authenticated
  with check ((select public.is_approved()));

drop policy "members edit goals" on public.goals;
create policy "approved members edit goals"
  on public.goals for update to authenticated
  using ((select public.is_approved())) with check ((select public.is_approved()));

drop policy "members delete goals" on public.goals;
create policy "approved members delete goals"
  on public.goals for delete to authenticated
  using ((select public.is_approved()));

drop policy "members create games" on public.games;
create policy "approved members create games"
  on public.games for insert to authenticated
  with check ((select public.is_approved()));

drop policy "members update games" on public.games;
create policy "approved members update games"
  on public.games for update to authenticated
  using ((select public.is_approved())) with check ((select public.is_approved()));

drop policy "player rates others" on public.ratings;
create policy "approved player rates others"
  on public.ratings for insert to authenticated
  with check (rater_id = (select auth.uid()) and (select public.is_approved()));

drop policy "player votes mvp" on public.mvp_votes;
create policy "approved player votes mvp"
  on public.mvp_votes for insert to authenticated
  with check (voter_id = (select auth.uid()) and (select public.is_approved()));
