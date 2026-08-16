/**
 * VibeMatch — Modern 1-on-1 Video Chat Web Application.
 *
 * Features:
 *   - 18+ Age Verification Gate with localStorage cache
 *   - Dynamic Media Capture (Camera / Mic with live mute & camera toggle)
 *   - WebRTC P2P Video + Audio & RTCDataChannel text chat
 *   - Audio Feedback via Web Audio API
 *   - Dual View Layouts: Floating Picture-in-Picture & 50/50 Split View
 *   - Real-time Call Duration counter
 *   - Interactive Report & Feedback modals
 *   - Keyboard shortcuts & Toast notifications
 */

// --- WebRTC Configuration ---------------------------------------------------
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

const DEBUG = true;
function log(...args) {
  if (DEBUG) console.log('[VibeMatch]', ...args);
}

// --- State Variables ---------------------------------------------------------
let ws = null;
let pc = null;
let dataChannel = null;
let localStream = null;
let state = 'idle'; // 'idle' | 'searching' | 'connecting' | 'connected'
let pendingCandidates = [];

let isMicMuted = false;
let isCamOff = false;
let isMirrored = true;
let isVoiceOnly = false;
let facingMode = 'user'; // 'user' = front, 'environment' = back
let callStartTime = null;
let timerInterval = null;

const AGE_KEY = 'vibematch_age_ok';

// --- DOM Element References --------------------------------------------------
// Gate
const gate = document.getElementById('gate');
const agreeBtn = document.getElementById('agreeBtn');
const leaveBtn = document.getElementById('leaveBtn');

// Topbar & Status
const statusPill = document.getElementById('statusPill');
const statusEl = document.getElementById('status');
const callTimerEl = document.getElementById('callTimer');
const layoutToggleBtn = document.getElementById('layoutToggleBtn');
const shortcutsBtn = document.getElementById('shortcutsBtn');
const chatToggleBtn = document.getElementById('chatToggleBtn');
const chatUnreadDot = document.getElementById('chatUnreadDot');

// Video Container & Cards
const videoContainer = document.getElementById('videoContainer');
const remoteVideo = document.getElementById('remoteVideo');
const localVideo = document.getElementById('localVideo');
const remotePlaceholder = document.getElementById('remotePlaceholder');
const placeholderHeading = document.getElementById('placeholderHeading');
const placeholderText = document.getElementById('placeholderText');
const localPlaceholder = document.getElementById('localPlaceholder');
const remoteTagText = document.getElementById('remoteTagText');
const mirrorToggleBtn = document.getElementById('mirrorToggleBtn');

// Island Control Buttons
const startBtn = document.getElementById('startBtn');
const voiceOnlyBtn = document.getElementById('voiceOnlyBtn');
const nextBtn = document.getElementById('nextBtn');
const stopBtn = document.getElementById('stopBtn');
const micToggleBtn = document.getElementById('micToggleBtn');
const camToggleBtn = document.getElementById('camToggleBtn');
const flipCamBtn = document.getElementById('flipCamBtn');
const fullscreenBtn = document.getElementById('fullscreenBtn');
const reportBtn = document.getElementById('reportBtn');

// Text Chat Drawer
const chatDrawer = document.getElementById('chatDrawer');
const closeChatBtn = document.getElementById('closeChatBtn');
const chatMessages = document.getElementById('chatMessages');
const chatForm = document.getElementById('chatForm');
const chatInput = document.getElementById('chatInput');
const chatSendBtn = document.getElementById('chatSendBtn');

// Modals & Toast
const reportModal = document.getElementById('reportModal');
const closeReportBtn = document.getElementById('closeReportBtn');
const cancelReportBtn = document.getElementById('cancelReportBtn');
const confirmReportBtn = document.getElementById('confirmReportBtn');

