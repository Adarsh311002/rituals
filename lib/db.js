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
  `CREATE TABLE IF NOT EXISTS meals (
     id SERIAL PRIMARY KEY,
     day TEXT NOT NULL,
     meal_type TEXT NOT NULL DEFAULT 'snack',
     title TEXT NOT NULL,
     items TEXT NOT NULL DEFAULT '[]',
     calories REAL NOT NULL DEFAULT 0,
     protein REAL NOT NULL DEFAULT 0,
     carbs REAL NOT NULL DEFAULT 0,
     fat REAL NOT NULL DEFAULT 0,
     fiber REAL NOT NULL DEFAULT 0,
     sugar REAL NOT NULL DEFAULT 0,
     sodium REAL NOT NULL DEFAULT 0,
     notes TEXT NOT NULL DEFAULT '',
     created_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS meals_day_idx ON meals(day)`,
  `CREATE TABLE IF NOT EXISTS meditations (
     id SERIAL PRIMARY KEY,
     day TEXT NOT NULL,
     minutes REAL NOT NULL,
     sound TEXT NOT NULL DEFAULT '',
     created_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS streaks (
     id SERIAL PRIMARY KEY,
     title TEXT NOT NULL,
     start_day TEXT NOT NULL,
     end_day TEXT,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS streak_tasks (
     id SERIAL PRIMARY KEY,
     streak_id INT NOT NULL REFERENCES streaks(id) ON DELETE CASCADE,
     title TEXT NOT NULL,
     sort INT NOT NULL DEFAULT 0
   )`,
  `CREATE TABLE IF NOT EXISTS streak_logs (
     task_id INT NOT NULL REFERENCES streak_tasks(id) ON DELETE CASCADE,
     day TEXT NOT NULL,
     PRIMARY KEY (task_id, day)
   )`,
  `CREATE TABLE IF NOT EXISTS projects (
     id SERIAL PRIMARY KEY,
     title TEXT NOT NULL,
     description TEXT NOT NULL DEFAULT '',
     color TEXT NOT NULL DEFAULT 'gold',
     target_date TEXT,
     status TEXT NOT NULL DEFAULT 'active',
     modules TEXT NOT NULL DEFAULT '[]',
     progress_mode TEXT NOT NULL DEFAULT 'auto',
     progress INT NOT NULL DEFAULT 0,
     checkin_label TEXT NOT NULL DEFAULT '',
     sort INT NOT NULL DEFAULT 0,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS project_items (
     id SERIAL PRIMARY KEY,
     project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
     kind TEXT NOT NULL,
     title TEXT NOT NULL,
     body TEXT NOT NULL DEFAULT '',
     due TEXT,
     done BOOLEAN NOT NULL DEFAULT FALSE,
     priority INT NOT NULL DEFAULT 0,
     data TEXT NOT NULL DEFAULT '{}',
     created_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS project_items_pid_idx ON project_items(project_id)`,
  `CREATE TABLE IF NOT EXISTS project_entries (
     id SERIAL PRIMARY KEY,
     project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
     item_id INT REFERENCES project_items(id) ON DELETE CASCADE,
     kind TEXT NOT NULL,
     day TEXT NOT NULL,
     value REAL NOT NULL DEFAULT 0,
     note TEXT NOT NULL DEFAULT '',
     created_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS project_entries_pid_idx ON project_entries(project_id)`,
  `CREATE TABLE IF NOT EXISTS scraps (
     id SERIAL PRIMARY KEY,
     body TEXT NOT NULL,
     pinned BOOLEAN NOT NULL DEFAULT FALSE,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
     updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS settings (
     key TEXT PRIMARY KEY,
     value TEXT NOT NULL
   )`,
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

const SCHEMA_KEY = SCHEMA.join('|');

export async function getDb() {
  // Re-run the (idempotent) schema whenever it changes, e.g. after a code update in a long-running dev server.
  if (!g.__dbReady || g.__dbSchemaKey !== SCHEMA_KEY) {
    g.__dbSchemaKey = SCHEMA_KEY;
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
