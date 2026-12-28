import { route, bad } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const COLS = 'id, body, pinned, created_at, updated_at';
const cleanBody = (s) => {
  const t = typeof s === 'string' ? s.trim().slice(0, 20000) : '';
  if (!t) throw bad('Write something first');
  return t;
};

export const GET = route(async ({ q }) => q(`SELECT ${COLS} FROM scraps ORDER BY pinned DESC, updated_at DESC, id DESC`));

export const POST = route(async ({ q, body }) => {
  const [row] = await q(`INSERT INTO scraps (body) VALUES ($1) RETURNING ${COLS}`, [cleanBody(body.body)]);
  return row;
});

export const PATCH = route(async ({ q, body }) => {
  const id = Number(body.id);
  if (body.body !== undefined) await q('UPDATE scraps SET body = $1, updated_at = now() WHERE id = $2', [cleanBody(body.body), id]);
  if (body.pinned !== undefined) await q('UPDATE scraps SET pinned = $1 WHERE id = $2', [!!body.pinned, id]);
  const [row] = await q(`SELECT ${COLS} FROM scraps WHERE id = $1`, [id]);
  return row;
});

export const DELETE = route(async ({ q, params }) => {
  await q('DELETE FROM scraps WHERE id = $1', [Number(params.get('id'))]);
});
