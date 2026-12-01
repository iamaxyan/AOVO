import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../components/ui/Toast';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';

type AuthView = 'login' | 'signup' | 'reset';

export default function AuthPage() {
  const [view, setView] = useState<AuthView>('login');
  const { signIn, signUp, signInWithGoogle, signInAsGuest, resetPassword } = useAuth();
  const { isBW, toggleBW } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!email.trim()) errs.email = 'Email address is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = 'Enter a valid email address';

    if (view !== 'reset') {
      if (!password) errs.password = 'Password is required';
      else if (password.length < 6) errs.password = 'Password must be at least 6 characters';
    }

    if (view === 'signup') {
      if (password !== confirmPassword) errs.confirmPassword = 'Passwords do not match';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);

    try {
      if (view === 'login') {
        const { error } = await signIn(email, password);
        if (error) { toast(error, 'error'); }
        else { navigate('/'); }
      } else if (view === 'signup') {
        const { error } = await signUp(email, password);
        if (error) { toast(error, 'error'); }
        else {
          toast('Account created. Check your inbox for confirmation.', 'success');
          setView('login');
        }
      } else if (view === 'reset') {
        const { error } = await resetPassword(email);
        if (error) { toast(error, 'error'); }
        else {
          toast('Password reset instructions sent to your email.', 'success');
          setView('login');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setLoading(true);
    const { error } = await signInWithGoogle();
    if (error) { toast(error, 'error'); setLoading(false); }
  };

  const handleGuest = async () => {
    setLoading(true);
    const { error } = await signInAsGuest();
    if (error) { toast(error, 'error'); setLoading(false); }
    else { navigate('/onboarding'); }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center px-4 py-4 textured-bg relative overflow-y-auto">
      {/* Black & White Mode Toggle */}
      <button
        type="button"
        onClick={toggleBW}
        className={`fixed top-4 right-4 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
          isBW
            ? 'bw-toggle-active border'
            : 'glass-pill text-slate-700 hover:border-emerald-600'
        }`}
        title="Toggle Black & White Mode"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor" stroke="none" />
        </svg>
        {isBW ? 'B&W' : 'Color'}
      </button>

      {/* Precision ambient background glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[700px] h-[450px] rounded-full bg-emerald-500/10 blur-[120px]" />
      </div>

      <div className="relative w-full max-w-[420px] animate-fade-in z-10 -translate-y-1">
        {/* Brand Header */}
        <div className="text-center mb-5">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-emerald-600 shadow-lg shadow-emerald-600/25 mb-2.5 border border-emerald-500/30">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
              <rect x="2" y="6" width="14" height="12" rx="3" />
            </svg>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">VibeMatch</h1>
          <p className="text-slate-500 mt-1 text-xs sm:text-sm font-medium">1-on-1 random video, voice, and text connections</p>
        </div>

        {/* Auth Card */}
        <div className="glass-card rounded-2xl p-5 sm:p-6 shadow-xl">
          {/* Tab Switcher */}
          {view !== 'reset' && (
            <div className="flex bg-slate-100 rounded-xl p-1 mb-4 border border-slate-200">
              <button
                onClick={() => { setView('login'); setErrors({}); }}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all duration-150 cursor-pointer ${
                  view === 'login'
                    ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Sign In
              </button>
              <button
                onClick={() => { setView('signup'); setErrors({}); }}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all duration-150 cursor-pointer ${
                  view === 'signup'
                    ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Sign Up
              </button>
            </div>
          )}

          {view === 'reset' && (
            <div className="mb-5">
              <button
                onClick={() => { setView('login'); setErrors({}); }}
                className="text-xs text-emerald-700 hover:text-emerald-800 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                Return to sign in
              </button>
              <h2 className="text-lg font-bold text-slate-900 mt-3">Reset Password</h2>
              <p className="text-xs text-slate-500 mt-1 font-medium">Enter your registered email to receive recovery instructions.</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            <Input
              label="Email Address"
              type="email"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
              autoComplete="email"
              autoFocus
            />

            {view !== 'reset' && (
              <Input
                label="Password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={errors.password}
                autoComplete={view === 'signup' ? 'new-password' : 'current-password'}
              />
            )}

            {view === 'signup' && (
              <Input
                label="Confirm Password"
                type="password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={errors.confirmPassword}
                autoComplete="new-password"
              />
            )}

            {view === 'login' && (
              <div className="text-right">
                <button
                  type="button"
                  onClick={() => { setView('reset'); setErrors({}); }}
                  className="text-xs text-emerald-700 hover:text-emerald-800 font-bold transition-colors cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
            )}

            <Button type="submit" fullWidth loading={loading} size="lg" className="shadow-md shadow-emerald-600/25 font-bold">
              {view === 'login' ? 'Sign In' : view === 'signup' ? 'Create Account' : 'Send Instructions'}
            </Button>
          </form>

          {view !== 'reset' && (
            <>
              {/* Divider */}
              <div className="flex items-center gap-3 my-4">
                <div className="flex-1 h-px bg-slate-200" />
                <span className="text-[11px] text-slate-400 font-bold tracking-wider uppercase">or</span>
                <div className="flex-1 h-px bg-slate-200" />
              </div>

              {/* Google */}
              <Button
                variant="outline"
                fullWidth
                onClick={handleGoogle}
                loading={loading}
                className="mb-2.5"
              >
                <svg width="16" height="16" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Continue with Google
              </Button>

              {/* Guest Entry */}
              <Button variant="ghost" fullWidth onClick={handleGuest} loading={loading}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="7" r="4"/><path d="M6 21v-2a4 4 0 014-4h4a4 4 0 014 4v2"/>
                </svg>
                Continue as Guest
              </Button>
              <p className="text-[11px] text-slate-500 text-center mt-2.5 font-medium">
                Guest sessions are temporary and can be upgraded at any time.
              </p>
            </>
          )}
        </div>

        {/* Footer links */}
        <div className="flex items-center justify-center gap-4 mt-4 text-xs text-slate-500 font-semibold">
          <a href="/terms" className="hover:text-slate-900 transition-colors">Terms</a>
          <span>·</span>
          <a href="/privacy" className="hover:text-slate-900 transition-colors">Privacy</a>
          <span>·</span>
          <a href="/safety" className="hover:text-slate-900 transition-colors">Safety Protocol</a>
        </div>
      </div>
    </div>
  );
}
