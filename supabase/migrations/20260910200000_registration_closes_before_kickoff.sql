-- =====================================================================
-- Registration closes a set time before kickoff, not at a fixed clock hour.
--
-- "00:00 on the day of the match" meant the list stayed open right up to
-- the whistle (and, read literally, into the small hours). The league
-- wants it to shut while there is still time to sort teams - an hour
-- before kickoff by default. So the close half of the rule stops being a
-- time-of-day and becomes "minutes before the match starts".
--
-- The open half is unchanged: Thursday 21:00.
-- =====================================================================

alter table public.league_settings
  add column reg_close_lead_mins int not null default 60
    check (reg_close_lead_mins between 0 and 1440);

alter table public.league_settings drop column reg_close_time;
