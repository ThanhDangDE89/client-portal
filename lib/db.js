// Kết nối Postgres + chạy migration (migrations/*.sql theo thứ tự tên file, mỗi file 1 lần).
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const cfg = require('./config');

const pool = new Pool({ connectionString: cfg.databaseUrl, max: 10 });
pool.on('error', (e) => console.error('Postgres lỗi:', e.message));

const q = (text, params) => pool.query(text, params);
const one = async (text, params) => (await pool.query(text, params)).rows[0] || null;
const many = async (text, params) => (await pool.query(text, params)).rows;

async function tx(fn) {
  const c = await pool.connect();
  try { await c.query('BEGIN'); const r = await fn(c); await c.query('COMMIT'); return r; }
  catch (e) { await c.query('ROLLBACK'); throw e; }
  finally { c.release(); }
}

async function migrate() {
  // Khoá để web và pipeline khởi động cùng lúc không chạy migration 2 lần
  await tx(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(771100)');
    await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await c.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    const dir = path.join(cfg.ROOT, 'migrations');
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
      if (done.has(f)) continue;
      await c.query(fs.readFileSync(path.join(dir, f), 'utf8'));
      await c.query('INSERT INTO schema_migrations(name) VALUES ($1)', [f]);
      console.log('Migration:', f);
    }
  });
}

// Chờ Postgres sẵn sàng (container có thể vừa khởi động)
async function waitReady(tries = 30) {
  for (let i = 0; i < tries; i++) {
    try { await pool.query('SELECT 1'); return; } catch (e) { if (i === tries - 1) throw e; await new Promise((r) => setTimeout(r, 1000)); }
  }
}

module.exports = { pool, q, one, many, tx, migrate, waitReady };
