-- =====================================================================
-- Extra time when the whistle blows on a draw.
--
-- A game carries the length of its own overtime, picked when the game is
-- opened (0 = the night does not play extra time). `overtime_started` is
-- latched by whoever is running the clock the moment regulation ends on
-- level scores, and it stays latched even if a goal breaks the tie - the
-- extra two minutes get played out either way.
--
-- The effective length of a game is therefore
--   duration_seconds + (overtime_started ? overtime_seconds : 0)
-- =====================================================================

alter table public.games
  add column overtime_seconds int not null default 120
    check (overtime_seconds >= 0 and overtime_seconds <= 1800),
  add column overtime_started boolean not null default false;
