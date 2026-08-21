-- guests brought along by a regular have no account: player_id stays null
alter table public.registrations alter column player_id drop not null;
alter table public.registrations add constraint registrations_guest_named
  check (player_id is not null or (is_guest and guest_name is not null));
