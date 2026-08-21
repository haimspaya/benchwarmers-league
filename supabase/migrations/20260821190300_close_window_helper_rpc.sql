-- The slot guard calls registration_window_open() as its definer, so the
-- helper never needs to be reachable from the API. Taking EXECUTE back
-- from `authenticated` keeps it off /rest/v1/rpc; the app works out the
-- same answer from the two timestamps it already reads off the match.
revoke execute on function public.registration_window_open(uuid) from authenticated;
