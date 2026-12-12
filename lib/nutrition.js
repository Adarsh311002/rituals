// Shared nutrient keys: [key, label, unit]
export const NUTRIENTS = [
  ['calories', 'Calories', 'kcal'],
  ['protein', 'Protein', 'g'],
  ['carbs', 'Carbs', 'g'],
  ['fat', 'Fat', 'g'],
  ['fiber', 'Fiber', 'g'],
  ['sugar', 'Sugar', 'g'],
  ['sodium', 'Sodium', 'mg'],
];
export const NUTRIENT_KEYS = NUTRIENTS.map((n) => n[0]);

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : 0;
};

// Normalise an items array and compute totals from it.
export function cleanItems(items) {
  return (Array.isArray(items) ? items : []).slice(0, 40).map((it) => {
    const out = { name: String(it.name || 'Item').slice(0, 120), quantity: String(it.quantity || '').slice(0, 80) };
    for (const k of NUTRIENT_KEYS) out[k] = num(it[k]);
    return out;
  });
}

export function totals(items) {
  const t = {};
  for (const k of NUTRIENT_KEYS) t[k] = Math.round(items.reduce((s, it) => s + (Number(it[k]) || 0), 0) * 10) / 10;
  return t;
}
