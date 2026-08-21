alter view public.player_game_results set (security_invoker = on);
alter view public.player_stats      set (security_invoker = on);

alter table public.players       enable row level security;
alter table public.matches       enable row level security;
alter table public.registrations enable row level security;
alter table public.teams         enable row level security;
alter table public.team_members  enable row level security;
alter table public.games         enable row level security;
alter table public.goals         enable row level security;
alter table public.ratings       enable row level security;
alter table public.mvp_votes     enable row level security;

-- ---------- players ----------
create policy "players readable by members"
  on public.players for select to authenticated using (true);

create policy "player updates own profile"
  on public.players for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "admin manages players"
  on public.players for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------- matches ----------
create policy "matches readable by members"
  on public.matches for select to authenticated using (true);

create policy "admin manages matches"
  on public.matches for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------- registrations ----------
create policy "registrations readable by members"
  on public.registrations for select to authenticated using (true);

create policy "player registers self"
  on public.registrations for insert to authenticated
  with check (player_id = (select auth.uid()) or (select public.is_admin()));

create policy "player updates own registration"
  on public.registrations for update to authenticated
  using (player_id = (select auth.uid()) or (select public.is_admin()))
  with check (player_id = (select auth.uid()) or (select public.is_admin()));

create policy "player deletes own registration"
  on public.registrations for delete to authenticated
  using (player_id = (select auth.uid()) or (select public.is_admin()));

-- ---------- teams / team_members ----------
create policy "teams readable by members"
  on public.teams for select to authenticated using (true);
create policy "admin manages teams"
  on public.teams for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "team members readable"
  on public.team_members for select to authenticated using (true);
create policy "admin manages team members"
  on public.team_members for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------- games ----------
create policy "games readable by members"
  on public.games for select to authenticated using (true);
create policy "admin manages games"
  on public.games for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------- goals: any attending member can log during the game ----------
create policy "goals readable by members"
  on public.goals for select to authenticated using (true);
create policy "members log goals"
  on public.goals for insert to authenticated with check (true);
create policy "members edit goals"
  on public.goals for update to authenticated using (true) with check (true);
create policy "members delete goals"
  on public.goals for delete to authenticated using (true);

-- ---------- ratings ----------
create policy "ratings readable by members"
  on public.ratings for select to authenticated using (true);
create policy "player rates others"
  on public.ratings for insert to authenticated
  with check (rater_id = (select auth.uid()));
create policy "player updates own rating"
  on public.ratings for update to authenticated
  using (rater_id = (select auth.uid())) with check (rater_id = (select auth.uid()));
create policy "player deletes own rating"
  on public.ratings for delete to authenticated
  using (rater_id = (select auth.uid()) or (select public.is_admin()));

-- ---------- mvp votes ----------
create policy "mvp readable by members"
  on public.mvp_votes for select to authenticated using (true);
create policy "player votes mvp"
  on public.mvp_votes for insert to authenticated
  with check (voter_id = (select auth.uid()));
create policy "player updates own mvp vote"
  on public.mvp_votes for update to authenticated
  using (voter_id = (select auth.uid())) with check (voter_id = (select auth.uid()));
create policy "player deletes own mvp vote"
  on public.mvp_votes for delete to authenticated
  using (voter_id = (select auth.uid()));
