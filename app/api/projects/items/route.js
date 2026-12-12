import { route, bad, isDay, cleanTitle } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const KINDS = ['task', 'milestone', 'metric', 'note'];
const COLS = 'id, project_id, kind, title, body, due, done, priority, data, created_at';
const parse = (i) => ({ ...i, data: JSON.parse(i.data || '{}') });

function cleanData(kind, data = {}) {
  if (kind !== 'metric') return {};
  const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  return {
    unit: String(data.unit || '').slice(0, 20),
    mode: data.mode === 'sum' ? 'sum' : 'latest',
    start: num(data.start) ?? 0,
    target: num(data.target),
  };
}

// Notes may have an empty title (body only).
const titleFor = (kind, body) => (kind === 'note' ? String(body.title || '').trim().slice(0, 300) : cleanTitle(body.title));

export const POST = route(async ({ q, body }) => {
  if (!KINDS.includes(body.kind)) throw bad('Bad kind');
  if (body.due && !isDay(body.due)) throw bad('Bad date');
  if (body.kind === 'note' && !String(body.body || '').trim()) throw bad('Write something first');
  const [row] = await q(
    `INSERT INTO project_items (project_id, kind, title, body, due, priority, data)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COLS}`,
    [
      Number(body.project_id),
      body.kind,
      titleFor(body.kind, body),
      String(body.body || '').slice(0, 20000),
      body.due || null,
      Math.max(0, Math.min(3, Number(body.priority) || 0)),
      JSON.stringify(cleanData(body.kind, body.data)),
    ]
  );
  return parse(row);
});

export const PATCH = route(async ({ q, body }) => {
  const id = Number(body.id);
  const [cur] = await q('SELECT kind FROM project_items WHERE id = $1', [id]);
  if (!cur) throw bad('Not found');
  const sets = [];
  const vals = [id];
  const set = (col, v) => { vals.push(v); sets.push(`${col} = $${vals.length}`); };
  if (body.title !== undefined) set('title', titleFor(cur.kind, body));
  if (body.body !== undefined) set('body', String(body.body).slice(0, 20000));
  if (body.done !== undefined) set('done', !!body.done);
  if (body.priority !== undefined) set('priority', Math.max(0, Math.min(3, Number(body.priority) || 0)));
  if (body.due !== undefined) {
    if (body.due && !isDay(body.due)) throw bad('Bad date');
    set('due', body.due || null);
  }
  if (body.data !== undefined) set('data', JSON.stringify(cleanData(cur.kind, body.data)));
  if (!sets.length) return { ok: true };
  const [row] = await q(`UPDATE project_items SET ${sets.join(', ')} WHERE id = $1 RETURNING ${COLS}`, vals);
  return parse(row);
});

export const DELETE = route(async ({ q, params }) => {
  await q('DELETE FROM project_items WHERE id = $1', [Number(params.get('id'))]);
});
