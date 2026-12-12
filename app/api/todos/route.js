import { route, bad, isDay, cleanTitle } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// ?day=YYYY-MM-DD&today=YYYY-MM-DD -> tasks for that day, plus unfinished tasks from before today.
export const GET = route(async ({ q, params }) => {
  const day = params.get('day');
  const today = params.get('today');
  if (!isDay(day) || !isDay(today)) throw bad('day and today are required');
  const todos = await q('SELECT id, title, day, done FROM todos WHERE day = $1 ORDER BY done, id', [day]);
  const overdue =
    day === today
      ? await q('SELECT id, title, day, done FROM todos WHERE day < $1 AND NOT done ORDER BY day DESC, id', [today])
      : [];
  return { todos, overdue };
});

export const POST = route(async ({ q, body }) => {
  if (!isDay(body.day)) throw bad('Bad day');
  const [row] = await q('INSERT INTO todos (title, day) VALUES ($1, $2) RETURNING id, title, day, done', [
    cleanTitle(body.title),
    body.day,
  ]);
  return row;
});

export const PATCH = route(async ({ q, body }) => {
  const id = Number(body.id);
  if (body.title !== undefined) await q('UPDATE todos SET title = $1 WHERE id = $2', [cleanTitle(body.title), id]);
  if (body.done !== undefined) await q('UPDATE todos SET done = $1 WHERE id = $2', [!!body.done, id]);
  if (body.day !== undefined) {
    if (!isDay(body.day)) throw bad('Bad day');
    await q('UPDATE todos SET day = $1 WHERE id = $2', [body.day, id]);
  }
});

export const DELETE = route(async ({ q, params }) => {
  await q('DELETE FROM todos WHERE id = $1', [Number(params.get('id'))]);
});
