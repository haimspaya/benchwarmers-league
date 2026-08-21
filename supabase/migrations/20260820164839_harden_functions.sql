create or replace function public.touch_updated_at()
returns trigger language plpgsql
set search_path = public
as $$
begin new.updated_at = now(); return new; end;
$$;

-- trigger functions must not be callable over the REST API
revoke all on function public.handle_new_user()     from anon, authenticated, public;
revoke all on function public.guard_player_fields() from anon, authenticated, public;
revoke all on function public.sync_game_score()     from anon, authenticated, public;
revoke all on function public.touch_updated_at()    from anon, authenticated, public;

-- is_admin() is used inside RLS policies, so `authenticated` must keep EXECUTE
revoke all on function public.is_admin() from anon, public;
grant execute on function public.is_admin() to authenticated;
