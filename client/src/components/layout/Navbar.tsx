import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';

export function Navbar() {
  const { profile, isVerified, signOut } = useAuth();
  const { isBW, toggleBW } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const isActive = (path: string) => location.pathname === path;

  const handleSettingsToggle = () => {
    if (isActive('/settings')) {
      if (window.history.length > 1) navigate(-1);
      else navigate('/');
    } else {
      navigate('/settings');
    }
  };

  return (
    <header className="h-14 min-h-14 flex items-center justify-between px-4 sm:px-6 bg-[#060709]/80 backdrop-blur-xl border-b border-surface-800/60 z-20 sticky top-0">
      <div className="flex items-center gap-4">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-brand-600 to-brand-500 flex items-center justify-center shadow-md shadow-brand-500/20 group-hover:shadow-brand-500/30 transition-shadow">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
              <rect x="2" y="6" width="14" height="12" rx="3" />
            </svg>
          </div>
          <span className="text-base font-bold tracking-tight text-white hidden sm:block">VibeMatch</span>
        </Link>

        {/* Nav Links */}
        <nav className="hidden sm:flex items-center gap-1 ml-4">
          <NavLink to="/" active={isActive('/')}>Match</NavLink>
          <NavLink to="/safety" active={isActive('/safety')}>Safety</NavLink>
        </nav>
      </div>

      <div className="flex items-center gap-2.5">
        {profile && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-surface-300 hidden sm:block">
              {profile.display_name ? profile.display_name.charAt(0).toUpperCase() + profile.display_name.slice(1) : 'Guest'}
            </span>

            {isVerified ? (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25"
                title="Verified Member"
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                Verified
              </span>
            ) : (
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-surface-800 text-surface-400 border border-surface-700/60"
              >
                Guest
              </span>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={toggleBW}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
            isBW
              ? 'bw-toggle-active'
              : 'text-surface-400 hover:text-white hover:bg-surface-800'
          }`}
          aria-label={isBW ? 'Switch to Emerald Mode' : 'Switch to Black & White Mode'}
          title={isBW ? 'Black & White Mode (On)' : 'Black & White Mode (Off)'}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor" stroke="none" />
          </svg>
        </button>

        <button
          type="button"
          onClick={handleSettingsToggle}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
            isActive('/settings')
              ? 'bg-surface-800 text-white'
              : 'text-surface-400 hover:text-white hover:bg-surface-800'
          }`}
          aria-label="Settings"
          title={isActive('/settings') ? 'Close Settings' : 'Settings'}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z"/>
          </svg>
        </button>

        <button
          onClick={() => signOut()}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-surface-400 hover:text-red-400 hover:bg-red-500/10 transition-all"
          aria-label="Sign out"
          title="Sign out"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
          </svg>
        </button>
      </div>
    </header>
  );
}

function NavLink({ to, active, children }: { to: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      to={to}
      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
        active
          ? 'bg-surface-800 text-white'
          : 'text-surface-400 hover:text-surface-200 hover:bg-surface-800/50'
      }`}
    >
      {children}
    </Link>
  );
}
