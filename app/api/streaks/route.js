import { route, bad, isDay, cleanTitle } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// All streak challenges with their tasks and every ticked day.
export const GET = route(async ({ q }) => {
  const streaks = await q('SELECT id, title, start_day, end_day FROM streaks ORDER BY start_day DESC, id DESC');
  const tasks = await q('SELECT id, streak_id, title, sort FROM streak_tasks ORDER BY sort, id');
  const logs = await q('SELECT l.task_id, l.day FROM streak_logs l ORDER BY l.day');
  return { streaks, tasks, logs };
});

function checkDates(start, end) {
  if (!isDay(start)) throw bad('Pick a start date');
  if (end != null && end !== '' && (!isDay(end) || end < start)) throw bad('End date must be after the start date');
  return end || null;
}

const cleanTasks = (tasks) => {
  const list = (Array.isArray(tasks) ? tasks : []).map((t) => String(t || '').trim().slice(0, 300)).filter(Boolean).slice(0, 20);
  if (!list.length) throw bad('Add at least one task');
  return list;
};

// { title, start_day, end_day|null, tasks: ["Workout", "No sugar"] }
export const POST = route(async ({ q, body }) => {
  const title = cleanTitle(body.title);
  const end = checkDates(body.start_day, body.end_day);
  const tasks = cleanTasks(body.tasks);
  const [s] = await q('INSERT INTO streaks (title, start_day, end_day) VALUES ($1, $2, $3) RETURNING id', [title, body.start_day, end]);
  for (let i = 0; i < tasks.length; i++) await q('INSERT INTO streak_tasks (streak_id, title, sort) VALUES ($1, $2, $3)', [s.id, tasks[i], i]);
  return { id: s.id };
});

// Update title / dates, add a task, rename or remove a task.
export const PATCH = route(async ({ q, body }) => {
  const id = Number(body.id);
  if (body.title !== undefined) await q('UPDATE streaks SET title = $1 WHERE id = $2', [cleanTitle(body.title), id]);
  if (body.start_day !== undefined) {
    const end = checkDates(body.start_day, body.end_day);
    await q('UPDATE streaks SET start_day = $1, end_day = $2 WHERE id = $3', [body.start_day, end, id]);
  }
  if (body.addTask) {
    await q(
      'INSERT INTO streak_tasks (streak_id, title, sort) VALUES ($1, $2, COALESCE((SELECT MAX(sort) + 1 FROM streak_tasks WHERE streak_id = $1), 0))',
      [id, cleanTitle(body.addTask)]
    );
  }
  if (body.renameTask) await q('UPDATE streak_tasks SET title = $1 WHERE id = $2 AND streak_id = $3', [cleanTitle(body.renameTask.title), Number(body.renameTask.id), id]);
  if (body.removeTask) {
    const [{ n }] = await q('SELECT COUNT(*)::int AS n FROM streak_tasks WHERE streak_id = $1', [id]);
    if (n <= 1) throw bad('A streak needs at least one task');
    await q('DELETE FROM streak_tasks WHERE id = $1 AND streak_id = $2', [Number(body.removeTask), id]);
  }
});

export const DELETE = route(async ({ q, params }) => {
  await q('DELETE FROM streaks WHERE id = $1', [Number(params.get('id'))]);
});
