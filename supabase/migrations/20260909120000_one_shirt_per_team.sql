-- =====================================================================
-- Two teams cannot take the pitch in the same shirt.
--
-- An admin picks each team's colour, and the tab only offers colours
-- nobody else is wearing - but that check reads a list the browser
-- fetched a moment ago. Two admins on two phones, both looking at a
-- screen where red is still free, would both take red, and the split
-- would be unplayable in exactly the way the picker exists to prevent.
--
-- The colour is also the team's name ("אדומים" is the red shirt), so this
-- keeps the names apart too.
-- =====================================================================

create unique index teams_shirt_uidx on public.teams (match_id, color);
