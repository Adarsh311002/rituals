// Database layer.
// Production (Vercel): Neon serverless Postgres over HTTP, via DATABASE_URL / POSTGRES_URL.
//   Neon's free plan suspends idle compute but wakes it automatically on the next query,
//   and never pauses or deletes the project for inactivity, so nothing needs redeploying.
// Local dev without a DATABASE_URL: embedded Postgres (PGlite) stored in ./.data/pglite.

const g = globalThis;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS habits (
     id SERIAL PRIMARY KEY,
     title TEXT NOT NULL,
     created_on TEXT NOT NULL,
     sort INT NOT NULL DEFAULT 0,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS habit_logs (
     habit_id INT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
     day TEXT NOT NULL,
     PRIMARY KEY (habit_id, day)
   )`,
  `CREATE TABLE IF NOT EXISTS todos (
     id SERIAL PRIMARY KEY,
     title TEXT NOT NULL,
     day TEXT NOT NULL,
     done BOOLEAN NOT NULL DEFAULT FALSE,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS todos_day_idx ON todos(day)`,
  `CREATE TABLE IF NOT EXISTS goals (
     id SERIAL PRIMARY KEY,
     kind TEXT NOT NULL,
     period TEXT NOT NULL,
     title TEXT NOT NULL,
     notes TEXT NOT NULL DEFAULT '',
     done BOOLEAN NOT NULL DEFAULT FALSE,
     progress INT NOT NULL DEFAULT 0,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS goals_kind_period_idx ON goals(kind, period)`,
];

async function connect() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    const { neon } = await import('@neondatabase/serverless');
    const sql = neon(url);
    return (text, params = []) => sql.query(text, params);
  }
  if (process.env.VERCEL) {
    throw new Error('DATABASE_URL is not set. Add a Neon database in Vercel > Storage and redeploy.');
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const fs = await import('fs');
  fs.mkdirSync('./.data', { recursive: true });
  if (!g.__pglite) g.__pglite = new PGlite('./.data/pglite');
  const db = g.__pglite;
  return async (text, params = []) => (await db.query(text, params)).rows;
}

export async function getDb() {
  if (!g.__dbReady) {
    g.__dbReady = (async () => {
      const q = await connect();
      for (const stmt of SCHEMA) await q(stmt);
      return q;
    })().catch((e) => {
      g.__dbReady = null;
      throw e;
    });
  }
  return g.__dbReady;
}
