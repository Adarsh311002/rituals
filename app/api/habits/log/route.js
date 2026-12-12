import { route, bad, isDay } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Mark a habit done / not done for a given day.
export const POST = route(async ({ q, body }) => {
  const id = Number(body.habitId);
  if (!isDay(body.day)) throw bad('Bad day');
  if (body.done) {
    await q('INSERT INTO habit_logs (habit_id, day) VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, body.day]);
    // If you tick a day before the habit's start date, move the start back so history shows it.
    await q('UPDATE habits SET created_on = $2 WHERE id = $1 AND created_on > $2', [id, body.day]);
  } else {
    await q('DELETE FROM habit_logs WHERE habit_id = $1 AND day = $2', [id, body.day]);
  }
});
