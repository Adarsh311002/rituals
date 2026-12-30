import { route, bad, isDay } from '@/lib/auth';
import { CHALISA_ID } from '@/lib/chalisa';

export const dynamic = 'force-dynamic';

export const GET = route(async ({ q }) => {
  const days = await q('SELECT day, SUM(minutes) AS minutes, COUNT(*) AS sessions FROM meditations GROUP BY day ORDER BY day');
  const recent = await q('SELECT id, day, minutes, sound, created_at FROM meditations ORDER BY created_at DESC LIMIT 10');
  const chalisa = await q('SELECT day, COUNT(*) AS sessions FROM meditations WHERE sound = $1 GROUP BY day ORDER BY day', [CHALISA_ID]);
  return { days, recent, chalisa };
});

export const POST = route(async ({ q, body }) => {
  if (!isDay(body.day)) throw bad('Bad day');
  const minutes = Math.round(Math.max(0, Math.min(600, Number(body.minutes) || 0)) * 10) / 10;
  if (minutes < 0.5) throw bad('Session too short to log');
  const [row] = await q('INSERT INTO meditations (day, minutes, sound) VALUES ($1, $2, $3) RETURNING id, day, minutes, sound, created_at', [
    body.day,
    minutes,
    String(body.sound || '').slice(0, 40),
  ]);
  return row;
});

export const DELETE = route(async ({ q, params }) => {
  await q('DELETE FROM meditations WHERE id = $1', [Number(params.get('id'))]);
});
