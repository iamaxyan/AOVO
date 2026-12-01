import { useRef, useCallback, useState, useEffect } from 'react';

const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.relay.metered.ca:80' },
];

interface UseWebRTCOptions {
  onTrack?: (stream: MediaStream) => void;
  onDataChannelMessage?: (message: string) => void;
  onDataChannelOpen?: () => void;
  onDataChannelClose?: () => void;
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void;
}

export function useWebRTC(options: UseWebRTCOptions = {}) {
  const pc = useRef<RTCPeerConnection | null>(null);
  const dc = useRef<RTCDataChannel | null>(null);
  const localStream = useRef<MediaStream | null>(null);
  const pendingCandidates = useRef<RTCIceCandidate[]>([]);
  const [iceServers, setIceServers] = useState<RTCIceServer[]>(DEFAULT_ICE_SERVERS);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(false);
  const [hasMedia, setHasMedia] = useState(false);

  // Keep latest callbacks in a ref so hook methods stay stable across renders
  const optionsRef = useRef(options);
  optionsRef.current = options;

  // Fetch TURN config from server
  useEffect(() => {
    fetch('/api/ice-config')
      .then((r) => r.json())
      .then((data) => {
        if (data.iceServers?.length) {
          setIceServers(data.iceServers);
        }
      })
      .catch(() => {
        // TURN config unavailable; fall back to STUN only
      });
  }, []);

  const getMedia = useCallback(async (videoEnabled = true) => {
    if (localStream.current) return localStream.current;
    try {
      const constraints: MediaStreamConstraints = {
        audio: true,
        video: videoEnabled ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } : false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      localStream.current = stream;
      setHasMedia(true);
      return stream;
    } catch (err) {
      console.error('[WebRTC] getUserMedia error:', err);
      throw err;
    }
  }, []);

  const cleanup = useCallback(() => {
    if (dc.current) {
      try { dc.current.close(); } catch { /* ignore */ }
      dc.current = null;
    }
    if (pc.current) {
      pc.current.ontrack = null;
      pc.current.onicecandidate = null;
      pc.current.ondatachannel = null;
      pc.current.onconnectionstatechange = null;
      try { pc.current.close(); } catch { /* ignore */ }
      pc.current = null;
    }
    pendingCandidates.current = [];
  }, []);

  const setupDataChannel = useCallback((channel: RTCDataChannel) => {
    dc.current = channel;
    channel.onopen = () => optionsRef.current.onDataChannelOpen?.();
    channel.onclose = () => optionsRef.current.onDataChannelClose?.();
    channel.onmessage = (e) => optionsRef.current.onDataChannelMessage?.(e.data);
  }, []);

  const setupPeer = useCallback((sendSignal: (data: unknown) => void) => {
    cleanup();
    const peer = new RTCPeerConnection({ iceServers });
    pc.current = peer;
    pendingCandidates.current = [];

    if (localStream.current) {
      localStream.current.getTracks().forEach((track) => peer.addTrack(track, localStream.current!));
    }

    peer.ontrack = (e) => {
      optionsRef.current.onTrack?.(e.streams[0]);
    };

    peer.onicecandidate = (e) => {
      if (e.candidate) {
        sendSignal({ candidate: e.candidate });
      }
    };

    peer.ondatachannel = (e) => {
      setupDataChannel(e.channel);
    };

    peer.onconnectionstatechange = () => {
      if (!pc.current) return;
      optionsRef.current.onConnectionStateChange?.(pc.current.connectionState);
    };

    return peer;
  }, [iceServers, cleanup, setupDataChannel]);

  const createOffer = useCallback(async (sendSignal: (data: unknown) => void) => {
    const peer = pc.current;
    if (!peer) return;

    // Initiator creates data channel
    const channel = peer.createDataChannel('chat');
    setupDataChannel(channel);

    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);
    sendSignal({ sdp: peer.localDescription });
  }, [setupDataChannel]);

  const handleSignal = useCallback(async (data: { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }, sendSignal: (data: unknown) => void) => {
    const peer = pc.current;
    if (!peer) return;

    if (data.sdp) {
      await peer.setRemoteDescription(new RTCSessionDescription(data.sdp));
      // Flush pending candidates
      for (const c of pendingCandidates.current) {
        try { await peer.addIceCandidate(c); } catch { /* ignore */ }
      }
      pendingCandidates.current = [];

      if (data.sdp.type === 'offer') {
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        sendSignal({ sdp: peer.localDescription });
      }
    } else if (data.candidate) {
      if (peer.remoteDescription?.type) {
        await peer.addIceCandidate(data.candidate);
      } else {
        pendingCandidates.current.push(new RTCIceCandidate(data.candidate));
      }
    }
  }, []);

  const sendMessage = useCallback((text: string) => {
    if (dc.current?.readyState === 'open') {
      dc.current.send(JSON.stringify({ text }));
      return true;
    }
    return false;
  }, []);

  const toggleMic = useCallback(() => {
    if (!localStream.current) return;
    const next = !isMicMuted;
    localStream.current.getAudioTracks().forEach((t) => { t.enabled = !next; });
    setIsMicMuted(next);
    return next;
  }, [isMicMuted]);

  const toggleCam = useCallback(() => {
    if (!localStream.current) return;
    const next = !isCamOff;
    localStream.current.getVideoTracks().forEach((t) => { t.enabled = !next; });
    setIsCamOff(next);
    return next;
  }, [isCamOff]);

  const stopMedia = useCallback(() => {
    if (localStream.current) {
      localStream.current.getTracks().forEach((t) => t.stop());
      localStream.current = null;
      setHasMedia(false);
    }
    setIsMicMuted(false);
    setIsCamOff(false);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanup();
      stopMedia();
    };
  }, [cleanup, stopMedia]);

  return {
    getMedia,
    setupPeer,
    createOffer,
    handleSignal,
    sendMessage,
    toggleMic,
    toggleCam,
    cleanup,
    stopMedia,
    localStream,
    isMicMuted,
    isCamOff,
    hasMedia,
  };
}
