import { route, bad } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const KEYS = ['targets'];

export const GET = route(async ({ q }) => {
  const rows = await q('SELECT key, value FROM settings');
  return Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)]));
});

export const POST = route(async ({ q, body }) => {
  if (!KEYS.includes(body.key)) throw bad('Unknown setting');
  await q(
    'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
    [body.key, JSON.stringify(body.value ?? null)]
  );
});
