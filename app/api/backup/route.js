import { route, bad } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Export everything as JSON.
export const GET = route(async ({ q }) => ({
  app: 'pata-nhi-tracker',
  version: 1,
  exported_at: new Date().toISOString(),
  habits: await q('SELECT id, title, created_on, sort FROM habits ORDER BY id'),
  habit_logs: await q('SELECT habit_id, day FROM habit_logs ORDER BY habit_id, day'),
  todos: await q('SELECT id, title, day, done FROM todos ORDER BY id'),
  goals: await q('SELECT id, kind, period, title, notes, done, progress FROM goals ORDER BY id'),
}));

// Restore from an export: replaces all current data.
export const POST = route(async ({ q, body }) => {
  if (body?.app !== 'pata-nhi-tracker') throw bad('This is not a backup file from this app');
  const { habits = [], habit_logs = [], todos = [], goals = [] } = body;
  await q('DELETE FROM habit_logs');
  await q('DELETE FROM habits');
  await q('DELETE FROM todos');
  await q('DELETE FROM goals');
  for (const h of habits)
    await q('INSERT INTO habits (id, title, created_on, sort) VALUES ($1, $2, $3, $4)', [h.id, h.title, h.created_on, h.sort ?? 0]);
  for (const l of habit_logs)
    await q('INSERT INTO habit_logs (habit_id, day) VALUES ($1, $2) ON CONFLICT DO NOTHING', [l.habit_id, l.day]);
  for (const t of todos)
    await q('INSERT INTO todos (id, title, day, done) VALUES ($1, $2, $3, $4)', [t.id, t.title, t.day, !!t.done]);
  for (const g of goals)
    await q('INSERT INTO goals (id, kind, period, title, notes, done, progress) VALUES ($1, $2, $3, $4, $5, $6, $7)', [
      g.id, g.kind, g.period, g.title, g.notes || '', !!g.done, g.progress || 0,
    ]);
  for (const t of ['habits', 'todos', 'goals'])
    await q(`SELECT setval(pg_get_serial_sequence('${t}', 'id'), COALESCE((SELECT MAX(id) FROM ${t}), 0) + 1, false)`);
  return { ok: true, counts: { habits: habits.length, habit_logs: habit_logs.length, todos: todos.length, goals: goals.length } };
});
