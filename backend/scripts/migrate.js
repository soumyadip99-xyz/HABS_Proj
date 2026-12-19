// Applies every SQL file in database/migrations (in name order) that has not been applied yet.
// Usage: npm run migrate
// Fresh install order: schema.sql -> seed.sql -> npm run migrate
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mysql = require('mysql2/promise');

const DIR = path.join(__dirname, '..', '..', 'database', 'migrations');

const connect = () =>
  mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'hospital_db',
    multipleStatements: true,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
  });

const files = () => fs.readdirSync(DIR).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();

async function ensureTable(conn) {
  await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name VARCHAR(255) PRIMARY KEY,
    applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB`);
}

// Used by server.js at startup.
async function pending(conn) {
  await ensureTable(conn);
  const [done] = await conn.query('SELECT name FROM schema_migrations');
  const applied = new Set(done.map((r) => r.name));
  return files().filter((f) => !applied.has(f));
}

async function run() {
  const conn = await connect();
  try {
    const todo = await pending(conn);
    if (!todo.length) { console.log('Database is up to date. Nothing to apply.'); return; }
    for (const f of todo) {
      console.log(`Applying ${f} ...`);
      // MySQL DDL cannot be rolled back, so if a file fails halfway fix the cause and re-run
      // (or restore the database backup you took before migrating).
      await conn.query(fs.readFileSync(path.join(DIR, f), 'utf8'));
      await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [f]);
      console.log(`  done`);
    }
    console.log('Migrations finished.');
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  run().catch((err) => {
    console.error('\nMigration failed:', err.message);
    console.error('Tip: make sure schema.sql and seed.sql were imported first, and take a database backup before retrying.');
    process.exit(1);
  });
}

module.exports = { pending };
