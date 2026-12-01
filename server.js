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

// --- Supabase (optional, for report/block persistence) ---
let supabase = null;
try {
  const { createClient } = require('@supabase/supabase-js');
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) {
    supabase = createClient(url, key);
    console.log('[Supabase] Connected for server-side operations.');
  } else {
    console.log('[Supabase] Credentials not configured. Reports/blocks will be logged only.');
  }
} catch {
  console.log('[Supabase] Module not available. Reports/blocks will be logged only.');
}

// --- Express App ---
const app = express();
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: false, // CSP is complex with WebRTC, disable for now
}));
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

  if (supabase) {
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

  const block = {
    blocker_id,
    blocked_session_id: blocked_session_id || 'unknown',
    created_at: new Date().toISOString(),
  };

  console.log(`[Block] ${JSON.stringify(block)}`);

  // Add to in-memory block list
  if (!blockList.has(blocker_id)) {
    blockList.set(blocker_id, new Set());
  }
  blockList.get(blocker_id).add(blocked_session_id);

  if (supabase) {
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
const wss = new WebSocketServer({ server });

/**
 * clients: id -> { ws, state, partnerId, userId, preferences }
 *   state: 'idle' | 'waiting' | 'paired'
 * waiting: FIFO queue of client ids looking for a partner.
 * blockList: userId -> Set of blocked session ids
 */
const clients = new Map();
let waiting = [];
const blockList = new Map();

// Load block list from Supabase on startup
async function loadBlockList() {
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
loadBlockList();

// WS message rate limiting
const messageTimestamps = new Map();
const MAX_MESSAGES_PER_SECOND = 30;

function isRateLimited(id) {
  const now = Date.now();
  if (!messageTimestamps.has(id)) {
    messageTimestamps.set(id, []);
  }
  const timestamps = messageTimestamps.get(id);
  // Remove timestamps older than 1 second
  while (timestamps.length > 0 && timestamps[0] < now - 1000) {
    timestamps.shift();
  }
  if (timestamps.length >= MAX_MESSAGES_PER_SECOND) {
    return true;
  }
  timestamps.push(now);
  return false;
}

function send(id, obj) {
  const c = clients.get(id);
  if (c && c.ws.readyState === c.ws.OPEN) {
    c.ws.send(JSON.stringify(obj));
  }
}

function removeFromQueue(id) {
  waiting = waiting.filter((x) => x !== id);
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

/** Pair off everyone we can, preferring preference matches. */
function tryMatch() {
  if (waiting.length < 2) return;

  // Build list of valid waiting clients
  const validWaiting = waiting.filter((id) => {
    const c = clients.get(id);
    return c && c.state === 'waiting';
  });
  waiting = validWaiting;

  if (validWaiting.length < 2) return;

  // Try to find best pairs
  const paired = new Set();

  for (let i = 0; i < validWaiting.length; i++) {
    if (paired.has(validWaiting[i])) continue;
    const a = clients.get(validWaiting[i]);
    if (!a) continue;

    let bestMatch = null;
    let bestScore = -1;

    for (let j = i + 1; j < validWaiting.length; j++) {
      if (paired.has(validWaiting[j])) continue;
      const b = clients.get(validWaiting[j]);
      if (!b) continue;

      // Prevent matching a user with themselves and check blocks
      if (a.userId && b.userId && a.userId === b.userId) continue;
      if (isBlocked(a.userId, validWaiting[i], b.userId, validWaiting[j])) continue;

      const score = matchScore(a, b);
      if (score > bestScore) {
        bestScore = score;
        bestMatch = j;
      }
    }

    // If no preference match found, pair with anyone unblocked
    if (bestMatch === null) {
      for (let j = i + 1; j < validWaiting.length; j++) {
        if (paired.has(validWaiting[j])) continue;
        const b = clients.get(validWaiting[j]);
        if (!b) continue;
        if (a.userId && b.userId && a.userId === b.userId) continue;
        if (isBlocked(a.userId, validWaiting[i], b.userId, validWaiting[j])) continue;
        bestMatch = j;
        break;
      }
    }

    if (bestMatch !== null) {
      const aId = validWaiting[i];
      const bId = validWaiting[bestMatch];
      const aClient = clients.get(aId);
      const bClient = clients.get(bId);

      aClient.state = 'paired';
      aClient.partnerId = bId;
      bClient.state = 'paired';
      bClient.partnerId = aId;

      paired.add(aId);
      paired.add(bId);

      send(aId, { type: 'matched', role: 'initiator', partnerSessionId: bId });
      send(bId, { type: 'matched', role: 'receiver', partnerSessionId: aId });
    }
  }

  // Remove paired clients from waiting queue
  waiting = waiting.filter((id) => !paired.has(id));
}

function joinQueue(id) {
  const me = clients.get(id);
  if (!me) return;
  if (me.state === 'paired') separate(id, true);
  me.state = 'waiting';
  if (!waiting.includes(id)) waiting.push(id);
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
    messageTimestamps.delete(id);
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
