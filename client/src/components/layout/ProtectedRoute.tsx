import { Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import type { ReactNode } from 'react';

interface ProtectedRouteProps {
  children: ReactNode;
  requireOnboarding?: boolean;
  requireVerification?: boolean;
}

export function ProtectedRoute({
  children,
  requireOnboarding = true,
  requireVerification = false,
}: ProtectedRouteProps) {
  const { user, profile, isVerified, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#060709]">
        <div className="flex flex-col items-center gap-4 animate-fade-in">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-600 to-brand-500 flex items-center justify-center animate-pulse">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
              <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
              <rect x="2" y="6" width="14" height="12" rx="3" />
            </svg>
          </div>
          <p className="text-xs text-surface-400 font-medium">Securing session…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (requireOnboarding && !profile?.onboarding_complete) {
    return <Navigate to="/onboarding" replace />;
  }

  if (requireVerification && !isVerified) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
