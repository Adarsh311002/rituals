import { route, bad } from '@/lib/auth';
import { NUTRIENT_KEYS as N } from '@/lib/nutrition';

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
  meals: await q(`SELECT id, day, meal_type, title, items, notes, ${N.join(', ')} FROM meals ORDER BY id`),
  meditations: await q('SELECT id, day, minutes, sound FROM meditations ORDER BY id'),
  settings: await q('SELECT key, value FROM settings ORDER BY key'),
  streaks: await q('SELECT id, title, start_day, end_day FROM streaks ORDER BY id'),
  streak_tasks: await q('SELECT id, streak_id, title, sort FROM streak_tasks ORDER BY id'),
  streak_logs: await q('SELECT task_id, day FROM streak_logs ORDER BY task_id, day'),
  projects: await q('SELECT id, title, description, color, target_date, status, modules, progress_mode, progress, checkin_label, sort FROM projects ORDER BY id'),
  project_items: await q('SELECT id, project_id, kind, title, body, due, done, priority, data, created_at FROM project_items ORDER BY id'),
  project_entries: await q('SELECT id, project_id, item_id, kind, day, value, note FROM project_entries ORDER BY id'),
  scraps: await q('SELECT id, body, pinned, created_at, updated_at FROM scraps ORDER BY id'),
}));

// Restore from an export: replaces all current data.
export const POST = route(async ({ q, body }) => {
  if (body?.app !== 'pata-nhi-tracker') throw bad('This is not a backup file from this app');
  const { habits = [], habit_logs = [], todos = [], goals = [], meals = [], meditations = [], settings = [], streaks = [], streak_tasks = [], streak_logs = [], projects = [], project_items = [], project_entries = [], scraps } = body;
  await q('DELETE FROM streaks');
  await q('DELETE FROM projects');
  await q('DELETE FROM meals');
  await q('DELETE FROM meditations');
  await q('DELETE FROM settings');
  await q('DELETE FROM habit_logs');
  await q('DELETE FROM habits');
  await q('DELETE FROM todos');
  await q('DELETE FROM goals');
  // Older backups have no scraps field: keep the current notes rather than wiping them.
  if (Array.isArray(scraps)) await q('DELETE FROM scraps');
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
  for (const m of meals)
    await q(
      `INSERT INTO meals (id, day, meal_type, title, items, notes, ${N.join(', ')}) VALUES (${[...Array(6 + N.length)].map((_, i) => '$' + (i + 1)).join(', ')})`,
      [m.id, m.day, m.meal_type || 'snack', m.title, typeof m.items === 'string' ? m.items : JSON.stringify(m.items || []), m.notes || '', ...N.map((k) => Number(m[k]) || 0)]
    );
  for (const m of meditations)
    await q('INSERT INTO meditations (id, day, minutes, sound) VALUES ($1, $2, $3, $4)', [m.id, m.day, m.minutes, m.sound || '']);
  for (const s of settings) await q('INSERT INTO settings (key, value) VALUES ($1, $2)', [s.key, s.value]);
  for (const s of streaks)
    await q('INSERT INTO streaks (id, title, start_day, end_day) VALUES ($1, $2, $3, $4)', [s.id, s.title, s.start_day, s.end_day || null]);
  for (const t of streak_tasks)
    await q('INSERT INTO streak_tasks (id, streak_id, title, sort) VALUES ($1, $2, $3, $4)', [t.id, t.streak_id, t.title, t.sort ?? 0]);
  for (const l of streak_logs)
    await q('INSERT INTO streak_logs (task_id, day) VALUES ($1, $2) ON CONFLICT DO NOTHING', [l.task_id, l.day]);
  for (const p of projects)
    await q(
      'INSERT INTO projects (id, title, description, color, target_date, status, modules, progress_mode, progress, checkin_label, sort) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)',
      [p.id, p.title, p.description || '', p.color || 'gold', p.target_date || null, p.status || 'active', typeof p.modules === 'string' ? p.modules : JSON.stringify(p.modules || []), p.progress_mode || 'auto', p.progress || 0, p.checkin_label || '', p.sort ?? 0]
    );
  for (const i of project_items)
    await q(
      'INSERT INTO project_items (id, project_id, kind, title, body, due, done, priority, data, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::timestamptz, now()))',
      [i.id, i.project_id, i.kind, i.title || '', i.body || '', i.due || null, !!i.done, i.priority || 0, typeof i.data === 'string' ? i.data : JSON.stringify(i.data || {}), i.created_at || null]
    );
  for (const e of project_entries)
    await q('INSERT INTO project_entries (id, project_id, item_id, kind, day, value, note) VALUES ($1, $2, $3, $4, $5, $6, $7)', [e.id, e.project_id, e.item_id ?? null, e.kind, e.day, e.value, e.note || '']);
  for (const s of scraps || [])
    await q('INSERT INTO scraps (id, body, pinned, created_at, updated_at) VALUES ($1, $2, $3, COALESCE($4::timestamptz, now()), COALESCE($5::timestamptz, now()))', [s.id, s.body, !!s.pinned, s.created_at || null, s.updated_at || null]);
  for (const t of ['scraps', 'habits', 'todos', 'goals', 'meals', 'meditations', 'streaks', 'streak_tasks', 'projects', 'project_items', 'project_entries'])
    await q(`SELECT setval(pg_get_serial_sequence('${t}', 'id'), COALESCE((SELECT MAX(id) FROM ${t}), 0) + 1, false)`);
  return { ok: true, counts: { habits: habits.length, habit_logs: habit_logs.length, todos: todos.length, goals: goals.length, meals: meals.length, meditations: meditations.length, streaks: streaks.length, projects: projects.length, scraps: (scraps || []).length } };
});

// Erase everything and start from zero. Requires the exact confirmation phrase.
export const DELETE = route(async ({ q, req }) => {
  const body = await req.json().catch(() => ({}));
  if (body?.confirm !== 'DELETE') throw bad('Type DELETE to confirm');
  await q(`TRUNCATE habit_logs, habits, todos, goals, meals, meditations, settings,
    streak_logs, streak_tasks, streaks, project_entries, project_items, projects, scraps RESTART IDENTITY CASCADE`);
  return { ok: true };
});
