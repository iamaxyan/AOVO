import { Link } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';

export default function SafetyPage() {
  return (
    <div className="min-h-dvh flex flex-col textured-bg relative overflow-hidden">
      {/* Precision ambient background glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[350px] bg-emerald-500/10 blur-[120px] pointer-events-none" />

      <Navbar />
      <main className="flex-1 overflow-y-auto relative z-10">
        <div className="max-w-2xl mx-auto p-4 sm:p-8 animate-fade-in space-y-8">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full glass-pill text-xs font-semibold text-emerald-800 mb-3 border border-emerald-200">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              Trust & Safety Protocol
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Community & Safety Standards</h1>
            <p className="text-slate-500 mt-1.5 text-sm">
              Architecture and behavioral guidelines engineered to provide a secure communication space.
            </p>
          </div>

          <div className="space-y-5">
            {/* Rules */}
            <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2.5 text-slate-900 font-bold text-base">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                </div>
                Platform Principles
              </div>
              <ul className="space-y-2.5 text-xs sm:text-sm text-slate-600">
                <li className="flex items-start gap-2.5">
                  <span className="text-emerald-600 shrink-0 mt-0.5"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg></span>
                  <span><strong className="text-slate-900">Strict 18+ Access:</strong> Users must be legal adults to participate in matchmaking.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-emerald-600 shrink-0 mt-0.5"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg></span>
                  <span><strong className="text-slate-900">Zero Explicit Content:</strong> Nudity, sexual solicitation, and violence are strictly prohibited.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-emerald-600 shrink-0 mt-0.5"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg></span>
                  <span><strong className="text-slate-900">Zero Harassment:</strong> Bullying, intimidation, or hate speech will trigger immediate permanent blocking.</span>
                </li>
              </ul>
            </div>

            {/* Reporting */}
            <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2.5 text-slate-900 font-bold text-base">
                <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
                </div>
                Enforcement & Moderation
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                During any live session, real-time moderation controls are available directly in your call bar:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs font-semibold text-amber-700 mb-1">Instant Flagging</p>
                  <p className="text-xs text-slate-500">Submits categorized reports directly to our moderation queue for review.</p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs font-semibold text-red-600 mb-1">Session Block</p>
                  <p className="text-xs text-slate-500">Immediately disconnects and blacklists the current peer from your queue.</p>
                </div>
              </div>
            </div>

            {/* Privacy */}
            <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2.5 text-slate-900 font-bold text-base">
                <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                </div>
                Direct Peer Architecture
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                Video and voice frames are transmitted strictly peer-to-peer via WebRTC and are never recorded, decoded, or stored on our servers.
              </p>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-200 flex gap-4 text-xs text-slate-400">
            <Link to="/terms" className="hover:text-slate-600 transition-colors">Terms of Service</Link>
            <span>·</span>
            <Link to="/privacy" className="hover:text-slate-600 transition-colors">Privacy Policy</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
