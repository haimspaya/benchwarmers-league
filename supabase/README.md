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

## Shape

| table | purpose |
| --- | --- |
| `players` | one row per account: position, skill rating, tier, admin/active/approval flags |
| `matches` | a weekly game night |
| `registrations` | who is in or out, who actually turned up, and guests without accounts |
| `teams` / `team_members` | the split for one night; a squad slot holds a player **or** a guest |
| `games` | individual matches inside the night, with clock state and score |
| `goals` | scorer and assist, for members or guests |
| `ratings` / `mvp_votes` | post-match peer rating and player-of-the-night vote |

Views: `player_stats`, `player_game_results`, `match_team_standings`, `match_summary`.

## Rules worth knowing

- **The first account to sign up becomes admin.** Everyone after that lands in
  `approval_status = 'pending'` and sees only a waiting screen until an admin approves them.
  This is enforced in RLS, not just in the UI: a pending member can read their own profile
  row and nothing else.
- **`players` fields are clamped by a trigger.** A signed-in non-admin cannot change their
  own `is_admin`, `skill_rating`, `tier`, `is_active` or approval columns - the trigger
  silently restores the old values. The clamp is skipped when there is no JWT, so the
  service role and the Supabase dashboard can still edit freely.
- **Scores are derived.** `games.score_a/score_b` are maintained by a trigger that counts
  rows in `goals`; never write them by hand.
- **Deleting teams deletes their games.** `games.team_a_id/team_b_id` cascade, so
  re-splitting teams mid-evening destroys the results recorded so far. The app warns
  before doing it.
- **Guests have no profile.** They exist only as a registration row, so they can be put on
  a team and can score, but they collect no stats and cannot be rated.
