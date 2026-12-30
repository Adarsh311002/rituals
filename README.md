# Ritual

A calm personal app for your days, goals and wellbeing. It has these sections:

| Section | What it does |
| --- | --- |
| **Today’s tasks** | To-dos for any day. Push a task to tomorrow, and see unfinished tasks from earlier days. |
| **Daily rituals** | Things you do every day. Tick today's box, see your current and best streak, and use the month-by-month history grid (tap a past day to fix it). |
| **Streaks** | Commit to one or more tasks from a start date to an end date (or with no end date). Tick each task daily. Each streak shows a `done/total` score ring, current and best streak, days left, a day-by-day grid (green = all done, gold = partly done, red = missed) and a chart of days completed against a perfect run. |
| **Scrap pad** | A brainstorm page for anything to keep in mind. Type a note and press **Keep it** (or Ctrl + Enter). Notes are saved to the database and stay until you delete them. Pin the important ones to the top, edit in place, and search once you have a few. |
| **Projects** | A custom page for any goal you choose ("Run a half marathon", "Learn Spanish"). Each page has a description, target date, colour and status (in progress, paused, completed). You pick which sections it has: **Tasks** (due dates, priority), **Milestones** (a timeline), **Trackers** (numbers toward a target, either the current value like body weight or a running total like km run, with a chart), **Daily check-in** (yes/no each day with an 18-week heatmap), **Work log** (time spent, with weekly totals) and **Notes**. Progress is calculated automatically from those sections, or you can set it yourself. Templates (Fitness, Learning, Build/launch, Savings) give you a quick start. |
| **Weekly / Monthly / Yearly goals** | Goals for each week or month, plus long-term goals with an "achieve by" year. |
| **Meals** | Take or choose a photo (or just describe the meal). AI estimates calories, protein, carbs, fat, fiber, sugar and sodium for each item. You review or edit the numbers and save. **Only the text and numbers are stored. The photo is shrunk in your browser, sent once for the estimate, and never saved.** You also get daily totals against your own targets and a 7-day calorie chart. |
| **Life & year** | A live clock of time passing. The year card shows today's day number, how much of the year has gone as a running percentage, and the days, hours, minutes and seconds elapsed and left. Enter your date of birth (and optionally the time) and the life card shows your exact age in years, counting live to nine decimals; your age in years, months, days, hours, minutes and seconds; totals in months, weeks, days, hours, minutes and seconds; and a countdown to your next birthday. Your date of birth is saved in settings, so backups include it. |
| **Meditation** | Pick a length (presets or custom) and a soundscape: rain, ocean, forest wind, singing bowls, alpha and theta binaural waves, brown noise, or silence. You get a full-screen timer with a breathing guide and bells at the start and end. Sessions are logged, with your streak and minutes shown. The sounds are generated live in the browser, so there are no audio files to host. **Hanuman Chalisa**: a full-screen reader with the complete text in Hindi, English letters or both, and the meaning of each verse beside it. Each completed reading is logged as meditation, so it keeps the meditation streak going, and it has its own streak too. |

The ⋯ menu (or **Backup & settings** in the sidebar) has **Download backup**, **Restore from backup**, **Delete all data…** and **Log out**.

**Delete all data** erases everything (every section, plus settings) and resets the app to zero. It asks twice: first it explains what will be lost and offers **Download backup first**, then it requires typing `DELETE` before the button turns on.

## Stack and why it keeps working

- **Next.js** (frontend and API routes) on **Vercel**. Vercel never removes deployments for inactivity.
- **Neon Postgres** (free plan). When the app is idle the database compute goes to sleep, and the next request wakes it automatically. Projects aren't paused or wiped, so nothing needs restoring or redeploying after months away.
- Tables are created automatically on first use, including the new ones when you upgrade.
- **Meal analysis** uses free-tier vision models: Google Gemini first, with Groq (Qwen) as a backup if Gemini fails or hits its free limit. No payment needed. Free tiers may use your prompts and photos to improve their models; the photo is never stored by this app.

## Deploy to Vercel (one time)

1. Push this folder to a GitHub repo (it can be private).
2. On vercel.com, go to **Add New → Project** and import the repo.
3. In the project, go to **Storage → Create Database → Neon (Postgres)**, choose the free plan and connect it. This sets `DATABASE_URL`.
4. Go to **Settings → Environment Variables** and add:
   - `APP_PASSWORD`: the password you'll use to log in.
   - `GEMINI_API_KEY`: a free key from aistudio.google.com (**Get API key**; it may start with `AIza` or `AQ.`).
   - `GROQ_API_KEY` (optional backup): a free key from console.groq.com (**API Keys**; it starts with `gsk_`).
   - Without either key, everything works except photo analysis (you can still enter meals manually).
5. **Deployments → ⋯ → Redeploy**, then open the site. On your phone, use "Add to Home Screen".

## Run locally

```bash
npm install
npm run dev
```

With no `DATABASE_URL`, local dev uses an embedded Postgres (PGlite) saved in `./.data/`. Put settings in `.env.local`:

```
APP_PASSWORD=choose-one
GEMINI_API_KEY=AIza...            # free, for meal analysis
GROQ_API_KEY=gsk_...              # optional free backup
# MOCK_MEAL_ANALYSIS=1            # or: a fixed sample result, no API calls
```

## Notes

- Dates use your device's time zone, so "today" rolls over at your midnight.
- Binaural sounds (alpha and theta) need headphones to work.
- Download a backup now and then from the menu as extra insurance.
