-- =====================================================================
-- Performance rating becomes an admin job.
--
-- The 1-10 rating feeds the balanced split, so it stays with the people
-- who run the league. Player-of-the-night is still everybody's vote.
-- =====================================================================

drop policy "approved player rates others" on public.ratings;
create policy "admin rates players"
  on public.ratings for insert to authenticated
  with check (rater_id = (select auth.uid()) and (select public.is_admin()));

drop policy "player updates own rating" on public.ratings;
create policy "admin updates own rating"
  on public.ratings for update to authenticated
  using (rater_id = (select auth.uid()) and (select public.is_admin()))
  with check (rater_id = (select auth.uid()) and (select public.is_admin()));
