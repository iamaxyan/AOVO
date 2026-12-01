import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../components/ui/Toast';
import { Navbar } from '../components/layout/Navbar';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { InterestDropdown } from '../components/ui/InterestDropdown';
import { LANGUAGES } from '../types';

export default function SettingsPage() {
  const { profile, updateProfile, signOut, deleteAccount, user } = useAuth();
  const { isBW, toggleBW } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [language, setLanguage] = useState(profile?.language || 'en');
  const [interests, setInterests] = useState<string[]>(profile?.interests || []);
  const [saving, setSaving] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleSave = async () => {
    if (displayName.trim().length < 2) {
      toast('Display name must be at least 2 characters.', 'error');
      return;
    }
    setSaving(true);
    const { error } = await updateProfile({
      display_name: displayName.trim(),
      language,
      interests,
    });
    setSaving(false);
    if (error) toast(error, 'error');
    else toast('Preferences updated successfully.', 'success');
  };

  const handleDelete = async () => {
    setDeleting(true);
    const { error } = await deleteAccount();
    setDeleting(false);
    if (error) { toast(error, 'error'); return; }
    toast('Account deleted.', 'info');
    navigate('/auth');
  };

  return (
    <div className="min-h-dvh flex flex-col textured-bg relative overflow-hidden">
      {/* Precision ambient background glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[300px] bg-emerald-500/10 blur-[120px] pointer-events-none" />

      <Navbar />
      <main className="flex-1 overflow-y-auto relative z-10">
        <div className="max-w-lg mx-auto p-4 sm:p-6 space-y-6 animate-fade-in">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Account Settings</h1>
            <p className="text-xs text-slate-500 mt-1">Manage your identity, matchmaking criteria, and credentials.</p>
          </div>

          {/* Profile Section */}
          <section className="glass-card rounded-2xl p-5 sm:p-6 space-y-5">
            <h2 className="text-xs font-bold text-slate-700 tracking-wider uppercase">Profile Preferences</h2>
            <Input
              label="Display Name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={30}
            />
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide">Preferred Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl text-sm bg-white border border-slate-200 text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 transition-all shadow-sm cursor-pointer"
              >
                {LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
            </div>
            <InterestDropdown
              selectedInterests={interests}
              onChange={setInterests}
              label="Interests & Tags"
              placeholder="Click down arrow to select or add interests..."
              helperText="Target peers who match your curated topics."
            />
            <Button onClick={handleSave} loading={saving} fullWidth className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20 font-bold">
              Save Changes
            </Button>
          </section>

          {/* Appearance Section */}
          <section className="glass-card rounded-2xl p-5 sm:p-6 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xs font-bold text-slate-700 tracking-wider uppercase">Black &amp; White Mode</h2>
              <p className="text-xs text-slate-500 mt-1">
                High-contrast monochrome theme (white → black, green → white).
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isBW}
              onClick={toggleBW}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                isBW ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full shadow transition duration-200 ${
                  isBW ? 'translate-x-5 bg-black' : 'translate-x-0 bg-white'
                }`}
              />
            </button>
          </section>

          {/* Account Section */}
          <section className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="text-xs font-bold text-slate-700 tracking-wider uppercase">Account Overview</h2>
            <div className="text-xs text-slate-600 space-y-1">
              <p>Registered Identity: <span className="text-slate-900 font-semibold">{user?.email || 'Anonymous Guest'}</span></p>
              {profile?.is_guest && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs mt-2">
                  You are currently using a temporary guest session. Sign up for a full account anytime to retain preferences across devices.
                </div>
              )}
            </div>
            <Button variant="secondary" onClick={() => signOut()} fullWidth>
              Sign Out
            </Button>
          </section>

          {/* Danger Zone */}
          <section className="rounded-2xl p-5 sm:p-6 space-y-3 bg-red-50/80 border border-red-200">
            <h2 className="text-xs font-bold text-red-600 tracking-wider uppercase">Data Removal</h2>
            <p className="text-xs text-red-700/80">
              Permanently delete your profile and active block registry. This action cannot be reversed.
            </p>
            <Button variant="danger" onClick={() => setShowDelete(true)} fullWidth>
              Delete Account
            </Button>
          </section>
        </div>
      </main>

      {/* Delete Confirmation Modal */}
      <Modal
        open={showDelete}
        onClose={() => setShowDelete(false)}
        title="Confirm Account Deletion"
        description="This will permanently purge your profile, logs, and connection preferences."
        icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>}
        iconVariant="danger"
      >
        <div className="flex justify-end gap-2 mt-4">
          <Button variant="ghost" onClick={() => setShowDelete(false)}>Cancel</Button>
          <Button variant="danger" onClick={handleDelete} loading={deleting}>
            Confirm Deletion
          </Button>
        </div>
      </Modal>
    </div>
  );
}
