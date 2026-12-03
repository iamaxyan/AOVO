/**
 * VibeMatch — Production Server
 *
 * One Node process:
 *   1. Serves the React client from client/dist (or public/ as fallback).
 *   2. Runs a WebSocket server for matchmaking with preference-based matching.
 *   3. Relays WebRTC signaling (SDP + ICE) between paired peers.
 *   4. Exposes REST API for reports, blocks, and ICE config.
 *
 * The server NEVER touches media. Audio/video flows browser-to-browser (P2P).
 */

require('dotenv').config();

const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const { pool, initDatabase, hashPassword, verifyPassword } = require('./db/pool');

let pgReady = false;

// --- Supabase (optional legacy fallback) ---
let supabase = null;
try {
  const { createClient } = require('@supabase/supabase-js');
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) {
    supabase = createClient(url, key);
    console.log('[Supabase] Connected for server-side operations.');
  }
} catch {
  // Optional
}

// --- Express App ---
const app = express();
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: false, // CSP is complex with WebRTC, disable for now
}));

// CORS support for split deployments (e.g. Netlify frontend -> VPS backend)
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && (allowedOrigins.length === 0 || allowedOrigins.includes('*') || allowedOrigins.includes(origin))) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigins.length === 0 ? '*' : origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

app.use(express.json());

// Rate limiters
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 50,
  message: { error: 'Too many requests. Try again later.' },
});

const reportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: 'Too many reports. Try again later.' },
});

// Health check
app.get('/healthz', (_req, res) => res.status(200).send('ok'));

// --- API Routes ---

// ICE / TURN configuration — serve TURN credentials from env vars
app.get('/api/ice-config', (req, res) => {
  const iceServers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.relay.metered.ca:80' },
  ];

  const turnUrls = process.env.TURN_URLS;
  const turnUsername = process.env.TURN_USERNAME;
  const turnCredential = process.env.TURN_CREDENTIAL;

  if (turnUrls && turnUsername && turnCredential) {
    const urls = turnUrls.split(',').map((u) => u.trim());
    iceServers.push({
      urls,
      username: turnUsername,
      credential: turnCredential,
    });
  }

  res.json({ iceServers });
});

// --- Auth & Profile API (PostgreSQL) ---

app.post('/api/auth/signup', apiLimiter, async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password || String(password).length < 6) {
    return res.status(400).json({ error: 'Valid email and password (6+ chars) are required.' });
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const id = 'user_' + crypto.randomUUID();
  const displayName = normalizedEmail.split('@')[0];

  if (!pgReady || !pool) {
    return res.json({
      user: { id, email: normalizedEmail, is_anonymous: false, created_at: new Date().toISOString() },
      profile: null,
      persisted: false,
    });
  }

  try {
    const existing = await pool.query('SELECT id FROM public.users WHERE email = $1', [normalizedEmail]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    const passwordHash = hashPassword(String(password));
    await pool.query(
      'INSERT INTO public.users (id, email, password_hash, is_guest) VALUES ($1, $2, $3, false)',
      [id, normalizedEmail, passwordHash]
    );
    const { rows } = await pool.query(
      `INSERT INTO public.profiles (id, display_name, is_guest, is_verified)
       VALUES ($1, $2, false, true) RETURNING *`,
      [id, displayName]
    );
    return res.json({
      user: { id, email: normalizedEmail, is_anonymous: false, created_at: rows[0].created_at },
      profile: rows[0],
      persisted: true,
    });
  } catch (err) {
    console.error('[Auth] Signup error:', err.message);
    return res.status(500).json({ error: 'Failed to create account.' });
  }
});

