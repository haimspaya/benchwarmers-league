-- ---------- approval state on the profile ----------
alter table public.players
  add column approval_status text not null default 'pending'
    check (approval_status in ('pending','approved','rejected')),
  add column approved_at timestamptz,
  add column approved_by uuid references public.players(id) on delete set null;

-- everyone who already exists predates the gate
update public.players set approval_status = 'approved', approved_at = now();

-- ---------- first user is the founder, everyone after waits ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare first_user boolean;
begin
  select not exists (select 1 from public.players) into first_user;
  insert into public.players (id, full_name, nickname, is_admin, approval_status, approved_at)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'full_name',''), split_part(new.email, '@', 1)),
    nullif(new.raw_user_meta_data->>'nickname',''),
    first_user,
    case when first_user then 'approved' else 'pending' end,
    case when first_user then now() else null end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from anon, authenticated, public;

-- ---------- approval check used by every policy ----------
create or replace function public.is_approved()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(
    (select approval_status = 'approved' from public.players where id = auth.uid()),
    false
  );
$$;
revoke all on function public.is_approved() from anon, public;
grant execute on function public.is_approved() to authenticated;

-- ---------- members cannot approve themselves ----------
create or replace function public.guard_player_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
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
