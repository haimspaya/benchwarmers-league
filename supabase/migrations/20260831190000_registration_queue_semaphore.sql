-- =====================================================================
-- Twenty phones press "בפנים" in the same second.
--
-- Nothing was ever lost: every registration is its own row, and there is
-- no counter for two writers to overwrite. What was fragile is the ORDER,
-- and the order is the whole game - it decides who is in the fifteen and
-- who waits.
--
-- Until now the queue was `joined_at`, filled with now(). now() is the
-- moment the *transaction opened*, not the moment the row was written, so
-- twenty requests that arrive together can land on the same microsecond.
-- Rows tied on joined_at come back from a sort in whatever order the plan
-- felt like, and that order is free to differ between two runs of the same
-- query: two players both see themselves fifteenth, and a refresh can
-- swap them. A tie at the boundary of max_players is exactly the case a
-- crowded Thursday night produces.
--
-- So the place in the queue stops being a timestamp and becomes a number
-- the database hands out, one at a time. `pg_advisory_xact_lock` is the
-- gate: one writer per match night inside the critical section, everyone
-- else waits their turn - microseconds - and walks out with a number
-- nobody else has. The lock is the transactional kind, so it is released
-- on commit *and* on rollback; a client that dies mid-insert cannot leave
-- the night's registration jammed shut.
--
-- joined_at stays, now purely as "when did they join"; queue_pos is the
-- order.
-- =====================================================================

-- ---------- 1. the number itself ----------
alter table public.registrations add column queue_pos bigint;

-- existing nights keep the order they are being shown in today
with ordered as (
  select id,
         row_number() over (partition by match_id order by joined_at, created_at, id) as rn
  from public.registrations
)
update public.registrations r
   set queue_pos = o.rn
  from ordered o
 where o.id = r.id;

alter table public.registrations alter column queue_pos set not null;

-- Two rows sharing a place in the queue is the bug this migration exists
-- to prevent, so the database refuses to hold one. If the gate below ever
-- fails to do its job the insert fails loudly instead of quietly handing
-- out a duplicate place.
create unique index registrations_queue_pos_key
  on public.registrations (match_id, queue_pos);

-- ---------- 2. the gate ----------
-- Two keys: a constant for this application's use of advisory locks, and
-- the match night. Nights do not block each other.
create or replace function public.lock_match_queue(p_match uuid)
returns void
language sql
security definer
set search_path = public
as $$
  select pg_advisory_xact_lock(hashtext('benchwarmers.registrations'), hashtext(p_match::text));
$$;
revoke all on function public.lock_match_queue(uuid) from anon, authenticated, public;

-- The next free place for a night. Only ever called with the gate held,
-- which is what makes max()+1 safe to read.
create or replace function public.next_queue_pos(p_match uuid)
returns bigint
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(max(queue_pos), 0) + 1
    from public.registrations
   where match_id = p_match;
$$;
revoke all on function public.next_queue_pos(uuid) from anon, authenticated, public;

-- ---------- 3. the slot guard, now handing out places ----------
create or replace function public.guard_registration_slot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare actor uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    -- no JWT (service role, SQL editor, seeds): the row is left as
    -- written, except that it still gets a place in the queue if it did
    -- not bring one
    if actor is not null then
      if new.status = 'in' and not public.registration_window_open(new.match_id) then
        raise exception 'ההרשמה למשחק הזה לא פתוחה כרגע';
      end if;
      new.joined_at := now();
      new.queue_pos := null;
    end if;

    if new.queue_pos is null then
      -- everything from here to commit is one writer at a time
      perform public.lock_match_queue(new.match_id);
      new.queue_pos := public.next_queue_pos(new.match_id);
    end if;

    return new;
  end if;

  -- the identity of a row never changes: a slot cannot be moved onto
  -- another name, and its place in the queue cannot be back-dated
  new.id         := old.id;
  new.match_id   := old.match_id;
  new.player_id  := old.player_id;
  new.is_guest   := old.is_guest;
  new.created_at := old.created_at;

  -- status is the slot itself, so only its owner may hand it back
  if new.status is distinct from old.status then
    if old.is_guest then
      if not public.is_admin() then
        raise exception 'רק מנהל יכול לבטל רישום של אורח';
      end if;
    elsif old.player_id is distinct from actor then
      raise exception 'רק השחקן עצמו יכול לשנות את ההרשמה שלו';
    end if;

    if new.status = 'in' and not public.registration_window_open(new.match_id) then
      raise exception 'ההרשמה למשחק הזה לא פתוחה כרגע';
    end if;
  end if;

  -- everything else about the row (attendance, notes) stays editable by
  -- an admin, but the place in the queue is never rewritten by hand
  if old.status = 'out' and new.status = 'in' then
    -- coming back is a fresh arrival, and it queues behind everyone
    -- currently on the list - through the same gate, for the same reason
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
