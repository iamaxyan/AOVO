import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/Button';
import { Navbar } from '../components/layout/Navbar';
import { InterestDropdown } from '../components/ui/InterestDropdown';
import { VerificationModal } from '../components/auth/VerificationModal';
import { LANGUAGES } from '../types';

export default function DashboardPage() {
  const { profile, isVerified } = useAuth();
  const navigate = useNavigate();
  const [language, setLanguage] = useState(profile?.language || 'any');
  const [interests, setInterests] = useState<string[]>(profile?.interests || []);
  const [showVerifyModal, setShowVerifyModal] = useState(false);

  const startMode = (mode: 'video' | 'text' | 'voice') => {
    // Only ask verification for pure text chat
    if (mode === 'text' && !isVerified) {
      setShowVerifyModal(true);
      return;
    }

    navigate('/chat', {
      state: {
        mode,
        voiceOnly: mode === 'voice',
        textOnly: mode === 'text',
        language,
        interests,
      },
    });
  };

  const handleVerifiedProceed = () => {
    navigate('/chat', {
      state: {
        mode: 'text',
        voiceOnly: false,
        textOnly: true,
        language,
        interests,
      },
    });
  };

  return (
    <div className="min-h-dvh flex flex-col textured-bg relative overflow-hidden">
      {/* Subtle Ambient Glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[300px] bg-gradient-to-b from-emerald-500/10 to-transparent blur-3xl pointer-events-none" />

      <Navbar />

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 relative z-10">
        <div className="w-full max-w-xl animate-fade-in-up">
          {/* Header */}
          <div className="text-center mb-7">
            <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              Welcome, <span className="gradient-brand">{profile?.display_name || 'Guest'}</span>
            </h1>
            <p className="text-slate-500 mt-1.5 text-sm sm:text-base font-medium">
              Instant 1-on-1 video, audio, and text connections
            </p>
          </div>

          {/* Preferences Card */}
          <div className="glass-card rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide">
                Chat Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl text-sm bg-white border border-slate-200 text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-all shadow-sm cursor-pointer"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </select>
            </div>

            <InterestDropdown
              selectedInterests={interests}
              onChange={setInterests}
              label="Match by Interest"
              placeholder="Click down arrow to select or search topics..."
              helperText="Target conversations with users who share your favorite topics."
            />

            {/* Launch Modes */}
            <div className="space-y-3 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Text Chat Button */}
                <Button
                  size="lg"
                  variant="primary"
                  fullWidth
                  onClick={() => startMode('text')}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/25 flex items-center justify-center gap-2 font-bold"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                  </svg>
                  Start Text Chat
                </Button>

                {/* Video Chat Button */}
                <Button
                  size="lg"
                  variant="secondary"
                  fullWidth
                  onClick={() => startMode('video')}
                  className="border-slate-300 hover:border-emerald-600 hover:text-emerald-700 flex items-center justify-center gap-2 font-bold"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
                    <rect x="2" y="6" width="14" height="12" rx="3" />
                  </svg>
                  Video Chat
                </Button>
              </div>

              {/* Audio Only Option */}
              <Button
                size="md"
                variant="ghost"
                fullWidth
                onClick={() => startMode('voice')}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <line x1="12" y1="19" x2="12" y2="22" />
                </svg>
                Or start in Voice Only mode
              </Button>
            </div>
          </div>

          {/* Safety & Protocol Banner */}
          <div className="mt-6 p-4 rounded-xl glass-pill text-center">
            <div className="flex items-center justify-center gap-2 text-slate-500 text-xs sm:text-sm">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-emerald-600 shrink-0">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              <span>
                Encrypted peer-to-peer connection. Use <strong className="text-slate-800">Report & Block</strong> for instant moderation.
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* Verification Modal for Text Chat */}
      <VerificationModal
        open={showVerifyModal}
        onClose={() => setShowVerifyModal(false)}
        onVerified={handleVerifiedProceed}
      />
    </div>
  );
}