app.post('/api/auth/signin', apiLimiter, async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const normalizedEmail = String(email).trim().toLowerCase();

  if (!pgReady || !pool) {
    const id = 'user_' + crypto.createHash('sha256').update(normalizedEmail).digest('hex').slice(0, 12);
    return res.json({
      user: { id, email: normalizedEmail, is_anonymous: false, created_at: new Date().toISOString() },
      profile: null,
      persisted: false,
    });
  }

  try {
    const { rows: users } = await pool.query(
      'SELECT id, email, password_hash, is_guest, created_at FROM public.users WHERE email = $1',
      [normalizedEmail]
    );
    if (users.length === 0 || !verifyPassword(String(password), users[0].password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const u = users[0];
    const { rows: profiles } = await pool.query('SELECT * FROM public.profiles WHERE id = $1', [u.id]);
    return res.json({
      user: { id: u.id, email: u.email, is_anonymous: u.is_guest, created_at: u.created_at },
      profile: profiles[0] || null,
      persisted: true,
    });
  } catch (err) {
    console.error('[Auth] Signin error:', err.message);
    return res.status(500).json({ error: 'Failed to sign in.' });
  }
});

app.post('/api/auth/guest', apiLimiter, async (_req, res) => {
  const id = 'guest_' + crypto.randomUUID().slice(0, 12);
  const displayName = 'Guest_' + id.slice(-4);

  if (!pgReady || !pool) {
    return res.json({
      user: { id, is_anonymous: true, created_at: new Date().toISOString() },
      profile: null,
      persisted: false,
    });
  }

  try {
    await pool.query(
      'INSERT INTO public.users (id, is_guest) VALUES ($1, true) ON CONFLICT (id) DO NOTHING',
      [id]
    );
    await pool.query(
      'INSERT INTO public.profiles (id, display_name, is_guest) VALUES ($1, $2, true) ON CONFLICT (id) DO NOTHING',
      [id, displayName]
    );
    return res.json({
      user: { id, is_anonymous: true, created_at: new Date().toISOString() },
      profile: null,
      persisted: true,
    });
  } catch (err) {
    console.error('[Auth] Guest session error:', err.message);
    return res.status(500).json({ error: 'Failed to create guest session.' });
  }
});

app.post('/api/auth/upgrade', apiLimiter, async (req, res) => {
  const { id, email, password } = req.body || {};
  if (!id || !email) {
    return res.status(400).json({ error: 'User ID and email are required.' });
  }
  const normalizedEmail = String(email).trim().toLowerCase();

  if (!pgReady || !pool) {
    return res.json({ success: true, persisted: false });
  }

  try {
    const passwordHash = password ? hashPassword(String(password)) : null;
    await pool.query(
      `INSERT INTO public.users (id, email, password_hash, is_guest)
       VALUES ($1, $2, $3, false)
       ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, password_hash = COALESCE(EXCLUDED.password_hash, public.users.password_hash), is_guest = false`,
      [id, normalizedEmail, passwordHash]
    );
    await pool.query(
      `UPDATE public.profiles SET is_guest = false, is_verified = true, updated_at = now() WHERE id = $1`,
      [id]
    );
    return res.json({ success: true, persisted: true });
  } catch (err) {
    console.error('[Auth] Upgrade error:', err.message);
    return res.status(500).json({ error: 'Failed to upgrade account.' });
  }
});

app.get('/api/profile/:id', async (req, res) => {
  if (!pgReady || !pool) {
    return res.json({ profile: null, persisted: false });
  }
  try {
    const { rows } = await pool.query('SELECT * FROM public.profiles WHERE id = $1', [req.params.id]);
    return res.json({ profile: rows[0] || null, persisted: true });
  } catch (err) {
    console.error('[Profile] Fetch error:', err.message);
    return res.status(500).json({ error: 'Failed to load profile.' });
  }
});

app.put('/api/profile/:id', async (req, res) => {
  const id = req.params.id;
  const {
    display_name = 'Anonymous',
    is_guest = true,
    is_verified = false,
    age_confirmed = false,
    guidelines_accepted = false,
    onboarding_complete = false,
    language = 'any',
    interests = [],
  } = req.body || {};

  if (!pgReady || !pool) {
    return res.json({ profile: { id, ...req.body }, persisted: false });
  }

  try {
    await pool.query(
      'INSERT INTO public.users (id, is_guest) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING',
      [id, Boolean(is_guest)]
    );
    const { rows } = await pool.query(
      `INSERT INTO public.profiles (
        id, display_name, is_guest, is_verified, age_confirmed,
        guidelines_accepted, onboarding_complete, language, interests, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
      ON CONFLICT (id) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        is_guest = EXCLUDED.is_guest,
        is_verified = EXCLUDED.is_verified,
        age_confirmed = EXCLUDED.age_confirmed,
        guidelines_accepted = EXCLUDED.guidelines_accepted,
        onboarding_complete = EXCLUDED.onboarding_complete,
        language = EXCLUDED.language,
        interests = EXCLUDED.interests,
        updated_at = now()
      RETURNING *`,
      [
        id,
        String(display_name).slice(0, 50),
        Boolean(is_guest),
        Boolean(is_verified),
        Boolean(age_confirmed),
        Boolean(guidelines_accepted),
        Boolean(onboarding_complete),
        String(language || 'any'),
        Array.isArray(interests) ? interests.map(String) : [],
      ]
    );
    return res.json({ profile: rows[0], persisted: true });
  } catch (err) {
    console.error('[Profile] Upsert error:', err.message);
    return res.status(500).json({ error: 'Failed to save profile.' });
  }
});

app.delete('/api/profile/:id', async (req, res) => {
  if (!pgReady || !pool) {
    return res.json({ success: true, persisted: false });
  }
  try {
    await pool.query('DELETE FROM public.users WHERE id = $1', [req.params.id]);
    await pool.query('DELETE FROM public.blocks WHERE blocker_id = $1', [req.params.id]);
    return res.json({ success: true, persisted: true });
  } catch (err) {
    console.error('[Profile] Delete error:', err.message);
    return res.status(500).json({ error: 'Failed to delete account.' });
  }
});

// Report endpoint
app.post('/api/report', reportLimiter, async (req, res) => {
  const { category, note, reporter_id, reported_session_id } = req.body;

  if (!category) {
    return res.status(400).json({ error: 'Category is required.' });
  }

  const validCategories = ['nudity_sexual', 'harassment', 'hate_speech', 'scam_spam', 'underage', 'other'];
  if (!validCategories.includes(category)) {
    return res.status(400).json({ error: 'Invalid category.' });
  }

  const report = {
    id: crypto.randomUUID(),
    reporter_id: reporter_id || null,
    reported_session_id: reported_session_id || 'unknown',
    category,
    note: note ? String(note).slice(0, 500) : null,
    moderation_status: 'pending',
    created_at: new Date().toISOString(),
  };

  console.log(`[Report] ${JSON.stringify(report)}`);

  if (pgReady && pool) {
    try {
      await pool.query(
        `INSERT INTO public.reports (id, reporter_id, reported_session_id, category, note, moderation_status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          report.id,
          report.reporter_id,
          report.reported_session_id,
          report.category,
          report.note,
          report.moderation_status,
          report.created_at,
        ]
      );
    } catch (err) {
      console.error('[Report] Postgres insert error:', err.message);
    }
  } else if (supabase) {
    try {
      const { error } = await supabase.from('reports').insert(report);
      if (error) console.error('[Report] Supabase insert error:', error.message);
    } catch (err) {
      console.error('[Report] Supabase error:', err.message);
    }
  }

  res.json({ success: true });
});

// Block endpoint
app.post('/api/block', apiLimiter, async (req, res) => {
  const { blocker_id, blocked_session_id } = req.body;

  if (!blocker_id) {
    return res.status(400).json({ error: 'Blocker ID is required.' });
  }

  const blockedId = blocked_session_id || 'unknown';
  const block = {
    blocker_id,
    blocked_session_id: blockedId,
    created_at: new Date().toISOString(),
  };

  console.log(`[Block] ${JSON.stringify(block)}`);

  // Add to in-memory block list
  if (!blockList.has(blocker_id)) {
    blockList.set(blocker_id, new Set());
  }
  blockList.get(blocker_id).add(blockedId);

  if (pgReady && pool) {
    try {
      await pool.query(
        `INSERT INTO public.blocks (blocker_id, blocked_session_id)
         VALUES ($1, $2) ON CONFLICT (blocker_id, blocked_session_id) DO NOTHING`,
        [blocker_id, blockedId]
      );
    } catch (err) {
      console.error('[Block] Postgres insert error:', err.message);
    }
  } else if (supabase) {
    try {
      const { error } = await supabase.from('blocks').insert(block);
      if (error && !error.message.includes('duplicate')) {
        console.error('[Block] Supabase insert error:', error.message);
      }
    } catch (err) {
      console.error('[Block] Supabase error:', err.message);
    }
  }

  res.json({ success: true });
});

// Serve React app (client/dist) or fall back to public/
const clientDistPath = path.join(__dirname, 'client', 'dist');
const publicPath = path.join(__dirname, 'public');

const fs = require('fs');
const servePath = fs.existsSync(clientDistPath) ? clientDistPath : publicPath;
console.log(`[Static] Serving from: ${servePath}`);

app.use(express.static(servePath));

// SPA fallback — serve index.html for all non-API/non-asset routes
app.get('*', (req, res) => {
  // Don't serve index.html for API routes or known static files
  if (req.path.startsWith('/api/') || req.path === '/healthz') {
    return res.status(404).json({ error: 'Not found' });
  }
  res.sendFile(path.join(servePath, 'index.html'));
});

// --- WebSocket Matchmaking Server ---
const server = http.createServer(app);
// Tune HTTP keep-alive for Render / reverse proxies under high concurrency
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

const wss = new WebSocketServer({
  server,
  perMessageDeflate: false, // Save ~300-500KB RAM per connection (critical for 1000+ users)
  maxPayload: 64 * 1024, // 64KB max signaling/chat payload
});

/**
 * clients: id -> { ws, state, partnerId, userId, preferences }
 *   state: 'idle' | 'waiting' | 'paired'
 * waitingSet: Set of waiting client ids in insertion (FIFO) order — O(1) add/delete/has.
 * blockList: userId -> Set of blocked session ids
 */
const clients = new Map();
const waitingSet = new Set();
const blockList = new Map();

// Load block list from PostgreSQL (or Supabase fallback) on startup
async function loadBlockList() {
  if (pgReady && pool) {
    try {
      const { rows } = await pool.query('SELECT blocker_id, blocked_session_id FROM public.blocks');
      for (const row of rows) {
        if (!blockList.has(row.blocker_id)) {
          blockList.set(row.blocker_id, new Set());
        }
        blockList.get(row.blocker_id).add(row.blocked_session_id);
      }
      console.log(`[Blocks] Loaded ${rows.length} block entries from PostgreSQL.`);
    } catch (err) {
      console.error('[Blocks] Failed to load from PostgreSQL:', err.message);
    }
    return;
  }

  if (!supabase) return;
  try {
    const { data, error } = await supabase.from('blocks').select('blocker_id, blocked_session_id');
    if (error) throw error;
    for (const row of data || []) {
      if (!blockList.has(row.blocker_id)) {
        blockList.set(row.blocker_id, new Set());
      }
      blockList.get(row.blocker_id).add(row.blocked_session_id);
    }
    console.log(`[Blocks] Loaded ${data?.length || 0} block entries.`);
  } catch (err) {
    console.error('[Blocks] Failed to load:', err.message);
  }
}

initDatabase().then((ready) => {
  pgReady = ready;
  return loadBlockList();
});

// WS message rate limiting (O(1) zero-allocation fixed-window counter)
const rateCounters = new Map();
const MAX_MESSAGES_PER_SECOND = 30;

function isRateLimited(id) {
  const now = Date.now();
  let entry = rateCounters.get(id);
  if (!entry || now >= entry.resetAt) {
    entry = { count: 1, resetAt: now + 1000 };
    rateCounters.set(id, entry);
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_MESSAGES_PER_SECOND;
}

function send(id, obj) {
  const c = clients.get(id);
  if (c && c.ws.readyState === c.ws.OPEN) {
    c.ws.send(JSON.stringify(obj));
  }
}

function removeFromQueue(id) {
  waitingSet.delete(id);
}

function separate(id, notifyPartner) {
  const me = clients.get(id);
  if (!me) return null;
  const partnerId = me.partnerId;
  me.partnerId = null;

  if (partnerId) {
    const partner = clients.get(partnerId);
    if (partner) {
      partner.partnerId = null;
      partner.state = 'idle';
      if (notifyPartner) send(partnerId, { type: 'partner-left' });
    }
  }
  return partnerId;
}

/** Check if two users have blocked each other */
function isBlocked(userIdA, sessionIdA, userIdB, sessionIdB) {
  // Check if A blocked B
  if (userIdA && blockList.has(userIdA)) {
    if (blockList.get(userIdA).has(sessionIdB)) return true;
  }
  // Check if B blocked A
  if (userIdB && blockList.has(userIdB)) {
    if (blockList.get(userIdB).has(sessionIdA)) return true;
  }
  return false;
}

/** Calculate match score based on shared preferences */
function matchScore(a, b) {
  let score = 0;
  const prefA = a.preferences || {};
  const prefB = b.preferences || {};

  // Language match
  if (prefA.language && prefB.language) {
    if (prefA.language === prefB.language) score += 10;
    else if (prefA.language === 'any' || prefB.language === 'any') score += 5;
  }

  // Interest overlap
  const intA = prefA.interests || [];
  const intB = prefB.interests || [];
  const shared = intA.filter((i) => intB.includes(i));
  score += shared.length * 3;

  return score;
}

const MAX_CANDIDATES_SCAN = 40; // Bound per-user scan so matchmaking stays O(1) at 1000+ users

/** Pair off everyone we can, preferring preference matches in bounded O(1) time per user. */
function tryMatch() {
  if (waitingSet.size < 2) return;

  // Prune any stale/non-waiting entries in a single pass
  const candidates = [];
  for (const id of waitingSet) {
    const c = clients.get(id);
    if (!c || c.state !== 'waiting') {
      waitingSet.delete(id);
    } else {
      candidates.push(id);
    }
  }

  if (candidates.length < 2) return;

  const paired = new Set();

  for (let i = 0; i < candidates.length; i++) {
    const aId = candidates[i];
    if (paired.has(aId)) continue;
    const a = clients.get(aId);
    if (!a) continue;

    let bestId = null;
    let bestScore = -1;
    let scanned = 0;

    for (let j = i + 1; j < candidates.length && scanned < MAX_CANDIDATES_SCAN; j++) {
      const bId = candidates[j];
      if (paired.has(bId)) continue;
      const b = clients.get(bId);
      if (!b) continue;
      scanned += 1;

      if (a.userId && b.userId && a.userId === b.userId) continue;
      if (isBlocked(a.userId, aId, b.userId, bId)) continue;

      const score = matchScore(a, b);
      if (score > bestScore) {
        bestScore = score;
        bestId = bId;
        // Perfect language + multiple interest match -> pair immediately
        if (score >= 16) break;
      }
    }

    if (bestId !== null) {
      const bClient = clients.get(bestId);

      a.state = 'paired';
      a.partnerId = bestId;
      bClient.state = 'paired';
      bClient.partnerId = aId;

      paired.add(aId);
      paired.add(bestId);
      waitingSet.delete(aId);
      waitingSet.delete(bestId);

      send(aId, { type: 'matched', role: 'initiator', partnerSessionId: bestId });
      send(bestId, { type: 'matched', role: 'receiver', partnerSessionId: aId });
    }
  }
}

function joinQueue(id) {
  const me = clients.get(id);
  if (!me) return;
  if (me.state === 'paired') separate(id, true);
  me.state = 'waiting';
  waitingSet.add(id);
  send(id, { type: 'waiting' });
  tryMatch();
}

function handleMessage(id, msg) {
  const me = clients.get(id);
  if (!me) return;

  switch (msg.type) {
    case 'authenticate':
      // Store the user's Supabase ID for block checking
      if (msg.userId) {
        me.userId = msg.userId;
      }
      break;

    case 'ready':
      // Store preferences for matching
      if (msg.preferences) {
        me.preferences = msg.preferences;
      }
      joinQueue(id);
      break;

    case 'signal':
      if (me.state === 'paired' && me.partnerId) {
        send(me.partnerId, { type: 'signal', data: msg.data });
      }
      break;

    case 'chat':
      if (me.state === 'paired' && me.partnerId && msg.data) {
        send(me.partnerId, { type: 'chat', data: msg.data });
      }
      break;

    case 'next':
      separate(id, true);
      joinQueue(id);
      break;

    case 'report': {
      const partnerId = me.partnerId;
      console.log(`[Report] ${id} (user:${me.userId || 'anon'}) reported ${partnerId || '(none)'} reason:${msg.reason || 'unknown'} at ${new Date().toISOString()}`);
      separate(id, true);
      joinQueue(id);
      break;
    }

    case 'stop':
      separate(id, true);
      me.state = 'idle';
      removeFromQueue(id);
      break;

    case 'ping':
      send(id, { type: 'pong' });
      break;

    default:
      break;
  }
}

// --- Heartbeat ---
function heartbeat() {
  this.isAlive = true;
}

wss.on('connection', (ws) => {
  const id = crypto.randomUUID();
  clients.set(id, { ws, state: 'idle', partnerId: null, userId: null, preferences: null });

  ws.isAlive = true;
  ws.on('pong', heartbeat);

  ws.on('message', (raw) => {
    if (isRateLimited(id)) return; // Drop messages from rate-limited clients

    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (msg && typeof msg.type === 'string') handleMessage(id, msg);
  });

  ws.on('close', () => {
    removeFromQueue(id);
    separate(id, true);
    clients.delete(id);
    rateCounters.delete(id);
  });

  ws.on('error', () => {
    // Swallow socket errors; 'close' will clean up.
  });
});

const heartbeatInterval = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) return ws.terminate();
    ws.isAlive = false;
    ws.ping();
  });
}, 30000);

wss.on('close', () => clearInterval(heartbeatInterval));

server.listen(PORT, () => {
  console.log(`VibeMatch listening on http://localhost:${PORT}`);
});
