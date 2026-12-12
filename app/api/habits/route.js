import { route, bad, isDay, cleanTitle } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// All habits with every completed day (data is tiny, so we send it all).
export const GET = route(async ({ q }) => {
  const habits = await q('SELECT id, title, created_on, sort FROM habits ORDER BY sort, id');
  const logs = await q('SELECT habit_id, day FROM habit_logs ORDER BY day');
  return { habits, logs };
});

export const POST = route(async ({ q, body }) => {
  const title = cleanTitle(body.title);
  if (!isDay(body.today)) throw bad('today is required');
  const [row] = await q(
    `INSERT INTO habits (title, created_on, sort)
     VALUES ($1, $2, COALESCE((SELECT MAX(sort) + 1 FROM habits), 0))
     RETURNING id, title, created_on, sort`,
    [title, body.today]
  );
  return row;
});

export const PATCH = route(async ({ q, body }) => {
  const id = Number(body.id);
  if (body.title !== undefined) await q('UPDATE habits SET title = $1 WHERE id = $2', [cleanTitle(body.title), id]);
  if (body.created_on !== undefined) {
    if (!isDay(body.created_on)) throw bad('Bad date');
    await q('UPDATE habits SET created_on = $1 WHERE id = $2', [body.created_on, id]);
  }
  if (Array.isArray(body.order)) {
    for (let i = 0; i < body.order.length; i++) await q('UPDATE habits SET sort = $1 WHERE id = $2', [i, Number(body.order[i])]);
  }
});

export const DELETE = route(async ({ q, params }) => {
  await q('DELETE FROM habits WHERE id = $1', [Number(params.get('id'))]);
});
