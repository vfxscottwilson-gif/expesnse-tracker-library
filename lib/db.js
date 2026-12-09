// Database access. Production: Neon Postgres over HTTP. Local development: SQLite file.
// Every query uses $1-style placeholders and a SQL subset that both engines understand.

let ready = null;

export class NoDatabaseError extends Error {}

function findUrl() {
  const e = process.env;
  return (
    e.DATABASE_URL || e.POSTGRES_URL || e.NEON_DATABASE_URL || e.STORAGE_DATABASE_URL ||
    e.STORAGE_URL || e.DATABASE_URL_UNPOOLED || e.POSTGRES_URL_NON_POOLING || ''
  );
}

async function open() {
  const url = findUrl();
  if (url) {
    const { neon } = await import('@neondatabase/serverless');
    const sql = neon(url);
    return { engine: 'postgres', q: (text, params = []) => sql.query(text, params) };
  }
  if (process.env.VERCEL) throw new NoDatabaseError('no database configured');
  const { DatabaseSync } = await import('node:sqlite');
  const fs = await import('node:fs');
  const path = process.env.TEAMHUB_SQLITE || '.data/teamhub.sqlite';
  if (path !== ':memory:') fs.mkdirSync(path.replace(/\/[^/]*$/, '') || '.', { recursive: true });
  const db = new DatabaseSync(path);
  return {
    engine: 'sqlite',
    q: async (text, params = []) => {
      const stmt = db.prepare(text.replace(/\$(\d+)/g, '?$1'));
      if (/^\s*(select|with)/i.test(text)) return stmt.all(...params);
      stmt.run(...params);
      return [];
    },
  };
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS records (
     id TEXT PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL,
     updated_at TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, rev INTEGER NOT NULL DEFAULT 1)`,
  `CREATE INDEX IF NOT EXISTS records_updated ON records (updated_at)`,
  `CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS files (
     id TEXT PRIMARY KEY, type TEXT NOT NULL, size INTEGER NOT NULL,
     store TEXT NOT NULL, data TEXT, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS rate (k TEXT PRIMARY KEY, n INTEGER NOT NULL, reset_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS backups (day TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL)`,
];

async function init() {
  const db = await open();
  let ok = false;
  try {
    const r = await db.q(`SELECT v FROM kv WHERE k = 'schema'`);
    ok = r.length > 0 && r[0].v === '1';
  } catch { /* tables do not exist yet */ }
  if (!ok) {
    for (const s of SCHEMA) await db.q(s);
    await db.q(`INSERT INTO kv (k, v) VALUES ('schema', '1') ON CONFLICT (k) DO NOTHING`);
  }
  return db;
}

export function getDb() {
  if (!ready) ready = init().catch((e) => { ready = null; throw e; });
  return ready;
}
