const socket = io();

const statusEl = document.getElementById("status");
const startBtn = document.getElementById("startBtn");
const skipBtn = document.getElementById("skipBtn");
const micBtn = document.getElementById("micBtn");
const camBtn = document.getElementById("camBtn");
const myVideo = document.getElementById("myVideo");
const partnerVideo = document.getElementById("partnerVideo");
const myPlaceholder = document.getElementById("myPlaceholder");
const partnerPlaceholder = document.getElementById("partnerPlaceholder");

const rtcConfig = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    {
      urls: "turn:openrelay.metered.ca:80",
      username: "openrelayproject",
      credential: "openrelayproject",
    },
    {
      urls: "turn:openrelay.metered.ca:443",
      username: "openrelayproject",
      credential: "openrelayproject",
    },
  ],
};

let pc = null;
let localStream = null;
let myId = null;
let partnerId = null;
let micOn = true;
let camOn = true;
let searching = false;

socket.on("connect", () => {
  myId = socket.id;
});

socket.on("paired", ({ partnerId: pid, initiator }) => {
  partnerId = pid;
  searching = false;
  updateUI();
  if (initiator) createOffer();
});

socket.on("signal", async ({ from, type, payload }) => {
  if (from !== partnerId) return;
  try {
    if (type === "offer") {
      await pc.setRemoteDescription(new RTCSessionDescription(payload));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendSignal("answer", pc.localDescription);
    } else if (type === "answer") {
      await pc.setRemoteDescription(new RTCSessionDescription(payload));
    } else if (type === "ice") {
      await pc.addIceCandidate(new RTCIceCandidate(payload));
    }
  } catch (err) {
    console.error("Signal error:", err);
  }
});

socket.on("stranger-left", () => {
  hangup();
  setStatus("Stranger left");
  partnerPlaceholder.classList.remove("hidden");
  partnerPlaceholder.querySelector("span").textContent = "Stranger left";
  partnerVideo.classList.remove("visible");
  startBtn.disabled = false;
  skipBtn.disabled = true;
});

function sendSignal(type, payload) {
  if (!partnerId) return;
  socket.emit("signal", { to: partnerId, type, payload });
}

async function createOffer() {
  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    sendSignal("offer", pc.localDescription);
  } catch (err) {
    console.error("Offer error:", err);
  }
}

function setupPeer() {
  pc = new RTCPeerConnection(rtcConfig);

  localStream.getTracks().forEach((track) => {
    pc.addTrack(track, localStream);
  });

  pc.onicecandidate = (e) => {
    if (e.candidate) sendSignal("ice", e.candidate.toJSON());
  };

  pc.ontrack = (e) => {
    partnerVideo.srcObject = e.streams[0];
    partnerVideo.classList.add("visible");
    partnerPlaceholder.classList.add("hidden");
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "failed" || pc.connectionState === "closed") {
      setStatus("Connection lost");
    }
  };
}

async function start() {
  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true,
    });
  } catch (err) {
    alert("Could not access camera/microphone: " + err.message);
    return;
  }

  myVideo.srcObject = localStream;
  myVideo.classList.add("visible");
  myPlaceholder.classList.add("hidden");

  setupPeer();
  startBtn.disabled = true;
  skipBtn.disabled = false;
  micBtn.disabled = false;
  camBtn.disabled = false;
  searching = true;
  setStatus("Looking for a stranger…");
  socket.emit("start");
}

function hangup() {
  if (pc) {
    pc.onicecandidate = null;
    pc.ontrack = null;
    pc.close();
    pc = null;
  }
  partnerVideo.srcObject = null;
  partnerVideo.classList.remove("visible");
  partnerId = null;
}

function next() {
  hangup();
  partnerPlaceholder.classList.remove("hidden");
  partnerPlaceholder.querySelector("span").textContent = "Looking for a stranger…";
  searching = true;
  setStatus("Looking for a stranger…");
  socket.emit("next");
}

function updateUI() {
  if (searching) {
    setStatus("Looking for a stranger…");
  } else {
    setStatus("Connected — say hi!");
  }
}

function setStatus(text) {
  statusEl.textContent = text;
}

startBtn.addEventListener("click", start);
skipBtn.addEventListener("click", next);

micBtn.addEventListener("click", () => {
  micOn = !micOn;
  localStream.getAudioTracks().forEach((t) => (t.enabled = micOn));
  micBtn.textContent = micOn ? "Mute" : "Unmute";
});

camBtn.addEventListener("click", () => {
  camOn = !camOn;
  localStream.getVideoTracks().forEach((t) => (t.enabled = camOn));
  camBtn.textContent = camOn ? "Cam off" : "Cam on";
});

window.addEventListener("beforeunload", () => {
  socket.emit("next");
});
