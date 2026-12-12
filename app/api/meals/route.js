import { route, bad, isDay, cleanTitle } from '@/lib/auth';
import { cleanItems, totals, NUTRIENT_KEYS } from '@/lib/nutrition';

export const dynamic = 'force-dynamic';

const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];
const COLS = `id, day, meal_type, title, items, notes, ${NUTRIENT_KEYS.join(', ')}`;
const parse = (r) => ({ ...r, items: JSON.parse(r.items || '[]') });

// ?day=YYYY-MM-DD -> meals of that day.  ?from=&to= -> daily totals for a range.
export const GET = route(async ({ q, params }) => {
  const from = params.get('from');
  const to = params.get('to');
  if (isDay(from) && isDay(to)) {
    return q(
      `SELECT day, ${NUTRIENT_KEYS.map((k) => `SUM(${k}) AS ${k}`).join(', ')}, COUNT(*) AS meals
       FROM meals WHERE day >= $1 AND day <= $2 GROUP BY day ORDER BY day`,
      [from, to]
    );
  }
  const day = params.get('day');
  if (!isDay(day)) throw bad('day is required');
  const rows = await q(`SELECT ${COLS} FROM meals WHERE day = $1 ORDER BY created_at, id`, [day]);
  return rows.map(parse);
});

function values(body) {
  const items = cleanItems(body.items);
  if (!items.length) throw bad('Add at least one food item');
  const t = totals(items);
  const type = MEAL_TYPES.includes(body.meal_type) ? body.meal_type : 'snack';
  return { items, t, type, title: cleanTitle(body.title), notes: String(body.notes || '').slice(0, 1000) };
}

export const POST = route(async ({ q, body }) => {
  if (!isDay(body.day)) throw bad('Bad day');
  const v = values(body);
  const [row] = await q(
    `INSERT INTO meals (day, meal_type, title, items, notes, ${NUTRIENT_KEYS.join(', ')})
     VALUES ($1, $2, $3, $4, $5, ${NUTRIENT_KEYS.map((_, i) => '$' + (i + 6)).join(', ')})
     RETURNING ${COLS}`,
    [body.day, v.type, v.title, JSON.stringify(v.items), v.notes, ...NUTRIENT_KEYS.map((k) => v.t[k])]
  );
  return parse(row);
});

export const PATCH = route(async ({ q, body }) => {
  const v = values(body);
  const [row] = await q(
    `UPDATE meals SET meal_type = $2, title = $3, items = $4, notes = $5,
       ${NUTRIENT_KEYS.map((k, i) => `${k} = $${i + 6}`).join(', ')}
     WHERE id = $1 RETURNING ${COLS}`,
    [Number(body.id), v.type, v.title, JSON.stringify(v.items), v.notes, ...NUTRIENT_KEYS.map((k) => v.t[k])]
  );
  return row ? parse(row) : null;
});

export const DELETE = route(async ({ q, params }) => {
  await q('DELETE FROM meals WHERE id = $1', [Number(params.get('id'))]);
});
