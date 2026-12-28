import { route, bad } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const KEYS = ['targets', 'birth'];

const validBirth = (v) =>
  v && typeof v === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(v.date) && (!v.time || /^\d{2}:\d{2}$/.test(v.time));

export const GET = route(async ({ q }) => {
  const rows = await q('SELECT key, value FROM settings');
  return Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)]));
});

export const POST = route(async ({ q, body }) => {
  if (!KEYS.includes(body.key)) throw bad('Unknown setting');
  if (body.key === 'birth' && !validBirth(body.value)) throw bad('Invalid date of birth');
  await q(
    'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
    [body.key, JSON.stringify(body.value ?? null)]
  );
});
