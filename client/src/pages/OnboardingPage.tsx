import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/ui/Toast';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { InterestDropdown } from '../components/ui/InterestDropdown';
import { LANGUAGES, type OnboardingStep } from '../types';

const STEPS: OnboardingStep[] = ['profile', 'age', 'interests', 'guidelines'];

export default function OnboardingPage() {
  const { user, updateProfile } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [stepIdx, setStepIdx] = useState(0);
  const [loading, setLoading] = useState(false);

  // Form state
  const [displayName, setDisplayName] = useState('');
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [language, setLanguage] = useState('en');
  const [guidelinesAccepted, setGuidelinesAccepted] = useState(false);

  const step = STEPS[stepIdx];
  const isLast = stepIdx === STEPS.length - 1;

  const canProceed = () => {
    switch (step) {
      case 'profile': return displayName.trim().length >= 2;
      case 'age': return ageConfirmed;
      case 'interests': return true;
      case 'guidelines': return guidelinesAccepted;
    }
  };

  const handleNext = async () => {
    if (!canProceed()) return;

    if (isLast) {
      setLoading(true);
      const { error } = await updateProfile({
        display_name: displayName.trim() || 'Anonymous',
        is_guest: user?.is_anonymous ?? false,
        age_confirmed: true,
        guidelines_accepted: true,
        onboarding_complete: true,
        language,
        interests: selectedInterests,
      });
      setLoading(false);
      if (error) {
        toast(error, 'error');
      } else {
        toast('Setup complete. Welcome to VibeMatch.', 'success');
        navigate('/');
      }
    } else {
      setStepIdx((i) => i + 1);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center px-4 pt-8 pb-24 textured-bg relative overflow-y-auto">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[700px] h-[400px] rounded-full bg-emerald-500/10 blur-[120px]" />
      </div>

      <div className="relative w-full max-w-lg animate-fade-in z-10">
        {/* Progress Bars */}
        <div className="flex items-center gap-2 mb-4 px-1">
          {STEPS.map((_, i) => (
            <div
              key={i}
              className={`flex-1 h-1.5 rounded-full transition-all duration-300 ${
                i <= stepIdx ? 'bg-emerald-600 shadow-sm shadow-emerald-600/30' : 'bg-slate-200'
              }`}
            />
          ))}
        </div>

        <div className="glass-card rounded-2xl p-5 sm:p-7 shadow-xl">
          {/* Step: Profile */}
          {step === 'profile' && (
            <div className="animate-fade-in-up space-y-6">
              <div>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Display Name</h2>
                <p className="text-slate-500 mt-1 text-sm font-medium">
                  Choose your public nickname for matchmaking.
                </p>
              </div>
              <Input
                label="Display Name"
                placeholder="e.g. Alex"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={30}
                autoFocus
                hint="2 to 30 characters. You can update this anytime."
              />
            </div>
          )}

          {/* Step: Age Confirmation */}
          {step === 'age' && (
            <div className="animate-fade-in-up space-y-6">
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold mb-3 shadow-sm">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                  Mandatory Verification
                </div>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Age Verification</h2>
                <p className="text-slate-500 mt-1 text-sm font-medium">
                  VibeMatch is strictly an 18+ communication network.
                </p>
              </div>
              <label className="flex items-start gap-3.5 p-4 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer hover:border-emerald-500/50 transition-colors">
                <input
                  type="checkbox"
                  checked={ageConfirmed}
                  onChange={(e) => setAgeConfirmed(e.target.checked)}
                  className="mt-0.5 w-5 h-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 accent-emerald-600 cursor-pointer"
                />
                <div>
                  <span className="text-sm font-bold text-slate-900">
                    I certify that I am 18 years of age or older
                  </span>
                  <p className="text-xs text-slate-500 mt-1 font-medium">
                    By proceeding, you confirm compliance with our age requirements and platform terms.
                  </p>
                </div>
              </label>
            </div>
          )}

          {/* Step: Interests */}
          {step === 'interests' && (
            <div className="animate-fade-in-up space-y-6">
              <div>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Topics & Language</h2>
                <p className="text-slate-500 mt-1 text-sm font-medium">
                  Customize your matchmaking preferences.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide">Preferred Language</label>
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
                selectedInterests={selectedInterests}
                onChange={setSelectedInterests}
                label="Topics & Hobbies"
                placeholder="Click down arrow to select interests (optional)..."
                helperText="We'll connect you with peers who share overlapping topics."
              />
            </div>
          )}

          {/* Step: Community Guidelines */}
          {step === 'guidelines' && (
            <div className="animate-fade-in-up space-y-5">
              <div>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Community Standards</h2>
                <p className="text-slate-500 mt-1 text-sm font-medium">
                  Review and acknowledge our platform rules.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 max-h-56 overflow-y-auto text-xs text-slate-700 space-y-3">
                <div className="flex items-start gap-2.5">
                  <span className="text-emerald-600 mt-0.5 shrink-0">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
                  </span>
                  <p><strong className="text-slate-900">Mutual Respect:</strong> Maintain professional, courteous interaction. Zero tolerance for harassment or hate speech.</p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="text-emerald-600 mt-0.5 shrink-0">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
                  </span>
                  <p><strong className="text-slate-900">Explicit Content Prohibition:</strong> Sexual, graphic, or inappropriate material will result in immediate suspension.</p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="text-emerald-600 mt-0.5 shrink-0">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
                  </span>
                  <p><strong className="text-slate-900">Privacy Protection:</strong> Never share sensitive personal or financial credentials.</p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="text-amber-600 mt-0.5 shrink-0">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>
                  </span>
                  <p><strong className="text-slate-900">Moderation Enforcement:</strong> Violations can be reported directly from the chat interface for review.</p>
                </div>
              </div>

              <label className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer hover:border-emerald-500/50 transition-colors">
                <input
                  type="checkbox"
                  checked={guidelinesAccepted}
                  onChange={(e) => setGuidelinesAccepted(e.target.checked)}
                  className="mt-0.5 w-5 h-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 accent-emerald-600 cursor-pointer"
                />
                <span className="text-xs sm:text-sm font-bold text-slate-900">
                  I agree to adhere to the community standards and safety protocols
                </span>
              </label>
            </div>
          )}

          {/* Navigation */}
          <div className="flex items-center justify-between mt-6 pt-4 border-t border-slate-200">
            <button
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              disabled={stepIdx === 0}
              className="text-xs font-bold text-slate-500 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed transition-colors flex items-center gap-1 cursor-pointer"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
              Back
            </button>

            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400 font-semibold">
                Step {stepIdx + 1} of {STEPS.length}
              </span>
              <Button
                onClick={handleNext}
                disabled={!canProceed()}
                loading={loading}
                size="md"
              >
                {isLast ? 'Complete Setup' : 'Continue'}
                {!isLast && (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
