-- first player to sign up becomes admin
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare first_user boolean;
begin
  select not exists (select 1 from public.players) into first_user;
  insert into public.players (id, full_name, nickname, is_admin)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'full_name',''), split_part(new.email, '@', 1)),
    nullif(new.raw_user_meta_data->>'nickname',''),
    first_user
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- prevent privilege / rating escalation by non-admins
create or replace function public.guard_player_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    new.is_admin     := old.is_admin;
    new.skill_rating := old.skill_rating;
    new.tier         := old.tier;
    new.is_active    := old.is_active;
  end if;
  return new;
end;
$$;

create trigger players_guard
  before update on public.players
  for each row execute function public.guard_player_fields();

-- realtime for live pitch-side features
alter publication supabase_realtime add table public.games;
alter publication supabase_realtime add table public.goals;
alter publication supabase_realtime add table public.registrations;
alter publication supabase_realtime add table public.teams;
alter publication supabase_realtime add table public.team_members;
