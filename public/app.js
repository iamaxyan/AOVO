/**
 * Aovo web client.
 *
 * Responsibilities:
 *   - Gate on 18+.
 *   - Grab the local camera/mic (getUserMedia).
 *   - Talk to the signaling server over WebSocket.
 *   - Drive one RTCPeerConnection per stranger (offer/answer + ICE).
 */

// --- WebRTC config -----------------------------------------------------------
// STUN handles ~80% of connections. TURN relay covers the rest (strict/CGNAT/
// university networks). Metered.ca hosted relay with per-credential auth.
const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.relay.metered.ca:80' },
    {
      urls: 'turn:global.relay.metered.ca:80',
      username: '5ce8b765302fd450159d2df6',
      credential: 'fNwjOOlt7jHGRsuK',
    },
    {
      urls: 'turn:global.relay.metered.ca:80?transport=tcp',
      username: '5ce8b765302fd450159d2df6',
      credential: 'fNwjOOlt7jHGRsuK',
    },
    {
      urls: 'turn:global.relay.metered.ca:443',
      username: '5ce8b765302fd450159d2df6',
      credential: 'fNwjOOlt7jHGRsuK',
    },
    {
      urls: 'turns:global.relay.metered.ca:443?transport=tcp',
      username: '5ce8b765302fd450159d2df6',
      credential: 'fNwjOOlt7jHGRsuK',
    },
  ],
};

// Set to true to print WebRTC diagnostics to the browser console.
const DEBUG = true;
function log(...args) {
  if (DEBUG) console.log('[aovo]', ...args);
}

// --- State -------------------------------------------------------------------
let ws = null;
let pc = null;
let localStream = null;
let state = 'idle'; // idle | searching | connecting | connected
let pendingCandidates = []; // ICE that arrived before remoteDescription was set

// --- DOM ---------------------------------------------------------------------
const gate = document.getElementById('gate');
const agreeBtn = document.getElementById('agreeBtn');
const leaveBtn = document.getElementById('leaveBtn');

const statusEl = document.getElementById('status');
const remoteVideo = document.getElementById('remoteVideo');
const localVideo = document.getElementById('localVideo');
const placeholder = document.getElementById('remotePlaceholder');
const placeholderText = document.getElementById('placeholderText');

const startBtn = document.getElementById('startBtn');
const nextBtn = document.getElementById('nextBtn');
const stopBtn = document.getElementById('stopBtn');
const reportBtn = document.getElementById('reportBtn');

const AGE_KEY = 'aovo_age_ok';

// --- UI helpers --------------------------------------------------------------
function status(text) {
  statusEl.textContent = text;
}

function setState(next) {
  state = next;
  const searching = next === 'searching';
  const live = next === 'connecting' || next === 'connected';

  startBtn.hidden = next !== 'idle';
  stopBtn.hidden = next === 'idle';
  nextBtn.hidden = !(searching || live);
  reportBtn.hidden = !live;

  // Show the remote placeholder whenever there's no live stranger.
  placeholder.hidden = next === 'connected';

  switch (next) {
    case 'idle':
      status('Ready. Click Start to meet someone.');
      placeholderText.innerHTML = 'Click <strong>Start</strong> to begin';
      break;
    case 'searching':
      status('Looking for someone…');
      placeholderText.textContent = 'Looking for someone…';
      break;
    case 'connecting':
      status('Connecting…');
      placeholderText.textContent = 'Connecting…';
      break;
    case 'connected':
      status('Connected — say hi! 👋');
      break;
  }
}

// --- Media -------------------------------------------------------------------
async function initMedia() {
  if (localStream) return true;
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    localVideo.srcObject = localStream;
    return true;
  } catch (err) {
    status('Camera/mic access is required. Allow permissions and click Start again.');
    return false;
  }
}

