-- anyone on the pitch should be able to run the clock and the scoreboard,
-- creating the match night and the teams stays with admins
drop policy "admin manages games" on public.games;

create policy "members create games"
  on public.games for insert to authenticated with check (true);
create policy "members update games"
  on public.games for update to authenticated using (true) with check (true);
create policy "admin deletes games"
  on public.games for delete to authenticated using ((select public.is_admin()));
