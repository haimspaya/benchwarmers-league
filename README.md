# ליגת השכונה — Benchwarmers

אפליקציית ניהול למשחק הכדורגל השבועי: הרשמה, מעקב הגעה, חלוקת קבוצות,
טיימר ותוצאות חיות במגרש, דירוג שחקנים וסטטיסטיקות היסטוריות.

## Stack
- Next.js 14 (App Router) + Tailwind, mobile-first, Hebrew RTL
- Supabase: Auth, Postgres, Row Level Security, Realtime

## Local development
```bash
npm install
npm run dev
```
Environment variables live in `.env.local` (see `.env.example`):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## Data model
| table | purpose |
| --- | --- |
| `players` | profile per auth user: position, skill rating, tier, admin/active flags |
| `matches` | one weekly game night |
| `registrations` | who signed up (`in`/`maybe`/`out`) and who actually showed up (`attended`) |
| `teams` / `team_members` | the split for a given night |
| `games` | individual matches inside the night, with clock state and score |
| `goals` | scorer + assist; a trigger keeps `games.score_a/score_b` in sync |
| `ratings` / `mvp_votes` | post-match peer rating and player-of-the-night vote |

Views: `player_stats` (headline per-player numbers), `player_game_results`
(win/draw/loss per game), `match_team_standings`, `match_summary`.

## Roles
- The first account to sign up becomes admin automatically.
- Admins open match nights, split teams, set skill ratings and promote other admins.
- Any member can run the pitch-side clock and log goals during a game.
- Members can only register themselves; skill rating, tier and admin flags are
  clamped by a database trigger so they cannot be self-edited.
