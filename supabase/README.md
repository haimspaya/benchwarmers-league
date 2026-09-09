# Database

The schema lives in Supabase; `migrations/` is the source of truth for how it got there.
Every file matches, statement for statement, what was applied to the project.

## Applying to a fresh project

Run the files in filename order (they are timestamp-prefixed). Either paste them into the
Supabase SQL editor one at a time, or with the CLI:

```bash
supabase link --project-ref <ref>
supabase db push
```

## Tests

`tests/concurrent-registration.mjs` drives the real API with twenty signed-in users
registering for the same night at once, and checks that the twenty come out in one stable
order with nobody sharing a place. It creates a throwaway match and twenty `05099xxxxx`
accounts and deletes both on the way out, so point it at a staging project if you have one.

It needs the project's service role key, in `SUPABASE_SERVICE_ROLE_KEY` in the environment
or as a third line in `.env.local` (which is gitignored).

```bash
npm run test:registration
```

## Shape

| table | purpose |
| --- | --- |
| `players` | one row per account: position, skill rating, tier, admin/active/approval flags |
| `matches` | a weekly game night |
| `registrations` | who is in or out, who actually turned up, and guests without accounts |
| `teams` / `team_members` | the split for one night; a squad slot holds a player **or** a guest |
| `games` | individual matches inside the night, with clock state and score |
| `goals` | scorer and assist, for members or guests |
| `ratings` / `mvp_votes` | post-match rating (admins) and player-of-the-night vote (everyone) |
| `league_settings` | one row: the recurring rule for when registration opens and closes |

Views: `player_stats`, `player_game_results`, `match_team_standings`, `match_summary`.

## Rules worth knowing

- **Accounts are keyed by phone, not email.** `auth.users.email` holds a synthetic address
  built from the number (`0501234567@benchwarmers.local`) purely so Auth has something to
  key on; no mail is ever sent to it and confirmations are off. The real number is on
  `players.phone`, unique among the rows that have one. It is frozen by
  `guard_player_fields` for anyone holding a JWT - admins included - because its twin lives
  on the auth record and the two must not drift. Changing a number means updating
  `auth.users.email`, the matching `auth.identities` row (`provider_id` and
  `identity_data->>'email'`) and `players.phone` together, from the dashboard or the
  service role.
- **The first account to sign up becomes admin.** Everyone after that lands in
  `approval_status = 'pending'` and sees only a waiting screen until an admin approves them.
  This is enforced in RLS, not just in the UI: a pending member can read their own profile
  row and nothing else.
- **`players` fields are clamped by a trigger.** A signed-in non-admin cannot change their
  own `is_admin`, `skill_rating`, `tier`, `is_active` or approval columns - the trigger
  silently restores the old values. The clamp is skipped when there is no JWT, so the
  service role and the Supabase dashboard can still edit freely.
- **A draw goes to extra time by itself.** A game carries its own
  `overtime_seconds` (2 minutes by default, 0 to switch it off), chosen when the game is
  opened. The moment regulation ends level, whichever phone is watching the clock latches
  `overtime_started`, and the extra time is played out even if a goal then breaks the tie.
  The effective length of a game is `duration_seconds + (overtime_started ? overtime_seconds : 0)`.
- **Scores are derived.** `games.score_a/score_b` are maintained by a trigger that counts
  rows in `goals`; never write them by hand.
- **Two teams never wear the same shirt.** `unique (match_id, color)` on `teams`. The
  colour is also the team's name, and the app changes the two together, so the constraint
  keeps the names apart as well. The tab only offers free colours, but that check reads a
  list the browser fetched a moment ago; the index is what actually decides. Different
  match nights are free to reuse the same shirts.
- **Deleting teams deletes their games.** `games.team_a_id/team_b_id` cascade, so
  re-splitting teams mid-evening destroys the results recorded so far. The app warns
  before doing it.
- **A registration slot belongs to whoever took it, and an admin can take it away.**
  `guard_registration_slot` rejects a *status* change made by anyone but the registrant, and
  freezes `player_id`, `match_id`, `is_guest` and `created_at`, so a slot can never be moved
  onto another name or back-dated. What an admin can do to someone else's row is edit
  `attended` and delete it outright - the row goes and everyone behind moves up a place.
  Removal is all-or-nothing on purpose: there is no way to half-edit a slot into somebody
  else's hands.
- **Deleting a match night deletes the night.** `registrations`, `teams`, `team_members`,
  `games`, `goals`, `ratings` and `mvp_votes` all cascade off `matches.id`, and only an
  admin may delete one (`admin manages matches` covers it). The app spells out what is
  going before it goes.
- **The place in the queue is a number, handed out one at a time.**
  `registrations.queue_pos` is the order the app draws the list in - the first
  `max_players` are the squad, the rest are the waitlist. It is assigned by
  `guard_registration_slot` inside `pg_advisory_xact_lock`, one writer per match night, so
  twenty phones registering in the same second walk away with twenty different places
  instead of a pile of rows tied on the same timestamp. `unique (match_id, queue_pos)`
  makes a shared place impossible even if the gate is ever bypassed. `joined_at` is still
  there, but only as *when* they joined. Never write `queue_pos` by hand: the guard
  overwrites it on insert and freezes it on update.
- **Leaving gives the place up for good.** Marking yourself out and coming back takes a
  fresh `queue_pos` at the end of the queue, so the player who moved up keeps the place.
- **`status` is the night, not the list.** `matches.status = 'open'` means the night is on -
  not cancelled, not finished. Whether it is taking names *right now* is a separate
  question, answered by the two window timestamps, and `StatusChip` asks it: an open night
  reads "טרם נפתחה", "הרשמה פתוחה" or "הרשמה סגורה" depending on where the clock is.
  `match_summary` carries both moments so the history list can ask it too.
- **Registration runs on the clock.** `matches.registration_opens_at / registration_closes_at`
  are absolute moments, computed in the browser from `league_settings` when the night is
  opened and editable per night. Joining outside that window is refused by the trigger for
  everyone, admins included; marking yourself *out* is always allowed, so a place can be
  freed at any hour.
- **Rating is an admin job.** Only an admin can write to `ratings`; `mvp_votes` stays open
  to every approved member.
- **Guests have no profile.** They exist only as a registration row, so they can be put on
  a team and can score, but they collect no stats and cannot be rated.