const shortcutsModal = document.getElementById('shortcutsModal');
const closeShortcutsBtn = document.getElementById('closeShortcutsBtn');
const gotItShortcutsBtn = document.getElementById('gotItShortcutsBtn');
const toastContainer = document.getElementById('toastContainer');

// --- Web Audio Synthesizer (Zero External Dependencies) ----------------------
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioCtx = new AudioContext();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

function playTone(freq, type, duration, gainVal = 0.1) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch (e) {
    // Audio autostart policy safe ignore
  }
}

function playConnectChime() {
  setTimeout(() => playTone(587.33, 'sine', 0.2, 0.08), 0); // D5
  setTimeout(() => playTone(880.00, 'sine', 0.35, 0.1), 120); // A5
}

function playDisconnectChime() {
  setTimeout(() => playTone(520, 'sine', 0.18, 0.08), 0);
  setTimeout(() => playTone(390, 'sine', 0.25, 0.08), 100);
}

function playMessagePop() {
  playTone(800, 'triangle', 0.1, 0.06);
}

// --- Toast Notifications ----------------------------------------------------
function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-10px)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// --- Call Timer -------------------------------------------------------------
function startTimer() {
  stopTimer();
  callStartTime = Date.now();
  callTimerEl.hidden = false;
  callTimerEl.textContent = '00:00';

  timerInterval = setInterval(() => {
    if (!callStartTime) return;
    const diff = Math.floor((Date.now() - callStartTime) / 1000);
    const mins = String(Math.floor(diff / 60)).padStart(2, '0');
    const secs = String(diff % 60).padStart(2, '0');
    callTimerEl.textContent = `${mins}:${secs}`;
  }, 1000);
}

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  callStartTime = null;
  callTimerEl.hidden = true;
  callTimerEl.textContent = '00:00';
}

// --- UI State Transitions ---------------------------------------------------
function setState(next) {
  state = next;
  const live = next === 'connected';
  const connecting = next === 'connecting';
  const searching = next === 'searching';
  const busy = live || connecting || searching;

  startBtn.hidden = next !== 'idle';
  voiceOnlyBtn.hidden = next !== 'idle';
  stopBtn.hidden = next === 'idle';
  nextBtn.hidden = !busy;
  reportBtn.hidden = !live;

  remotePlaceholder.hidden = live;

  // Reset classes on status pill
  statusPill.className = 'status-pill';

  switch (next) {
    case 'idle':
      statusPill.classList.add('status-idle');
      statusEl.textContent = 'Ready to connect';
      placeholderHeading.textContent = 'Start Matching';
      placeholderText.innerHTML = 'Choose <strong>Video Call</strong> or <strong>Voice Only</strong> to begin';
      remoteTagText.textContent = 'Stranger';
      stopTimer();
      setChatEnabled(false);
      break;

    case 'searching':
      statusPill.classList.add('status-searching');
      statusEl.textContent = 'Looking for someone…';
      placeholderHeading.textContent = 'Finding a Match…';
      placeholderText.textContent = 'Scanning for available partners around the world';
      remoteTagText.textContent = 'Connecting…';
      stopTimer();
      setChatEnabled(false);
      break;

    case 'connecting':
      statusPill.classList.add('status-searching');
      statusEl.textContent = 'Connecting to stranger…';
      placeholderHeading.textContent = 'Handshaking…';
      placeholderText.textContent = 'Establishing secure peer-to-peer video connection';
      remoteTagText.textContent = 'Handshake…';
      stopTimer();
      setChatEnabled(false);
      break;

    case 'connected':
      statusPill.classList.add('status-connected');
      statusEl.textContent = 'Live Session';
      remoteTagText.textContent = 'Stranger';
      startTimer();
      playConnectChime();
      setChatEnabled(true);
      showToast('Connected to stranger! Say hi 👋', 'success');
      break;
  }
}

