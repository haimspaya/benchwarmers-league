-- ---------- 1. registration is a yes/no answer ----------
update public.registrations set status = 'out' where status = 'maybe';

alter table public.registrations drop constraint registrations_status_check;
alter table public.registrations add constraint registrations_status_check
  check (status in ('in','out'));

-- ---------- 2. a guest can be placed on a team ----------
-- Guests have no profile row, so a squad slot points at either a player
-- or the guest's registration - exactly one of the two.
alter table public.team_members alter column player_id drop not null;
alter table public.team_members
  add column guest_reg_id uuid references public.registrations(id) on delete cascade;

alter table public.team_members add constraint team_members_one_subject
  check (num_nonnulls(player_id, guest_reg_id) = 1);

create unique index team_members_team_guest_uidx
  on public.team_members (team_id, guest_reg_id)
  where guest_reg_id is not null;

-- ---------- 3. a guest can score ----------
alter table public.goals
  add column guest_reg_id uuid references public.registrations(id) on delete set null;
alter table public.goals
  add column guest_assist_id uuid references public.registrations(id) on delete set null;
