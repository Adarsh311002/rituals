import { route, bad, cleanTitle } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const KINDS = ['weekly', 'monthly', 'yearly'];
const PERIOD = {
  weekly: /^\d{4}-\d{2}-\d{2}$/, // Monday of the week
  monthly: /^\d{4}-\d{2}$/,
  yearly: /^\d{4}$/, // target year ("achieve by")
};

function checkKind(kind) {
  if (!KINDS.includes(kind)) throw bad('Bad kind');
}

// ?kind=weekly&period=2026-12-07  (yearly: period optional -> all yearly goals)
export const GET = route(async ({ q, params }) => {
  const kind = params.get('kind');
  checkKind(kind);
  const period = params.get('period');
  const cols = 'id, kind, period, title, notes, done, progress';
  if (period) return q(`SELECT ${cols} FROM goals WHERE kind = $1 AND period = $2 ORDER BY id`, [kind, period]);
  return q(`SELECT ${cols} FROM goals WHERE kind = $1 ORDER BY period, id`, [kind]);
});

export const POST = route(async ({ q, body }) => {
  checkKind(body.kind);
  if (!PERIOD[body.kind].test(body.period || '')) throw bad('Bad period');
  const [row] = await q(
    'INSERT INTO goals (kind, period, title, notes) VALUES ($1, $2, $3, $4) RETURNING id, kind, period, title, notes, done, progress',
    [body.kind, body.period, cleanTitle(body.title), String(body.notes || '').slice(0, 5000)]
  );
  return row;
});

export const PATCH = route(async ({ q, body }) => {
  const id = Number(body.id);
  if (body.title !== undefined) await q('UPDATE goals SET title = $1 WHERE id = $2', [cleanTitle(body.title), id]);
  if (body.notes !== undefined) await q('UPDATE goals SET notes = $1 WHERE id = $2', [String(body.notes).slice(0, 5000), id]);
  if (body.done !== undefined) await q('UPDATE goals SET done = $1 WHERE id = $2', [!!body.done, id]);
  if (body.progress !== undefined) {
    const p = Math.max(0, Math.min(100, Math.round(Number(body.progress) || 0)));
    await q('UPDATE goals SET progress = $1 WHERE id = $2', [p, id]);
  }
  if (body.period !== undefined) {
    const [g] = await q('SELECT kind FROM goals WHERE id = $1', [id]);
    if (!g || !PERIOD[g.kind].test(body.period)) throw bad('Bad period');
    await q('UPDATE goals SET period = $1 WHERE id = $2', [body.period, id]);
  }
});

export const DELETE = route(async ({ q, params }) => {
  await q('DELETE FROM goals WHERE id = $1', [Number(params.get('id'))]);
});