// --- Signaling socket --------------------------------------------------------
function connectWS() {
  return new Promise((resolve, reject) => {
    if (ws && ws.readyState === WebSocket.OPEN) return resolve();
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}`);
    ws.onopen = () => resolve();
    ws.onerror = () => reject(new Error('WebSocket error'));
    ws.onclose = () => {
      cleanupPeer();
      if (state !== 'idle') {
        setState('idle');
        status('Disconnected from server. Click Start to reconnect.');
      }
    };
    ws.onmessage = onMessage;
  });
}

function wsSend(obj) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
}

function sendSignal(data) {
  wsSend({ type: 'signal', data });
}

async function onMessage(event) {
  let msg;
  try {
    msg = JSON.parse(event.data);
  } catch {
    return;
  }

  switch (msg.type) {
    case 'waiting':
      setState('searching');
      break;

    case 'matched':
      setState('connecting');
      setupPeer();
      if (msg.role === 'initiator') await makeOffer();
      break;

    case 'signal':
      await handleSignal(msg.data);
      break;

    case 'partner-left':
      cleanupPeer();
      // Automatically look for the next stranger.
      if (state === 'connecting' || state === 'connected' || state === 'searching') {
        wsSend({ type: 'ready' });
        setState('searching');
        status('Stranger left. Finding someone new…');
      }
      break;

    default:
      break;
  }
}

// --- WebRTC ------------------------------------------------------------------
function setupPeer() {
  cleanupPeer();
  pc = new RTCPeerConnection(RTC_CONFIG);
  pendingCandidates = [];

  localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));

  pc.ontrack = (e) => {
    log('ontrack — remote media received');
    remoteVideo.srcObject = e.streams[0];
  };

  pc.onicecandidate = (e) => {
    if (e.candidate) {
      // candidate.type: host = LAN, srflx = via STUN, relay = via TURN
      log('local candidate:', e.candidate.type, e.candidate.protocol, e.candidate.address || '');
      sendSignal({ candidate: e.candidate });
    } else {
      log('local ICE gathering complete');
    }
  };

  pc.onicecandidateerror = (e) => {
    // errorCode 701 on a turn: URL = TURN server unreachable / bad credentials.
    log('ICE candidate error:', e.errorCode, e.url, e.errorText);
  };

  pc.oniceconnectionstatechange = () => {
    if (pc) log('iceConnectionState:', pc.iceConnectionState);
  };

  pc.onconnectionstatechange = () => {
    if (!pc) return;
    const cs = pc.connectionState;
    log('connectionState:', cs);
    if (cs === 'connected') {
      setState('connected');
    } else if (cs === 'failed') {
      // ICE tried every path and none worked — needs a working TURN relay.
      log('connection FAILED — no viable ICE path (STUN insufficient, TURN missing/dead)');
      cleanupPeer();
      wsSend({ type: 'next' });
      setState('searching');
      status('Could not connect to that stranger. Finding someone new…');
    }
  };
}

async function makeOffer() {
  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    sendSignal({ sdp: pc.localDescription });
  } catch (err) {
    // Ignore; connection-state handler will recover.
  }
}

async function handleSignal(data) {
  if (!pc) return;
  try {
    if (data.sdp) {
      await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
      // Flush any ICE that arrived early.
      for (const c of pendingCandidates) {
        try { await pc.addIceCandidate(c); } catch {}
      }
      pendingCandidates = [];

      if (data.sdp.type === 'offer') {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendSignal({ sdp: pc.localDescription });
      }
    } else if (data.candidate) {
      if (pc.remoteDescription && pc.remoteDescription.type) {
        await pc.addIceCandidate(data.candidate);
      } else {
        pendingCandidates.push(data.candidate);
      }
    }
  } catch (err) {
    // Malformed/late signal — safe to ignore.
  }
}

function cleanupPeer() {
  if (pc) {
    pc.ontrack = null;
    pc.onicecandidate = null;
    pc.onicecandidateerror = null;
    pc.oniceconnectionstatechange = null;
    pc.onconnectionstatechange = null;
    try { pc.close(); } catch {}
    pc = null;
  }
  pendingCandidates = [];
  remoteVideo.srcObject = null;
}

// --- Button actions ----------------------------------------------------------
async function start() {
  startBtn.disabled = true;
  try {
    if (!(await initMedia())) return;
    await connectWS();
    wsSend({ type: 'ready' });
    setState('searching');
  } catch (err) {
    status('Could not reach the server. Try again in a moment.');
    setState('idle');
  } finally {
    startBtn.disabled = false;
  }
}

function next() {
  cleanupPeer();
  wsSend({ type: 'next' });
  setState('searching');
}

function stop() {
  cleanupPeer();
  wsSend({ type: 'stop' });
  setState('idle');
}

function report() {
  wsSend({ type: 'report' });
  cleanupPeer();
  setState('searching');
  status('Thanks — the stranger was reported. Finding someone new…');
}

startBtn.addEventListener('click', start);
nextBtn.addEventListener('click', next);
stopBtn.addEventListener('click', stop);
reportBtn.addEventListener('click', report);

// --- 18+ gate ----------------------------------------------------------------
function initGate() {
  if (localStorage.getItem(AGE_KEY) === 'yes') {
    gate.hidden = true;
  } else {
    gate.hidden = false;
  }
}

agreeBtn.addEventListener('click', () => {
  localStorage.setItem(AGE_KEY, 'yes');
  gate.hidden = true;
});

leaveBtn.addEventListener('click', () => {
  window.location.href = 'https://www.google.com';
});

// --- Init --------------------------------------------------------------------
initGate();
setState('idle');
