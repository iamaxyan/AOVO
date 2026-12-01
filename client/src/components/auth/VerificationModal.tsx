import { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../ui/Toast';

interface VerificationModalProps {
  open: boolean;
  onClose: () => void;
  onVerified?: () => void;
}

export function VerificationModal({ open, onClose, onVerified }: VerificationModalProps) {
  const { upgradeGuestAccount, verifyAccount, signInWithGoogle, isConfigured } = useAuth();
  const { toast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showUpgradeForm, setShowUpgradeForm] = useState(false);

  const handleInstantVerify = async () => {
    setLoading(true);
    try {
      await verifyAccount();
      toast('Account verified successfully! Chat unlocked.', 'success');
      onClose();
      onVerified?.();
    } catch {
      toast('Verification error. Please try again.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleUpgrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast('Please enter a valid email address.', 'error');
      return;
    }
    if (isConfigured && password.length < 6) {
      toast('Password must be at least 6 characters.', 'error');
      return;
    }

    setLoading(true);
    const { error } = await upgradeGuestAccount(email, password || undefined);
    setLoading(false);

    if (error) {
      toast(error, 'error');
    } else {
      toast('Account registered and verified! Chat unlocked.', 'success');
      onClose();
      onVerified?.();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Member Verification Required"
      description="To ensure safety and prevent spam, live 1-on-1 chat is exclusive to verified members."
      icon={
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      }
      iconVariant="primary"
    >
      <div className="space-y-4 mt-4">
        {/* Verification Benefit Badges */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-2.5 rounded-xl bg-surface-950 border border-surface-800 flex items-center gap-2 text-surface-300">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
            Live Video & Text Chat
          </div>
          <div className="p-2.5 rounded-xl bg-surface-950 border border-surface-800 flex items-center gap-2 text-surface-300">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
            Topic Matchmaking
          </div>
        </div>

        {!showUpgradeForm ? (
          <div className="space-y-2.5 pt-1">
            {/* Instant 1-Click Verification */}
            <Button
              variant="primary"
              fullWidth
              size="lg"
              onClick={handleInstantVerify}
              loading={loading}
              className="shadow-lg shadow-brand-600/25 flex items-center justify-center gap-2"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
              Verify My Account Now
            </Button>

            {/* Email upgrade toggle */}
            <Button
              variant="outline"
              fullWidth
              size="md"
              onClick={() => setShowUpgradeForm(true)}
              className="border-surface-700 text-xs"
            >
              Register with Email & Password
            </Button>

            {isConfigured && (
              <Button
                variant="ghost"
                fullWidth
                size="md"
                onClick={() => signInWithGoogle()}
                className="text-xs text-surface-400"
              >
                Verify with Google OAuth
              </Button>
            )}
          </div>
        ) : (
          /* Email & Password Registration Form */
          <form onSubmit={handleUpgrade} className="space-y-3 pt-1">
            <Input
              label="Email Address"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus
            />

            {isConfigured && (
              <Input
                label="Create Password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            )}

            <div className="flex gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                size="md"
                onClick={() => setShowUpgradeForm(false)}
                className="flex-1"
              >
                Back
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={loading}
                className="flex-1"
              >
                Save & Verify
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
