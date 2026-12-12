# Tracker

A personal tracker with five tabs:

| Tab | What it does |
| --- | --- |
| **Daily** | Things you do every day. Tick today's box. Each item shows its current and best streak. Below that is a month-by-month history grid (green = done, red = missed), and you can tap a past day to fix it. |
| **Today** | To-dos for a specific day. Go back or forward by day, push a task to tomorrow, and see any unfinished tasks from earlier days. |
| **Week** | Goals for each week (Mon–Sun). Go back or forward by week, and carry unfinished goals forward. |
| **Month** | Goals for each month, with a progress slider and notes. |
| **Year** | Long-term goals, each with a target year ("by 2030"), grouped by year with the years left shown. |

The ⋯ menu has **Download backup** / **Restore from backup** (a JSON file) and **Log out**.

## Stack and why it won't stop working

- **Next.js** (frontend and API routes) on **Vercel**. Vercel never removes or pauses deployments for inactivity, so the site stays up.
- **Neon Postgres** (free plan) for storage. When the app is idle, Neon puts the database compute to sleep, and the next request wakes it automatically in about a second. It doesn't pause your project or wipe the data, so nothing needs restoring or redeploying after months away.
- The app creates its database tables on first use, so no migrations are needed.
- Login is a single password (`APP_PASSWORD`), kept in an http-only cookie for about 400 days.

> Avoid Supabase's or MongoDB Atlas's free tiers for this. They pause inactive projects, and you have to restore them by hand.

## Deploy to Vercel (one time, about 5 minutes)

1. Push this folder to a GitHub repo (it can be private).
2. On [vercel.com](https://vercel.com), go to **Add New… → Project** and import the repo. Keep the defaults.
3. Before or after the first deploy, open the project, go to **Storage → Create Database → Neon (Postgres)**, choose the free plan, and connect it to the project. This sets `DATABASE_URL` for you.
4. Go to **Settings → Environment Variables** and add `APP_PASSWORD` with a password of your choice.
5. Go to **Deployments → ⋯ → Redeploy** so the new variables take effect.
6. Open the site and log in. On your phone you can use "Add to Home Screen" to get an app icon.

If you'd rather create the Neon database yourself on neon.tech, copy its connection string into a `DATABASE_URL` environment variable instead.

## Run locally

```bash
npm install
npm run dev
```

With no `DATABASE_URL`, local dev uses an embedded Postgres (PGlite) saved in `./.data/`. To use your real Neon data locally, put `DATABASE_URL=...` in `.env.local`. Set `APP_PASSWORD` in `.env.local` to test the login screen.

## Notes

- Dates use your device's local time zone, so "today" rolls over at your midnight.
- As extra insurance, download a backup now and then from the ⋯ menu.
