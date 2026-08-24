-- =========================================================================
-- Accounts are keyed by phone number, not email.
--
-- Supabase Auth still insists on an email, so the app builds a synthetic one
-- from the number (0501234567@benchwarmers.local). Nobody ever sees it and no
-- mail is ever sent to it - email confirmations are off. The number the player
-- actually typed is carried in the signup metadata and lands on players.phone.
-- =========================================================================

-- ---------- one account per number ----------
-- auth.users.email is already unique, and the synthetic address is a pure
-- function of the number, so a duplicate signup is refused there first. This
-- index keeps the profile table honest on its own terms.
create unique index if not exists players_phone_key
  on public.players (phone)
  where phone is not null;

-- ---------- the profile a new signup gets ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  first_user boolean;
  new_phone  text;
begin
  select not exists (select 1 from public.players) into first_user;

  -- the number as typed at signup; the email column is synthetic and is not a
  -- sensible display name, so it is only the last resort for full_name
  new_phone := nullif(new.raw_user_meta_data->>'phone', '');

  insert into public.players (id, full_name, nickname, phone, is_admin, approval_status, approved_at)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data->>'full_name', ''),
      new_phone,
      split_part(new.email, '@', 1)
    ),
    nullif(new.raw_user_meta_data->>'nickname', ''),
    new_phone,
    first_user,
    case when first_user then 'approved' else 'pending' end,
    case when first_user then now() else null end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from anon, authenticated, public;

-- ---------- the number is a credential, not a profile field ----------
-- It is half of what the player logs in with, and its twin lives on
-- auth.users.email. Letting the app write it would drift the two apart, so it
-- is frozen for anyone holding a JWT - admins included. The clamp is skipped
-- when there is no JWT, so the service role and the dashboard can still fix a
-- number by hand (alongside the auth email).
create or replace function public.guard_player_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    new.phone := old.phone;
  end if;

  if auth.uid() is not null and not public.is_admin() then
    new.is_admin        := old.is_admin;
    new.skill_rating    := old.skill_rating;
    new.tier            := old.tier;
    new.is_active       := old.is_active;
    new.approval_status := old.approval_status;
    new.approved_at     := old.approved_at;
    new.approved_by     := old.approved_by;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_player_fields() from anon, authenticated, public;