// --- Media Capture ----------------------------------------------------------
async function initMedia() {
  if (localStream) return true;
  try {
    const constraints = { audio: true };
    if (!isVoiceOnly) {
      constraints.video = {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: facingMode,
      };
    }
    localStream = await navigator.mediaDevices.getUserMedia(constraints);
    localVideo.srcObject = localStream;
    if (!isVoiceOnly && isMirrored) localVideo.classList.add('mirrored');
    // If voice-only, inject overlay on local card
    updateVoiceOnlyUI();
    return true;
  } catch (err) {
    log('getUserMedia error:', err);
    statusEl.textContent = isVoiceOnly
      ? 'Microphone permission required.'
      : 'Camera & Microphone permissions required.';
    showToast(
      isVoiceOnly
        ? 'Microphone access is required for voice chat.'
        : 'Camera & Microphone access is required to chat.',
      'danger'
    );
    return false;
  }
}

function updateVoiceOnlyUI() {
  // Remove any existing voice overlays
  document.querySelectorAll('.voice-only-overlay').forEach((el) => el.remove());

  if (isVoiceOnly) {
    // Add overlay to local card
    const localOverlay = createVoiceOverlay('You (Voice Only)');
    document.getElementById('localCard').appendChild(localOverlay);
    localVideo.style.display = 'none';
    localPlaceholder.hidden = true;
    camToggleBtn.style.display = 'none';
    flipCamBtn.style.display = 'none';
  } else {
    localVideo.style.display = 'block';
    camToggleBtn.style.display = '';
    flipCamBtn.style.display = '';
  }
}

function createVoiceOverlay(label) {
  const overlay = document.createElement('div');
  overlay.className = 'voice-only-overlay';
  overlay.innerHTML = `
    <div class="voice-icon">
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
        <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
        <line x1="12" y1="19" x2="12" y2="22"/>
      </svg>
    </div>
    <span class="voice-label">${label}</span>
    <span class="voice-sub">Audio-only mode active</span>
  `;
  return overlay;
}

function addRemoteVoiceOverlay() {
  const remoteCard = document.getElementById('remoteCard');
  // Only add if voice-only and no existing overlay
  if (isVoiceOnly && !remoteCard.querySelector('.voice-only-overlay')) {
    const overlay = createVoiceOverlay('Stranger (Voice)');
    remoteCard.appendChild(overlay);
    remoteVideo.style.display = 'none';
  }
}

function toggleMicrophone() {
  if (!localStream) return;
  isMicMuted = !isMicMuted;
  localStream.getAudioTracks().forEach((track) => {
    track.enabled = !isMicMuted;
  });
  micToggleBtn.classList.toggle('off', isMicMuted);
  micToggleBtn.title = isMicMuted ? 'Unmute Microphone (M)' : 'Mute Microphone (M)';
  showToast(isMicMuted ? 'Microphone muted' : 'Microphone unmuted', 'info');
}

function toggleCamera() {
  if (!localStream || isVoiceOnly) return;
  isCamOff = !isCamOff;
  localStream.getVideoTracks().forEach((track) => {
    track.enabled = !isCamOff;
  });
  camToggleBtn.classList.toggle('off', isCamOff);
  camToggleBtn.title = isCamOff ? 'Turn On Camera (V)' : 'Turn Off Camera (V)';
  localPlaceholder.hidden = !isCamOff;
  showToast(isCamOff ? 'Camera turned off' : 'Camera turned on', 'info');
}

function toggleMirror() {
  isMirrored = !isMirrored;
  localVideo.classList.toggle('mirrored', isMirrored);
  showToast(isMirrored ? 'Camera preview mirrored' : 'Camera mirror disabled', 'info');
}

