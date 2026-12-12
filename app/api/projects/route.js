import { route, bad, isDay, cleanTitle } from '@/lib/auth';
import { COLORS, MODULE_IDS, projectProgress } from '@/lib/projects';

export const dynamic = 'force-dynamic';

const PCOLS = 'id, title, description, color, target_date, status, modules, progress_mode, progress, checkin_label, sort';
const parseProject = (p) => ({ ...p, modules: JSON.parse(p.modules || '[]') });
const parseItem = (i) => ({ ...i, data: JSON.parse(i.data || '{}') });

// GET            -> all projects with summary (progress, counts)
// GET ?id=5      -> one project with all its items and entries
export const GET = route(async ({ q, params }) => {
  const id = params.get('id');
  if (id) {
    const [p] = await q(`SELECT ${PCOLS} FROM projects WHERE id = $1`, [Number(id)]);
    if (!p) throw Object.assign(new Error('Project not found'), { status: 404 });
    const items = (await q('SELECT id, project_id, kind, title, body, due, done, priority, data, created_at FROM project_items WHERE project_id = $1 ORDER BY id', [p.id])).map(parseItem);
    const entries = await q('SELECT id, item_id, kind, day, value, note FROM project_entries WHERE project_id = $1 ORDER BY day, id', [p.id]);
    return { project: parseProject(p), items, entries };
  }
  const projects = (await q(`SELECT ${PCOLS} FROM projects ORDER BY sort, id`)).map(parseProject);
  const items = (await q("SELECT id, project_id, kind, done, data FROM project_items WHERE kind <> 'note'")).map(parseItem);
  const entries = await q("SELECT id, project_id, item_id, kind, day, value FROM project_entries WHERE kind = 'metric'");
  const today = params.get('today');
  const checkins = isDay(today)
    ? await q("SELECT project_id FROM project_entries WHERE kind = 'checkin' AND day = $1", [today])
    : [];
  return projects.map((p) => {
    const its = items.filter((i) => i.project_id === p.id);
    const tasks = its.filter((i) => i.kind === 'task');
    return {
      ...p,
      pct: Math.round(projectProgress(p, its, entries.filter((e) => e.project_id === p.id)) * 100),
      tasks_open: tasks.filter((t) => !t.done).length,
      tasks_total: tasks.length,
      checked_today: checkins.some((c) => c.project_id === p.id),
    };
  });
});

function fields(body, partial) {
  const out = {};
  if (!partial || body.title !== undefined) out.title = cleanTitle(body.title);
  if (body.description !== undefined) out.description = String(body.description).slice(0, 4000);
  if (body.color !== undefined) out.color = COLORS[body.color] ? body.color : 'gold';
  if (body.target_date !== undefined) {
    if (body.target_date && !isDay(body.target_date)) throw bad('Bad target date');
    out.target_date = body.target_date || null;
  }
  if (body.status !== undefined) out.status = ['active', 'paused', 'done'].includes(body.status) ? body.status : 'active';
  if (body.modules !== undefined) out.modules = JSON.stringify((body.modules || []).filter((m) => MODULE_IDS.includes(m)));
  if (body.progress_mode !== undefined) out.progress_mode = body.progress_mode === 'manual' ? 'manual' : 'auto';
  if (body.progress !== undefined) out.progress = Math.max(0, Math.min(100, Math.round(Number(body.progress) || 0)));
  if (body.checkin_label !== undefined) out.checkin_label = String(body.checkin_label).slice(0, 200);
  return out;
}

export const POST = route(async ({ q, body }) => {
  const f = fields({ modules: ['tasks', 'notes'], ...body }, false);
  const keys = Object.keys(f);
  const [row] = await q(
    `INSERT INTO projects (${keys.join(', ')}, sort) VALUES (${keys.map((_, i) => '$' + (i + 1)).join(', ')},
       COALESCE((SELECT MAX(sort) + 1 FROM projects), 0)) RETURNING ${PCOLS}`,
    keys.map((k) => f[k])
  );
  return parseProject(row);
});

export const PATCH = route(async ({ q, body }) => {
  const f = fields(body, true);
  const keys = Object.keys(f);
  if (!keys.length) return { ok: true };
  const [row] = await q(
    `UPDATE projects SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1 RETURNING ${PCOLS}`,
    [Number(body.id), ...keys.map((k) => f[k])]
  );
  return row ? parseProject(row) : null;
});

export const DELETE = route(async ({ q, params }) => {
  await q('DELETE FROM projects WHERE id = $1', [Number(params.get('id'))]);
});
