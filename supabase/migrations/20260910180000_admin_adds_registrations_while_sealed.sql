-- =====================================================================
-- An admin can put a name on the list before the window opens.
--
-- The slot guard shuts the door on everyone equally - opens_at has not
-- passed, so status='in' is refused. That is right for members; the race
-- must start clean. But the admin runs the night: they seed the regulars,
-- take a name over WhatsApp, fix a mistake after the list closed. So the
-- window check now yields to is_admin(), on the insert and on the
-- out -> in return alike. Everything else the guard protects still holds
-- for an admin: no moving a slot onto another name, no back-dating a
-- place in the queue - a name an admin adds early still queues in the
-- order it was added.
--
-- This also lets an admin flip an existing row's status (an "out" regular
-- the admin is pulling back in). An admin could already delete any row;
-- being able to set its status is the smaller power, and the one the
-- "add to the list" button needs.
-- =====================================================================

create or replace function public.guard_registration_slot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare actor uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    if actor is not null then
      if new.status = 'in'
         and not public.registration_window_open(new.match_id)
         and not public.is_admin() then
        raise exception 'ההרשמה למשחק הזה לא פתוחה כרגע';
      end if;
      new.joined_at := now();
      new.queue_pos := null;
    end if;

    if new.queue_pos is null then
      perform public.lock_match_queue(new.match_id);
      new.queue_pos := public.next_queue_pos(new.match_id);
    end if;

    return new;
  end if;

  new.id         := old.id;
  new.match_id   := old.match_id;
  new.player_id  := old.player_id;
  new.is_guest   := old.is_guest;
  new.created_at := old.created_at;

  if new.status is distinct from old.status then
    if old.is_guest then
      if not public.is_admin() then
        raise exception 'רק מנהל יכול לבטל רישום של אורח';
      end if;
    elsif old.player_id is distinct from actor and not public.is_admin() then
      raise exception 'רק השחקן עצמו יכול לשנות את ההרשמה שלו';
    end if;

    if new.status = 'in'
       and not public.registration_window_open(new.match_id)
       and not public.is_admin() then
      raise exception 'ההרשמה למשחק הזה לא פתוחה כרגע';
    end if;
  end if;

  if old.status = 'out' and new.status = 'in' then
    perform public.lock_match_queue(old.match_id);
    new.queue_pos := public.next_queue_pos(old.match_id);
    new.joined_at := now();
  else
    new.queue_pos := old.queue_pos;
    new.joined_at := old.joined_at;
  end if;

  return new;
end;
$$;
revoke all on function public.guard_registration_slot() from anon, authenticated, public;

-- ---------- the insert policy grows a third arm ----------
-- Since "A slot belongs to whoever took it" an admin could insert only a
-- guest row. Seeding members is the whole point of the early-add button,
-- so an admin may now insert a registration for any member too. The guard
-- still refuses to back-date its place in the queue.
drop policy "approved player registers self or admin adds guest" on public.registrations;
create policy "approved player registers self or admin adds anyone"
  on public.registrations for insert to authenticated
  with check (
    (select public.is_approved())
    and (
      (player_id = (select auth.uid()) and not is_guest)
      or (is_guest and player_id is null and (select public.is_admin()))
      or (not is_guest and player_id is not null and (select public.is_admin()))
    )
  );
