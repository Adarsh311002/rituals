import { route, bad, isDay } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// kind: 'metric' (item_id, value), 'work' (value = minutes, note), 'checkin' (done: true/false)
export const POST = route(async ({ q, body }) => {
  const pid = Number(body.project_id);
  if (!isDay(body.day)) throw bad('Bad date');
  if (body.kind === 'checkin') {
    await q("DELETE FROM project_entries WHERE project_id = $1 AND kind = 'checkin' AND day = $2", [pid, body.day]);
    if (body.done) await q("INSERT INTO project_entries (project_id, kind, day, value) VALUES ($1, 'checkin', $2, 1)", [pid, body.day]);
    return { ok: true };
  }
  const value = Number(body.value);
  if (!Number.isFinite(value)) throw bad('Enter a number');
  if (body.kind === 'work' && (value <= 0 || value > 24 * 60)) throw bad('Enter the time spent');
  if (body.kind === 'metric') {
    const [it] = await q("SELECT id FROM project_items WHERE id = $1 AND project_id = $2 AND kind = 'metric'", [Number(body.item_id), pid]);
    if (!it) throw bad('Tracker not found');
  } else if (body.kind !== 'work') throw bad('Bad kind');
  const [row] = await q(
    'INSERT INTO project_entries (project_id, item_id, kind, day, value, note) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, item_id, kind, day, value, note',
    [pid, body.kind === 'metric' ? Number(body.item_id) : null, body.kind, body.day, value, String(body.note || '').slice(0, 1000)]
  );
  return row;
});

export const DELETE = route(async ({ q, params }) => {
  await q('DELETE FROM project_entries WHERE id = $1', [Number(params.get('id'))]);
});
