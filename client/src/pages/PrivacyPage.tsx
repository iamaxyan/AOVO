import { Link } from 'react-router-dom';

export default function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-surface-950">
      <div className="max-w-2xl mx-auto p-4 sm:p-8 animate-fade-in">
        <Link to="/" className="inline-flex items-center gap-1 text-sm text-brand-400 hover:text-brand-300 mb-6">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
          Back
        </Link>
        <h1 className="text-3xl font-extrabold text-white mb-6">Privacy Policy</h1>
        <div className="prose prose-invert prose-sm max-w-none text-surface-300 space-y-4">
          <p><strong className="text-white">Last Updated:</strong> September 2026</p>
          <h2 className="text-lg font-bold text-white mt-6">1. Information We Collect</h2>
          <p><strong className="text-white">Account data:</strong> Email address (if not a guest), display name, language preference, and selected interests.</p>
          <p><strong className="text-white">Usage data:</strong> Session timestamps, report submissions, and block actions.</p>
          <p><strong className="text-white">We do NOT collect:</strong> Video or audio content (all media is peer-to-peer), text chat messages (DataChannel is peer-to-peer), IP addresses of chat partners, real names or government IDs.</p>
          <h2 className="text-lg font-bold text-white mt-6">2. How We Use Your Information</h2>
          <p>To authenticate your session, match you with other users based on preferences, process reports and enforce community guidelines, and improve the service.</p>
          <h2 className="text-lg font-bold text-white mt-6">3. Data Storage</h2>
          <p>Profile data and reports are stored in Supabase (PostgreSQL) with row-level security. Data is encrypted in transit and at rest.</p>
          <h2 className="text-lg font-bold text-white mt-6">4. Data Sharing</h2>
          <p>We do not sell, rent, or share your personal information with third parties. We may disclose information if required by law or to protect safety.</p>
          <h2 className="text-lg font-bold text-white mt-6">5. Your Rights</h2>
          <p>You can view, update, or delete your profile at any time from the Settings page. Deleting your account removes all associated data permanently.</p>
          <h2 className="text-lg font-bold text-white mt-6">6. WebRTC Privacy Note</h2>
          <p>WebRTC peer-to-peer connections may expose your IP address to your chat partner. This is inherent to the technology and cannot be prevented without routing media through a relay server (TURN). We provide TURN servers to improve connectivity, which may partially mask your direct IP.</p>
          <h2 className="text-lg font-bold text-white mt-6">7. Cookies</h2>
          <p>We use Supabase session tokens stored in localStorage for authentication. We do not use tracking cookies or third-party analytics.</p>
          <h2 className="text-lg font-bold text-white mt-6">8. Contact</h2>
          <p>For privacy-related inquiries, please reach out through our community channels.</p>
        </div>
      </div>
    </div>
  );
}
