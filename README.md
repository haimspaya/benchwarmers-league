# ליגת השכונה — Benchwarmers

אפליקציית ניהול למשחק הכדורגל השבועי: הרשמה, מעקב הגעה, חלוקת קבוצות,
טיימר ותוצאות חיות במגרש, דירוג שחקנים וסטטיסטיקות היסטוריות.

Hebrew, RTL, mobile-first — the guys use it on their phones at the pitch.

## Stack

- **Next.js 14** (App Router) + Tailwind
- **Supabase** — Auth, Postgres, Row Level Security, Realtime
- **Vercel** — deploys automatically on push to `main`

## Running locally

```bash
npm install
npm run dev
```

Create `.env.local` from `.env.example`:

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
```

Both values are in the Supabase dashboard under Project Settings → API. They are also set
in Vercel under Settings → Environment Variables — env files are deliberately not committed.

> Do not run `npm run build` while `npm run dev` is running. The production build
> overwrites `.next` and leaves the dev server serving 404s for every chunk.

## What it does

| area | behaviour |
| --- | --- |
| **Registration** | opens and closes automatically on a schedule the admin sets, in / out per player, automatic waitlist past the cap, guests without accounts, admin marks who actually turned up. A place can only be given up by the player who took it |
| **Teams** | random shuffle, or balanced: goalkeepers spread first, then a snake draft by rating and a local search that narrows the gap between sides. Guests join as an average outfield player |
| **Live** | shared match clock (state lives on the server, so every phone agrees), score, goal log with scorer and minute, buzz at full time. Any member can run it, not just the admin |
| **Ratings** | anonymous 1–10 rating by the admins, and a player-of-the-night vote open to everyone |
| **Stats** | top scorer, win %, attendance, rating, MVP; per-player history and form |
| **Membership** | new signups wait for admin approval; an inactivity filter surfaces players who stopped turning up |

## Database

See [`supabase/README.md`](supabase/README.md). The full migration history is in
`supabase/migrations/` and the schema can be rebuilt from scratch.

## Roles

- The first account to sign up becomes admin automatically.
- Admins open match nights, split teams, set skill ratings, approve new members and promote
  other admins.
- Any approved member can run the pitch-side clock and log goals.
- Members can only register themselves, and only they can take themselves off the list. Skill rating, tier, admin and approval flags are
  clamped by a database trigger, so they cannot be self-edited.
