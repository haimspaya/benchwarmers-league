-- =====================================================================
-- Registration opens and closes by the clock, not by hand.
--
-- The league keeps one recurring rule ("opens Thursday at 21:00, closes
-- at 00:00 on the day of the match"); every match night carries the two
-- concrete timestamps that rule produced, so an admin can still move the
-- window for a single night without touching the rule.
-- =====================================================================

alter table public.matches
  add column registration_opens_at  timestamptz,
  add column registration_closes_at timestamptz;

-- ---------- the recurring rule, one row for the whole league ----------
create table public.league_settings (
  id                boolean primary key default true check (id),
  reg_open_weekday  int  not null default 4 check (reg_open_weekday between 0 and 6), -- 0 = Sunday
  reg_open_time     time not null default '21:00',
  reg_close_time    time not null default '00:00',  -- on the day of the match
  updated_at        timestamptz not null default now(),
  updated_by        uuid references public.players(id) on delete set null
);
insert into public.league_settings (id) values (true);

alter table public.league_settings enable row level security;

create policy "settings readable by approved members"
  on public.league_settings for select to authenticated
  using ((select public.is_approved()));

create policy "admin edits settings"
  on public.league_settings for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create trigger league_settings_touch
  before update on public.league_settings
  for each row execute function public.touch_updated_at();

-- ---------- is this match taking names right now? ----------
create or replace function public.registration_window_open(match_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select m.status = 'open'
     and (m.registration_opens_at  is null or now() >= m.registration_opens_at)
     and (m.registration_closes_at is null or now() <  m.registration_closes_at)
  from public.matches m
  where m.id = match_id;
$$;
revoke all on function public.registration_window_open(uuid) from anon, public;
grant execute on function public.registration_window_open(uuid) to authenticated;

-- ---------- the guard now also watches the clock ----------
-- Joining the list needs an open window - nobody, admins included, gets
-- in before it opens or after it shuts. Dropping out is always allowed:
-- someone who cannot make it should be able to free their place at any
-- hour, and that is the only way a place is ever freed.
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
    if new.status = 'in' and not public.registration_window_open(new.match_id) then
      raise exception 'ההרשמה למשחק הזה לא פתוחה כרגע';
    end if;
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

    if new.status = 'in' and not public.registration_window_open(new.match_id) then
      raise exception 'ההרשמה למשחק הזה לא פתוחה כרגע';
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
