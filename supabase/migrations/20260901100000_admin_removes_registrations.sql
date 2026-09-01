-- =====================================================================
-- An admin can take a name off the list.
--
-- This reverses, deliberately, the rule from "A registration slot belongs
-- to whoever took it": until now the only way out of the list was the
-- registrant's own "out", and an admin could only take back a guest. That
-- rule was there because deleting someone else's row quietly frees a place
-- in the fifteen for whoever pressed the button.
--
-- The group wants the removal anyway - people register and vanish, and
-- somebody has to be able to clear them - so the check moves from "nobody
-- can" to "an admin can, and the app says whose place it is before it
-- goes". Everything else about a slot still holds: an admin cannot change
-- someone's status, cannot move a slot onto another name, and cannot
-- back-date a place in the queue. Removing is now the one thing they can
-- do to a row that is not theirs, and it is all-or-nothing - the row goes,
-- and everyone behind it moves up a place.
-- =====================================================================

drop policy "player withdraws self or admin removes guest" on public.registrations;
create policy "player withdraws self or admin removes anyone"
  on public.registrations for delete to authenticated
  using (
    player_id = (select auth.uid())
    or (select public.is_admin())
  );
