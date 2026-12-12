import { route, bad, isDay } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// { taskId, day, done }
export const POST = route(async ({ q, body }) => {
  if (!isDay(body.day)) throw bad('Bad day');
  const id = Number(body.taskId);
  if (body.done) await q('INSERT INTO streak_logs (task_id, day) VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, body.day]);
  else await q('DELETE FROM streak_logs WHERE task_id = $1 AND day = $2', [id, body.day]);
});
