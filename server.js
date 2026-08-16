/**
 * VibeMatch — random video chat.
 *
 * One Node process does three jobs:
 *   1. Serves the static web client in /public.
 *   2. Runs a WebSocket server for matchmaking.
 *   3. Relays WebRTC signaling (SDP + ICE) between paired peers.
 *
 * The server NEVER touches media. Audio/video flows browser-to-browser (P2P)
 * over WebRTC; this server only introduces two strangers and forwards the
 * handshake messages they need to connect directly.
 */

const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;

const app = express();
app.get('/healthz', (_req, res) => res.status(200).send('ok'));
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

/**
 * clients: id -> { ws, state, partnerId }
 *   state: 'idle' | 'waiting' | 'paired'
 * waiting: FIFO queue of client ids looking for a partner.
 */
const clients = new Map();
let waiting = [];

function send(id, obj) {
  const c = clients.get(id);
  if (c && c.ws.readyState === c.ws.OPEN) {
    c.ws.send(JSON.stringify(obj));
  }
}

function removeFromQueue(id) {
  waiting = waiting.filter((x) => x !== id);
}

/**
 * Break the pairing for `id`. Optionally tell the (soon ex-)partner that their
 * stranger left, and drop them back to idle so their client can re-queue.
 * Returns the former partner's id (or null).
 */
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

/** Pair off everyone we can. Skips stale entries defensively. */
function tryMatch() {
  while (waiting.length >= 2) {
    const aId = waiting.shift();
    const a = clients.get(aId);
    if (!a || a.state !== 'waiting') continue; // stale, drop it

    // find the next still-valid partner
    let bId = null;
    let b = null;
    while (waiting.length > 0) {
      const cand = waiting.shift();
      const c = clients.get(cand);
      if (c && c.state === 'waiting') {
        bId = cand;
        b = c;
        break;
      }
    }

    if (!b) {
      // no valid partner right now — keep `a` waiting at the front
      waiting.unshift(aId);
      return;
    }

    a.state = 'paired';
    a.partnerId = bId;
    b.state = 'paired';
    b.partnerId = aId;

    // Roles decide who sends the WebRTC offer first.
    send(aId, { type: 'matched', role: 'initiator' });
    send(bId, { type: 'matched', role: 'receiver' });
  }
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
    case 'ready':
      joinQueue(id);
      break;

    case 'signal':
      // Forward SDP/ICE straight to the current partner.
      if (me.state === 'paired' && me.partnerId) {
        send(me.partnerId, { type: 'signal', data: msg.data });
      }
      break;

    case 'next':
      // Skip current stranger, then look for a new one.
      separate(id, true);
      joinQueue(id);
      break;

    case 'report': {
      const partnerId = me.partnerId;
      console.log(`[report] ${id} reported ${partnerId || '(none)'} at ${new Date().toISOString()}`);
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

// --- Heartbeat: drop dead sockets so they don't linger in the queue ---
function heartbeat() {
  this.isAlive = true;
}

wss.on('connection', (ws) => {
  const id = crypto.randomUUID();
  clients.set(id, { ws, state: 'idle', partnerId: null });

  ws.isAlive = true;
  ws.on('pong', heartbeat);

  ws.on('message', (raw) => {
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
