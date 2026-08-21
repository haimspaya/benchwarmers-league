-- =====================================================================
-- A slot belongs to whoever took it.
--
-- Until now an admin could delete any registration row, which quietly
-- freed a place in the 15 and let the deleter take it. From here on the
-- only way out of the list is the registrant's own "out", and a guest's
-- place can only be given up by an admin (a guest has no account to
-- press the button with).
-- =====================================================================

-- ---------- 1. queue position, separate from the row's creation time ----------
-- Dropping out gives the place up for good: coming back joins the queue
-- at the end, behind whoever moved up in the meantime.
alter table public.registrations add column joined_at timestamptz not null default now();
update public.registrations set joined_at = created_at;
create index registrations_queue_idx on public.registrations (match_id, joined_at);

-- ---------- 2. the slot guard ----------
create or replace function public.guard_registration_slot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare actor uuid := auth.uid();
begin
  -- no JWT (service role, SQL editor, seeds): leave the row as written
  if actor is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.joined_at := now();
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
  end if;

  -- everything else about the row (attendance, notes) stays editable by
  -- an admin, but the place in the queue is never rewritten by hand
  if old.status = 'out' and new.status = 'in' then
    new.joined_at := now();
  else
    new.joined_at := old.joined_at;
  end if;

  return new;
end;
$$;
revoke all on function public.guard_registration_slot() from anon, authenticated, public;

create trigger registrations_guard_slot
  before insert or update on public.registrations
  for each row execute function public.guard_registration_slot();

-- ---------- 3. deletes: withdraw yourself, or an admin takes back a guest ----------
drop policy "player deletes own registration" on public.registrations;
create policy "player withdraws self or admin removes guest"
  on public.registrations for delete to authenticated
  using (
    player_id = (select auth.uid())
    or (is_guest and (select public.is_admin()))
  );

-- ---------- 4. inserts: yourself, or a guest added by an admin ----------
-- an admin used to be able to insert a registration for any member
drop policy "approved player registers self" on public.registrations;
create policy "approved player registers self or admin adds guest"
  on public.registrations for insert to authenticated
  with check (
    (select public.is_approved())
    and (
      (player_id = (select auth.uid()) and not is_guest)
      or (is_guest and player_id is null and (select public.is_admin()))
    )
  );
