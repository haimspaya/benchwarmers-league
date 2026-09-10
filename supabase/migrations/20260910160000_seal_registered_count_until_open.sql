-- =====================================================================
-- The headline count is part of the seal too.
--
-- match_summary.registered is taken with a definer function so the
-- reader's narrowed view does not skew the history list. But before the
-- window opens that would still leak "7 signed up" to a regular member
-- who is meant to see nothing at all. Gate the count the same way the
-- rows are gated: real number for an admin or once the list is visible,
-- zero before then.
-- =====================================================================

create or replace function public.match_registered_count(match_id uuid)
returns bigint
language sql
security definer
stable
set search_path = public
as $$
  select case
    when public.is_admin() or public.registration_list_visible(match_registered_count.match_id)
    then (
      select count(*) from public.registrations r
      where r.match_id = match_registered_count.match_id and r.status = 'in'
    )
    else 0
  end;
$$;
revoke all on function public.match_registered_count(uuid) from anon, public;
grant execute on function public.match_registered_count(uuid) to authenticated;
