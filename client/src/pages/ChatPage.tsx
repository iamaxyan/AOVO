import { useEffect, useRef, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useChat } from '../hooks/useChat';
import { useWebRTC } from '../hooks/useWebRTC';
import { useToast } from '../components/ui/Toast';
import { Navbar } from '../components/layout/Navbar';
import { apiUrl } from '../lib/api';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { VibeLoader } from '../components/ui/VibeLoader';
import { REPORT_CATEGORIES, type ReportCategory } from '../types';

interface ChatMessage {
  text: string;
  sender: 'mine' | 'theirs';
  time: string;
}

const QUICK_PROMPTS = [
  'Hey there!',
  'Where are you from?',
  'What are your hobbies?',
  'Recommend a song/movie!',
];

export default function ChatPage() {
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const {
    mode = 'video',
    voiceOnly = false,
    textOnly = mode === 'text',
    language = 'any',
    interests = [],
  } = (location.state || {}) as {
    mode?: 'video' | 'text' | 'voice';
    voiceOnly?: boolean;
    textOnly?: boolean;
    language?: string;
    interests?: string[];
  };

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatEnabled, setChatEnabled] = useState(textOnly);
  const [showChat, setShowChat] = useState(textOnly);
  const [unread, setUnread] = useState(0);
  const [callTime, setCallTime] = useState(0);
  const [showReport, setShowReport] = useState(false);
  const [reportCategory, setReportCategory] = useState<ReportCategory>('harassment');
  const [reportNote, setReportNote] = useState('');
  const [reportLoading, setReportLoading] = useState(false);
  const callTimerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const disconnectTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const appendIncomingMessage = useCallback((text: string) => {
    const now = new Date();
    setMessages((prev) => [
      ...prev,
      {
        text,
        sender: 'theirs',
        time: `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`,
      },
    ]);
    if (!showChat && !textOnly) setUnread((u) => u + 1);
  }, [showChat, textOnly]);

  // WebRTC hook
  const webrtc = useWebRTC({
    onTrack: (stream) => {
      if (remoteVideoRef.current && !textOnly) {
        remoteVideoRef.current.srcObject = stream;
        remoteVideoRef.current.play().catch(() => {});
      }
    },
    onDataChannelOpen: () => setChatEnabled(true),
    onDataChannelClose: () => {
      if (!textOnly) setChatEnabled(false);
    },
    onDataChannelMessage: (raw) => {
      try {
        const data = JSON.parse(raw);
        if (data.text) appendIncomingMessage(data.text);
      } catch { /* ignore */ }
    },
    onConnectionStateChange: (state) => {
      if (state === 'connected') {
        if (disconnectTimerRef.current) {
          clearTimeout(disconnectTimerRef.current);
          disconnectTimerRef.current = undefined;
        }
        chat.setConnectedState();
        startCallTimer();
        toast('Connected with a peer.', 'success');
      } else if (state === 'disconnected') {
        // Mobile networks briefly flicker 'disconnected'; give 4s to recover
        if (!disconnectTimerRef.current) {
          disconnectTimerRef.current = setTimeout(() => {
            disconnectTimerRef.current = undefined;
            webrtc.cleanup();
            chat.next();
            toast('Connection closed. Finding someone new…', 'info');
          }, 4000);
        }
      } else if (state === 'failed') {
        if (disconnectTimerRef.current) {
          clearTimeout(disconnectTimerRef.current);
          disconnectTimerRef.current = undefined;
        }
        webrtc.cleanup();
        chat.next();
        toast('Connection closed. Finding someone new…', 'info');
      }
    },
  });

  // Chat / WebSocket signaling hook
  const chat = useChat({
    userId: user?.id,
    onMatched: (role) => {
      const sendSignal = (data: unknown) => chat.sendSignal(data);
      webrtc.setupPeer(sendSignal);
      if (role === 'initiator') {
        webrtc.createOffer(sendSignal);
      }
      if (textOnly) {
        setChatEnabled(true);
        chat.setConnectedState();
        startCallTimer();
        toast('Connected to a new peer.', 'success');
      }
    },
    onSignal: (data) => {
      const sendSignal = (d: unknown) => chat.sendSignal(d);
      webrtc.handleSignal(data as { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }, sendSignal);
    },
    onChatMessage: (data) => {
      if (data.text) appendIncomingMessage(data.text);
    },
    onPartnerLeft: () => {
      toast('Stranger disconnected.', 'info');
      webrtc.cleanup();
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
      setMessages([]);
      if (!textOnly) setChatEnabled(false);
      stopCallTimer();
      chat.next();
    },
  });

  const startCallTimer = () => {
    stopCallTimer();
    setCallTime(0);
    callTimerRef.current = setInterval(() => setCallTime((t) => t + 1), 1000);
  };

  const stopCallTimer = () => {
    if (callTimerRef.current) clearInterval(callTimerRef.current);
    setCallTime(0);
  };

  const formatTime = (seconds: number) => {
    const m = String(Math.floor(seconds / 60)).padStart(2, '0');
    const s = String(seconds % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  // Initialize media and start matching on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!textOnly) {
          const stream = await webrtc.getMedia(!voiceOnly);
          if (cancelled) return;
          if (localVideoRef.current && !voiceOnly) {
            localVideoRef.current.srcObject = stream;
            localVideoRef.current.play().catch(() => {});
          }
        }
        await webrtc.waitForIceConfig();
        if (cancelled) return;
        await chat.startMatching({ language, interests });
      } catch {
        if (!textOnly) {
          toast('Camera or microphone permission was denied.', 'error');
          navigate('/');
        }
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (disconnectTimerRef.current) clearTimeout(disconnectTimerRef.current);
      stopCallTimer();
    };
  }, []);

  const handleNext = useCallback(() => {
    webrtc.cleanup();
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    setMessages([]);
    if (!textOnly) setChatEnabled(false);
    stopCallTimer();
    chat.next();
  }, [webrtc, chat, textOnly]);

  const handleStop = useCallback(() => {
    webrtc.cleanup();
    webrtc.stopMedia();
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    stopCallTimer();
    chat.stop();
    navigate('/');
  }, [webrtc, chat, navigate]);

  const handleSendMessage = (textToSend?: string) => {
    const text = (textToSend ?? chatInput).trim();
    if (!text) return;

    const sentViaDataChannel = webrtc.sendMessage(text);
    if (!sentViaDataChannel) {
      chat.sendChatMessage(text);
    }

    const now = new Date();
    setMessages((prev) => [
      ...prev,
      {
        text,
        sender: 'mine',
        time: `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`,
      },
    ]);
    if (!textToSend) setChatInput('');
  };

  const handleReport = async () => {
    setReportLoading(true);
    try {
      await fetch(apiUrl('/api/report'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: reportCategory,
          note: reportNote,
          reporter_id: user?.id,
          reported_session_id: chat.partnerSessionId,
        }),
      });
      toast('Report filed. Finding a new partner…', 'info');
    } catch {
      toast('Report submission error.', 'error');
    }
    setReportLoading(false);
    setShowReport(false);
    setReportNote('');
    handleNext();
  };

  const handleBlock = async () => {
    try {
      await fetch(apiUrl('/api/block'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          blocker_id: user?.id,
          blocked_session_id: chat.partnerSessionId,
        }),
      });
      toast('Stranger blocked and skipped.', 'info');
    } catch { /* ignore */ }
    handleNext();
  };

  // Auto-scroll chat on new messages
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space' && chat.state !== 'idle') {
        e.preventDefault();
        handleNext();
      } else if (e.code === 'Escape') {
        if (showReport) setShowReport(false);
        else handleStop();
      } else if (e.key === 'm' || e.key === 'M') {
        if (!textOnly) {
          const muted = webrtc.toggleMic();
          toast(muted ? 'Microphone muted' : 'Microphone unmuted', 'info');
        }
      } else if (e.key === 'v' || e.key === 'V') {
        if (!voiceOnly && !textOnly) {
          const off = webrtc.toggleCam();
          toast(off ? 'Camera disabled' : 'Camera enabled', 'info');
        }
      } else if (e.key === 'c' || e.key === 'C') {
        if (!textOnly) {
          setShowChat((s) => !s);
          setUnread(0);
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [chat.state, showReport, voiceOnly, textOnly, webrtc, handleNext, handleStop, toast]);

  const isLive = chat.state === 'connected';
  const isSearching = chat.state === 'searching' || chat.state === 'connecting';

  return (
    <div className="h-dvh flex flex-col textured-bg overflow-hidden select-none">
      <Navbar />

      <div className="flex-1 flex overflow-hidden relative">
        {/* ================= PURE TEXT CHAT MODE ================= */}
        {textOnly ? (
          <main className="flex-1 flex flex-col max-w-4xl mx-auto w-full p-3 sm:p-5 h-full">
            <div className="flex-1 glass-card rounded-2xl flex flex-col overflow-hidden relative shadow-lg">
              {/* Header Status Bar */}
              <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        isLive ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500 animate-ping'
                      }`}
                    />
                    <span className="text-sm font-bold text-slate-900">
                      {isLive ? 'Connected with Stranger' : isSearching ? 'Looking for match…' : 'Disconnected'}
                    </span>
                  </div>
                  {interests.length > 0 && (
                    <div className="hidden sm:flex gap-1">
                      {interests.map((t) => (
                        <span key={t} className="text-[11px] px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  {isLive && (
                    <span className="text-xs font-mono text-slate-600 bg-white border border-slate-200 px-2.5 py-1 rounded-lg shadow-sm">
                      {formatTime(callTime)}
                    </span>
                  )}
                  {isLive && (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setShowReport(true)}
                        className="text-xs text-amber-700 hover:text-amber-800 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 font-semibold transition-colors cursor-pointer"
                      >
                        Report
                      </button>
                      <button
                        onClick={handleBlock}
                        className="text-xs text-red-700 hover:text-red-800 px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 font-semibold transition-colors cursor-pointer"
                      >
                        Block
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Message Feed */}
              <div
                ref={chatContainerRef}
                className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3.5 bg-white"
              >
                {!isLive && isSearching && (
                  <div className="h-full flex flex-col items-center justify-center text-center p-8">
                    <VibeLoader className="text-emerald-600" />
                    <p className="text-slate-900 font-bold text-base">Matching you with someone…</p>
                    <p className="text-slate-500 text-xs mt-1">Filtering by your language & interests</p>
                  </div>
                )}

                {isLive && messages.length === 0 && (
                  <div className="text-center py-8 space-y-4">
                    <p className="text-xs text-slate-500 font-medium">
                      You are now chatting with a stranger. Say hi and be respectful!
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {QUICK_PROMPTS.map((prompt) => (
                        <button
                          key={prompt}
                          onClick={() => handleSendMessage(prompt)}
                          className="px-3.5 py-1.5 rounded-xl text-xs bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 font-semibold transition-all cursor-pointer shadow-sm"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col ${m.sender === 'mine' ? 'items-end' : 'items-start'} animate-scale-in`}
                  >
                    <div className="text-[10px] text-slate-400 px-1 mb-0.5 font-medium">
                      {m.sender === 'mine' ? 'You' : 'Stranger'} · {m.time}
                    </div>
                    <div
                      className={`max-w-[80%] sm:max-w-[70%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                        m.sender === 'mine'
                          ? 'bg-emerald-600 text-white rounded-br-sm shadow-md shadow-emerald-600/15 font-medium'
                          : 'bg-slate-100 text-slate-900 rounded-bl-sm border border-slate-200 font-medium'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                ))}
              </div>

              {/* Input & Action Bar */}
              <div className="p-3 sm:p-4 border-t border-slate-200 bg-slate-50/90">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendMessage();
                  }}
                  className="flex items-center gap-2"
                >
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={handleNext}
                    className="shrink-0 text-xs px-3.5"
                    title="Skip to next stranger (Space)"
                  >
                    Next
                  </Button>

                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={isLive ? 'Type a message and press Enter…' : 'Waiting for connection…'}
                    disabled={!isLive}
                    className="flex-1 px-4 py-2.5 rounded-xl text-sm bg-white border border-slate-200 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 shadow-sm transition-all disabled:opacity-50"
                  />

                  <Button
                    type="submit"
                    disabled={!isLive || !chatInput.trim()}
                    size="md"
                    className="shrink-0 shadow-md shadow-emerald-600/20"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="22" y1="2" x2="11" y2="13" />
                      <polygon points="22 2 15 22 11 13 2 9 22 2" />
                    </svg>
                  </Button>

                  <Button
                    type="button"
                    variant="danger"
                    size="md"
                    onClick={handleStop}
                    className="shrink-0 text-xs px-3.5"
                    title="Stop chat (Esc)"
                  >
                    Leave
                  </Button>
                </form>
              </div>
            </div>
          </main>
        ) : (
          /* ================= EQUAL 50/50 SIDE-BY-SIDE VIDEO STAGE ================= */
          <>
            <main className="flex-1 relative p-3 sm:p-4 flex flex-col overflow-hidden">
              {/* Equal 50/50 Video Grid */}
              <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 overflow-hidden min-h-0">
                
                {/* 1. Stranger Video Container (Left 50%) */}
                <div className="h-full rounded-2xl overflow-hidden bg-slate-900 border border-slate-200/80 relative shadow-md flex items-center justify-center">
                  <video
                    ref={remoteVideoRef}
                    autoPlay
                    playsInline
                    className="w-full h-full object-cover"
                  />

                  {/* Searching & Inactive State Overlay */}
                  {!isLive && (
                    <div className="absolute inset-0 bg-slate-900 flex flex-col items-center justify-center text-center p-6">
                      {isSearching ? (
                        <>
                          <VibeLoader className="text-emerald-600" />
                          <h3 className="text-lg font-bold text-white tracking-tight">Looking for Stranger…</h3>
                          <p className="text-slate-400 text-xs mt-1 max-w-xs">
                            Matching with someone who shares your vibe
                          </p>
                        </>
                      ) : (
                        <>
                          <div className="w-12 h-12 rounded-2xl bg-slate-800 flex items-center justify-center mb-3">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-slate-400">
                              <circle cx="12" cy="7" r="4" />
                              <path d="M6 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2" />
                            </svg>
                          </div>
                          <h3 className="text-base font-bold text-white">Call Disconnected</h3>
                          <p className="text-slate-400 text-xs mt-1">Press Next to meet someone new</p>
                        </>
                      )}
                    </div>
                  )}

                  {/* Voice-only overlay for Stranger */}
                  {voiceOnly && isLive && (
                    <div className="absolute inset-0 bg-slate-900 flex flex-col items-center justify-center">
                      <div className="w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shadow-xl animate-pulse">
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="2"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" y1="19" x2="12" y2="22" /></svg>
                      </div>
                      <p className="text-white font-bold mt-3 text-sm">Stranger (Voice)</p>
                      <p className="text-slate-400 text-xs">{formatTime(callTime)}</p>
                    </div>
                  )}

                  {/* Stranger Tag */}
                  <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-white text-xs font-semibold flex items-center gap-2 z-10">
                    <span className={`w-2 h-2 rounded-full ${isLive ? 'bg-emerald-400 animate-pulse' : 'bg-slate-400'}`} />
                    Stranger {isLive && `· ${formatTime(callTime)}`}
                  </div>
                </div>

                {/* 2. Your Video Container (Right 50% - Equal Size) */}
                <div className="h-full rounded-2xl overflow-hidden bg-slate-900 border border-slate-200/80 relative shadow-md flex items-center justify-center">
                  {!voiceOnly ? (
                    <video
                      ref={localVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover video-mirrored"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-slate-900 flex flex-col items-center justify-center">
                      <div className="w-16 h-16 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center shadow-xl">
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" y1="19" x2="12" y2="22" /></svg>
                      </div>
                      <p className="text-white font-bold mt-3 text-sm">Your Microphone</p>
                      <p className="text-slate-400 text-xs">Audio Active</p>
                    </div>
                  )}

                  {/* You Tag */}
                  <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-white text-xs font-semibold flex items-center gap-2 z-10">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    You ({profile?.display_name || 'Guest'})
                  </div>
                </div>

              </div>

              {/* Bottom Video Controls Bar */}
              <div className="mt-3.5 flex items-center justify-between gap-3 px-1">
                <div className="flex items-center gap-2">
                  <Button
                    variant="primary"
                    size="md"
                    onClick={handleNext}
                    className="shadow-md shadow-emerald-600/20"
                  >
                    Next Stranger
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={handleStop}
                  >
                    Stop
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  {!voiceOnly && (
                    <button
                      onClick={() => webrtc.toggleCam()}
                      className="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-slate-900 shadow-sm transition-colors cursor-pointer"
                      title="Toggle Camera (V)"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" /><rect x="2" y="6" width="14" height="12" rx="3" /></svg>
                    </button>
                  )}
                  <button
                    onClick={() => webrtc.toggleMic()}
                    className={`p-2.5 rounded-xl border shadow-sm transition-colors cursor-pointer ${
                      webrtc.isMicMuted
                        ? 'bg-red-50 border-red-200 text-red-600 hover:bg-red-100'
                        : 'bg-white border-slate-200 text-slate-700 hover:text-slate-900'
                    }`}
                    title={webrtc.isMicMuted ? 'Unmute Microphone (M)' : 'Mute Microphone (M)'}
                    aria-pressed={webrtc.isMicMuted}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                      <line x1="12" y1="19" x2="12" y2="22" />
                      {webrtc.isMicMuted && <line x1="2" y1="2" x2="22" y2="22" />}
                    </svg>
                  </button>

                  <button
                    onClick={() => {
                      setShowChat((s) => !s);
                      setUnread(0);
                    }}
                    className={`p-2.5 rounded-xl border shadow-sm transition-all relative cursor-pointer ${
                      showChat
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-emerald-600/20'
                        : 'bg-white border-slate-200 text-slate-700 hover:text-slate-900'
                    }`}
                    title="Toggle Chat (C)"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
                    {unread > 0 && !showChat && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                        {unread}
                      </span>
                    )}
                  </button>

                  {isLive && (
                    <button
                      onClick={() => setShowReport(true)}
                      className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 hover:bg-amber-100 transition-colors shadow-sm cursor-pointer"
                      title="Report"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><line x1="4" y1="22" x2="4" y2="15" /></svg>
                    </button>
                  )}
                </div>
              </div>
            </main>

            {/* Video Side Chat Drawer */}
            {showChat && (
              <aside className="w-80 bg-white border-l border-slate-200 flex flex-col animate-slide-in-right max-sm:absolute max-sm:inset-y-0 max-sm:right-0 max-sm:z-30 max-sm:w-[min(340px,90vw)] shadow-2xl">
                <div className="p-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
                    Live Chat
                  </h3>
                  <button onClick={() => setShowChat(false)} className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                  </button>
                </div>

                <div
                  ref={chatContainerRef}
                  className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs custom-scrollbar bg-white"
                >
                  {messages.length === 0 && (
                    <div className="text-center py-6 text-slate-400 font-medium">
                      Send a message to start chatting!
                    </div>
                  )}
                  {messages.map((m, idx) => (
                    <div
                      key={idx}
                      className={`flex flex-col ${m.sender === 'mine' ? 'items-end' : 'items-start'}`}
                    >
                      <div className="text-[9px] text-slate-400 px-1 mb-0.5 font-medium">
                        {m.sender === 'mine' ? 'You' : 'Stranger'} · {m.time}
                      </div>
                      <div
                        className={`max-w-[85%] px-3 py-2 rounded-xl leading-relaxed font-medium ${
                          m.sender === 'mine'
                            ? 'bg-emerald-600 text-white rounded-br-none shadow-sm'
                            : 'bg-slate-100 text-slate-900 rounded-bl-none border border-slate-200'
                        }`}
                      >
                        {m.text}
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendMessage();
                  }}
                  className="p-3 border-t border-slate-200 bg-slate-50 flex gap-1.5"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={chatEnabled ? 'Send message…' : 'Connecting chat…'}
                    disabled={!chatEnabled}
                    className="flex-1 px-3 py-2 rounded-xl text-xs bg-white border border-slate-200 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 disabled:opacity-50 shadow-sm"
                  />
                  <Button type="submit" disabled={!chatEnabled || !chatInput.trim()} size="sm">
                    Send
                  </Button>
                </form>
              </aside>
            )}
          </>
        )}
      </div>

      {/* Report Modal */}
      <Modal
        open={showReport}
        onClose={() => setShowReport(false)}
        title="Report Stranger"
        description="Help keep the community safe. Submitted reports are sent for moderation."
        icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><line x1="4" y1="22" x2="4" y2="15" /></svg>}
        iconVariant="warning"
      >
        <div className="space-y-4 mt-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Category</label>
            <select
              value={reportCategory}
              onChange={(e) => setReportCategory(e.target.value as ReportCategory)}
              className="w-full px-3.5 py-2 rounded-xl text-xs bg-white border border-slate-200 text-slate-900 focus:outline-none focus:border-emerald-600 shadow-sm cursor-pointer"
            >
              {REPORT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Additional Details (optional)</label>
            <textarea
              value={reportNote}
              onChange={(e) => setReportNote(e.target.value)}
              placeholder="Provide context regarding this incident…"
              maxLength={500}
              rows={3}
              className="w-full px-3.5 py-2 rounded-xl text-xs bg-white border border-slate-200 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 resize-none shadow-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setShowReport(false)}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" onClick={handleReport} loading={reportLoading}>
              Submit & Skip
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