async function flipCamera() {
  if (isVoiceOnly || !localStream) return;

  // Toggle facing mode
  facingMode = facingMode === 'user' ? 'environment' : 'user';

  // Play spin animation on button
  flipCamBtn.classList.add('flipping');
  setTimeout(() => flipCamBtn.classList.remove('flipping'), 400);

  try {
    // Stop old video tracks
    localStream.getVideoTracks().forEach((track) => track.stop());

    // Get new video track with toggled facingMode
    const newStream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: facingMode,
      },
    });

    const newVideoTrack = newStream.getVideoTracks()[0];

    // Replace old video track in local stream
    const oldVideoTrack = localStream.getVideoTracks()[0];
    if (oldVideoTrack) localStream.removeTrack(oldVideoTrack);
    localStream.addTrack(newVideoTrack);

    // Update local preview
    localVideo.srcObject = localStream;

    // If connected, replace the video track on the peer connection in-place
    if (pc) {
      const senders = pc.getSenders();
      const videoSender = senders.find((s) => s.track && s.track.kind === 'video');
      if (videoSender) {
        await videoSender.replaceTrack(newVideoTrack);
      }
    }

    // Auto-mirror front camera, don't mirror back camera
    isMirrored = facingMode === 'user';
    localVideo.classList.toggle('mirrored', isMirrored);

    showToast(
      facingMode === 'user' ? 'Switched to front camera' : 'Switched to rear camera',
      'info'
    );
  } catch (err) {
    log('Flip camera error:', err);
    // Revert facing mode if failed
    facingMode = facingMode === 'user' ? 'environment' : 'user';
    showToast('Could not switch camera. Device may only have one camera.', 'danger');
  }
}

