const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');

let pool = null;

if (process.env.DATABASE_URL) {
  const useSSL =
    process.env.PGSSL === 'true' ||
    process.env.DATABASE_URL.includes('sslmode=require');

  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
    ssl: useSSL ? { rejectUnauthorized: false } : false,
  });

  pool.on('error', (err) => {
    console.error('[Postgres] Unexpected pool error:', err.message);
  });
}

async function initDatabase(retries = 5, delayMs = 2000) {
  if (!pool) {
    console.log('[Postgres] DATABASE_URL not configured. Running without PostgreSQL persistence.');
    return false;
  }

  const schemaPath = path.join(__dirname, 'init.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await pool.query(sql);
      console.log('[Postgres] Connected and schema initialized.');
      return true;
    } catch (err) {
      console.warn(`[Postgres] Init attempt ${attempt}/${retries} failed: ${err.message}`);
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  console.error('[Postgres] Could not connect after retries. Falling back to in-memory mode.');
  return false;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, key] = stored.split(':');
  const keyBuf = Buffer.from(key, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

module.exports = {
  pool,
  initDatabase,
  hashPassword,
  verifyPassword,
};
