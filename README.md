# Benchwarmers ⚽ – a league app for a weekly pickup football game

**Status:** the hosted app isn't running right now. The [screenshots](#screenshots) below show it in use, and it runs locally (see [Running locally](#running-locally)).

A mobile-first Hebrew (RTL) web app that runs my neighbourhood's weekly football night end to end: registration with a waitlist, balanced team splits, a live pitch-side clock and score, and season stats.

### Highlights

- **Fair, race-free registration.** Twenty phones can press "I'm in" in the same second and every phone still sees the same order, with nobody sharing a place. A Postgres-side queue fixes the order, and `npm run test:registration` proves it with twenty real signed-in users firing at once.
- **Balanced team split.** Goalkeepers are spread first, then a snake draft by rating, then a local search that narrows the rating gap between teams (`lib/teamSplit.ts`).
- **Security in the database, not the UI.** Row Level Security on every table, and a trigger that clamps rating, admin and approval fields so members can't edit them for themselves.
- **One shared match clock.** The clock state lives on the server and streams over Supabase Realtime, so every phone at the pitch shows the same time. All times are pinned to Asia/Jerusalem and tested from five time zones (`npm run test:clock`).

### Screenshots

| Registration | Teams | Live match |
| :---: | :---: | :---: |
| <img src="docs/screenshots/registration.png" width="250" alt="Registration screen"> | <img src="docs/screenshots/teams.png" width="250" alt="Teams screen"> | <img src="docs/screenshots/live-match.png" width="250" alt="Live match screen"> |

_Demo data: every player shown is made up._

**Stack:** Next.js 14 (App Router), TypeScript, Tailwind, Supabase (Postgres, Auth, RLS, Realtime), Vercel.

---

## ליגת השכונה — Benchwarmers

אפליקציית ניהול למשחק הכדורגל השבועי: הרשמה, מעקב הגעה, חלוקת קבוצות,
טיימר ותוצאות חיות במגרש וסטטיסטיקות היסטוריות.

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
| **Registration** | opens and closes automatically on a schedule the admin sets, in / out per player, automatic waitlist past the cap, guests without accounts, admin marks who actually turned up. A player gives their own place up by marking themselves out; an admin can also remove a name outright, and the waitlist moves up |
| **Teams** | random shuffle, or balanced: goalkeepers spread first, then a snake draft by rating and a local search that narrows the gap between sides. Guests join as an average outfield player. A split can be deleted outright, which puts the night back to `open`. The split does not follow the list by itself, so when the list moves afterwards the tab marks who left it but is still on a team, and lists who is on it but on no team - an admin takes the first off and places the second by hand |
| **Shirts** | an admin picks each team's colour from the shirts the group owns, and a colour another team is already wearing is not on offer - nor accepted by the database. The colour is the team's name, and it follows the team around: a ring on its players, a swatch on the scoreboard, and the bar under the match clock running from one shirt to the other |
| **Live** | shared match clock (state lives on the server, so every phone agrees), score, goal log with scorer and minute, buzz at full time. Any member can run it, not just the admin |
| **Stats** | top scorer, win %, attendance; per-player history and form |
| **Membership** | signup is a phone number and a password - no email, no verification step; new signups wait for admin approval; an inactivity filter surfaces players who stopped turning up |
| **A freed place** | when a player marks themselves out of the squad, or an admin takes a name off it, the app works out who moves up off the waitlist and hands the leaver a ready-written WhatsApp message for them - the night, the time, the place, and that they are in. Nothing is sent by the app; the phone that freed the place sends it |
| **Calendar** | a player who is on the list can drop the night into their phone's calendar, with a reminder half an hour before kick-off |

## Database

See [`supabase/README.md`](supabase/README.md). The full migration history is in
`supabase/migrations/` and the schema can be rebuilt from scratch.

## Signing in

Accounts are keyed by **phone number**, not email. Supabase Auth still wants an address, so
the app builds a synthetic one from the number (`0501234567@benchwarmers.local`) in
`lib/phone.ts`. Nobody ever sees it, nothing is ever sent to it, and email confirmations are
off - the number and a password are the whole of it. The number a player typed also lands on
`players.phone`, which is what the app shows.

Numbers are normalised before use, so `+972 50-123 4567`, `050-1234567` and `50 1234567`
are all the same account.

## One clock

The league plays in one city, so every date and time in the UI is formatted in
`Asia/Jerusalem`, pinned in `lib/utils.ts` - never in the viewer's zone and never in the
renderer's. Half these strings are built in client components (a browser in Israel) and
half in server components on Vercel (UTC), and without the pin the same kick-off reads
21:00 on the match screen and 18:00 in the history. `npm run test:clock` asks the
formatters from five zones and insists they all answer with the clock on the pitch.

The one place still on the browser's clock is *entering* a time: the admin's
`datetime-local` inputs mean what they say on the machine typing them, which is right for
an admin in Israel and wrong for one abroad.

## Roles

- The first account to sign up becomes admin automatically.
- Admins open match nights, split teams, set skill ratings, approve new members and promote
  other admins. They can also remove a registered player from a night, and delete a whole
  night from the history - which takes its registrations, teams, games and goals with it.
- Any approved member can run the pitch-side clock and log goals.
- Members can only register themselves, and the only status they can change is their own.
  Skill rating, tier, admin and approval flags are clamped by a database trigger, so they
  cannot be self-edited.