// --- WebSocket Signaling ----------------------------------------------------
function connectWS() {
  return new Promise((resolve, reject) => {
    if (ws && ws.readyState === WebSocket.OPEN) return resolve();
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}`);

    ws.onopen = () => {
      log('WebSocket connected');
      resolve();
    };

    ws.onerror = (err) => {
      log('WebSocket error', err);
      reject(new Error('WebSocket connection failed'));
    };

    ws.onclose = () => {
      log('WebSocket closed');
      cleanupPeer();
      if (state !== 'idle') {
        setState('idle');
        showToast('Disconnected from signaling server.', 'danger');
      }
    };

    ws.onmessage = onMessage;
  });
}

function wsSend(obj) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(obj));
  }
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
      if (msg.role === 'initiator') {
        // Initiator creates RTCDataChannel
        setupDataChannel(pc.createDataChannel('chat'));
        await makeOffer();
      }
      break;

    case 'signal':
      await handleSignal(msg.data);
      break;

    case 'partner-left':
      playDisconnectChime();
      showToast('Stranger left the conversation.', 'info');
      cleanupPeer();
      if (state === 'connecting' || state === 'connected' || state === 'searching') {
        wsSend({ type: 'ready' });
        setState('searching');
      }
      break;

    default:
      break;
  }
}

// --- WebRTC Peer Connection --------------------------------------------------
function setupPeer() {
  cleanupPeer();
  pc = new RTCPeerConnection(RTC_CONFIG);
  pendingCandidates = [];

  if (localStream) {
    localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
  }

  pc.ondatachannel = (e) => {
    setupDataChannel(e.channel);
  };

  pc.ontrack = (e) => {
    log('ontrack — remote track received');
    if (isVoiceOnly) {
      // In voice-only, we still receive the remote audio via the stream
      // but show a voice overlay instead of video
      remoteVideo.srcObject = e.streams[0];
      addRemoteVoiceOverlay();
    } else {
      remoteVideo.srcObject = e.streams[0];
    }
  };

  pc.onicecandidate = (e) => {
    if (e.candidate) {
      sendSignal({ candidate: e.candidate });
    }
  };

  pc.onconnectionstatechange = () => {
    if (!pc) return;
    const cs = pc.connectionState;
    log('connectionState changed:', cs);
    if (cs === 'connected') {
      setState('connected');
    } else if (cs === 'failed' || cs === 'disconnected') {
      cleanupPeer();
      wsSend({ type: 'next' });
      setState('searching');
      showToast('Connection interrupted. Finding someone new…', 'info');
    }
  };
}

async function makeOffer() {
  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    sendSignal({ sdp: pc.localDescription });
  } catch (err) {
    log('Error creating offer:', err);
  }
}

async function handleSignal(data) {
  if (!pc) return;
  try {
    if (data.sdp) {
      await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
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
    log('Signal error:', err);
  }
}

function cleanupPeer() {
  if (pc) {
    pc.ontrack = null;
    pc.onicecandidate = null;
    pc.onconnectionstatechange = null;
    pc.ondatachannel = null;
    try { pc.close(); } catch {}
    pc = null;
  }
  if (dataChannel) {
    try { dataChannel.close(); } catch {}
    dataChannel = null;
  }
  pendingCandidates = [];
  remoteVideo.srcObject = null;
  remoteVideo.style.display = '';
  // Clean up voice overlays from remote card
  const remoteCard = document.getElementById('remoteCard');
  remoteCard.querySelectorAll('.voice-only-overlay').forEach((el) => el.remove());
}

// --- WebRTC DataChannel (Text Chat) ------------------------------------------
function setupDataChannel(channel) {
  dataChannel = channel;
  dataChannel.onopen = () => {
    log('DataChannel opened');
    setChatEnabled(true);
  };
  dataChannel.onclose = () => {
    log('DataChannel closed');
    setChatEnabled(false);
  };
  dataChannel.onmessage = (e) => {
    try {
      const data = JSON.parse(e.data);
      if (data.text) {
        appendChatMessage(data.text, 'theirs');
        playMessagePop();
        if (chatDrawer.hidden) {
          chatUnreadDot.hidden = false;
        }
      }
    } catch {
      appendChatMessage(e.data, 'theirs');
    }
  };
}

function setChatEnabled(enabled) {
  chatInput.disabled = !enabled;
  chatSendBtn.disabled = !enabled;
  if (!enabled) {
    chatInput.placeholder = 'Connect to start chatting…';
  } else {
    chatInput.placeholder = 'Type a message…';
  }
}

function appendChatMessage(text, sender) {
  const bubble = document.createElement('div');
  bubble.className = `chat-bubble ${sender}`;

  const msgText = document.createElement('span');
  msgText.textContent = text;
  bubble.appendChild(msgText);

  const time = document.createElement('span');
  time.className = 'chat-bubble-time';
  const now = new Date();
  time.textContent = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`;
  bubble.appendChild(time);

  chatMessages.appendChild(bubble);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function sendChatMessage(e) {
  if (e) e.preventDefault();
  const text = chatInput.value.trim();
  if (!text || !dataChannel || dataChannel.readyState !== 'open') return;

  dataChannel.send(JSON.stringify({ text }));
  appendChatMessage(text, 'mine');
  chatInput.value = '';
}

// --- Action Handlers ---------------------------------------------------------
async function start(voiceOnly = false) {
  isVoiceOnly = voiceOnly;
  getAudioContext(); // Initialize audio context on first user gesture
  startBtn.disabled = true;
  voiceOnlyBtn.disabled = true;
  try {
    if (!(await initMedia())) return;
    await connectWS();
    wsSend({ type: 'ready' });
    setState('searching');
  } catch (err) {
    statusEl.textContent = 'Could not reach server. Try again.';
    setState('idle');
    showToast('Failed to connect to matchmaking server.', 'danger');
  } finally {
    startBtn.disabled = false;
    voiceOnlyBtn.disabled = false;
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
  // Reset voice-only state
  isVoiceOnly = false;
  localVideo.style.display = 'block';
  camToggleBtn.style.display = '';
  flipCamBtn.style.display = '';
  document.querySelectorAll('.voice-only-overlay').forEach((el) => el.remove());
  // Stop all local media tracks
  if (localStream) {
    localStream.getTracks().forEach((t) => t.stop());
    localStream = null;
    localVideo.srcObject = null;
  }
  setState('idle');
}

function submitReport() {
  const selectedReason = document.querySelector('input[name="reportReason"]:checked')?.value || 'inappropriate';
  log('Reporting stranger with reason:', selectedReason);
  wsSend({ type: 'report', reason: selectedReason });
  reportModal.hidden = true;
  cleanupPeer();
  setState('searching');
  showToast('Stranger reported. Finding a new match…', 'info');
}

function toggleLayout() {
  const isSplit = videoContainer.classList.contains('layout-split');
  if (isSplit) {
    videoContainer.classList.remove('layout-split');
    videoContainer.classList.add('layout-pip');
    showToast('Switched to Picture-in-Picture layout', 'info');
  } else {
    videoContainer.classList.remove('layout-pip');
    videoContainer.classList.add('layout-split');
    showToast('Switched to Side-by-Side Split layout', 'info');
  }
}

function toggleChat() {
  const isHidden = chatDrawer.hidden;
  chatDrawer.hidden = !isHidden;
  if (!chatDrawer.hidden) {
    chatUnreadDot.hidden = true;
    chatInput.focus();
  }
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  } else {
    document.exitFullscreen().catch(() => {});
  }
}

// --- Event Listeners ---------------------------------------------------------
startBtn.addEventListener('click', () => start(false));
voiceOnlyBtn.addEventListener('click', () => start(true));
nextBtn.addEventListener('click', next);
stopBtn.addEventListener('click', stop);

micToggleBtn.addEventListener('click', toggleMicrophone);
camToggleBtn.addEventListener('click', toggleCamera);
mirrorToggleBtn.addEventListener('click', toggleMirror);
flipCamBtn.addEventListener('click', flipCamera);
fullscreenBtn.addEventListener('click', toggleFullscreen);

layoutToggleBtn.addEventListener('click', toggleLayout);
chatToggleBtn.addEventListener('click', toggleChat);
closeChatBtn.addEventListener('click', () => (chatDrawer.hidden = true));
chatForm.addEventListener('submit', sendChatMessage);

// Report Modal
reportBtn.addEventListener('click', () => (reportModal.hidden = false));
closeReportBtn.addEventListener('click', () => (reportModal.hidden = true));
cancelReportBtn.addEventListener('click', () => (reportModal.hidden = true));
confirmReportBtn.addEventListener('click', submitReport);

// Shortcuts Modal
shortcutsBtn.addEventListener('click', () => (shortcutsModal.hidden = false));
closeShortcutsBtn.addEventListener('click', () => (shortcutsModal.hidden = true));
gotItShortcutsBtn.addEventListener('click', () => (shortcutsModal.hidden = true));

// Keyboard Shortcuts
window.addEventListener('keydown', (e) => {
  // Ignore if user is currently typing in input field or text area
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

  if (e.code === 'Space') {
    e.preventDefault();
    if (state === 'searching' || state === 'connecting' || state === 'connected') {
      next();
    } else if (state === 'idle') {
      start();
    }
  } else if (e.code === 'Escape') {
    if (!reportModal.hidden) {
      reportModal.hidden = true;
    } else if (!shortcutsModal.hidden) {
      shortcutsModal.hidden = true;
    } else if (state !== 'idle') {
      stop();
    }
  } else if (e.key === 'm' || e.key === 'M') {
    toggleMicrophone();
  } else if (e.key === 'v' || e.key === 'V') {
    toggleCamera();
  } else if (e.key === 'c' || e.key === 'C') {
    toggleChat();
  } else if (e.key === 'f' || e.key === 'F') {
    flipCamera();
  }
});

// --- 18+ Age Gate ------------------------------------------------------------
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
  getAudioContext();
  showToast('Welcome to VibeMatch! Click Start Video to begin.', 'success');
});

leaveBtn.addEventListener('click', () => {
  window.location.href = 'https://www.google.com';
});

// --- Initialize App ----------------------------------------------------------
initGate();
setState('idle');
log('VibeMatch Production Light UI initialized successfully.');
