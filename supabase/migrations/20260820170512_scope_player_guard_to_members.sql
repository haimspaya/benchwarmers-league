-- Only clamp fields for a signed-in, non-admin member.
-- Without the auth.uid() check the trigger also reverted writes made by the
-- service role and the Supabase dashboard, which have no JWT.
create or replace function public.guard_player_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.is_admin     := old.is_admin;
    new.skill_rating := old.skill_rating;
    new.tier         := old.tier;
    new.is_active    := old.is_active;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_player_fields() from anon, authenticated, public;
