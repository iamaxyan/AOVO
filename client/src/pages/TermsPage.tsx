import { Link } from 'react-router-dom';

export default function TermsPage() {
  return (
    <div className="min-h-dvh bg-surface-950">
      <div className="max-w-2xl mx-auto p-4 sm:p-8 animate-fade-in">
        <Link to="/" className="inline-flex items-center gap-1 text-sm text-brand-400 hover:text-brand-300 mb-6">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
          Back
        </Link>
        <h1 className="text-3xl font-extrabold text-white mb-6">Terms of Service</h1>
        <div className="prose prose-invert prose-sm max-w-none text-surface-300 space-y-4">
          <p><strong className="text-white">Last Updated:</strong> September 2026</p>
          <p>Welcome to VibeMatch. By using our service, you agree to these terms.</p>
          <h2 className="text-lg font-bold text-white mt-6">1. Eligibility</h2>
          <p>You must be at least 18 years of age to use VibeMatch. By creating an account or using the service as a guest, you confirm that you meet this age requirement.</p>
          <h2 className="text-lg font-bold text-white mt-6">2. User Conduct</h2>
          <p>You agree not to use VibeMatch to: transmit nudity or sexual content; harass, threaten, or bully other users; share hate speech or discriminatory content; engage in spam, scams, or deceptive practices; violate any applicable laws.</p>
          <h2 className="text-lg font-bold text-white mt-6">3. Privacy</h2>
          <p>Video and audio connections are peer-to-peer. VibeMatch does not record, store, or process media streams. Your profile information is stored securely. See our <Link to="/privacy" className="text-brand-400 hover:underline">Privacy Policy</Link> for details.</p>
          <h2 className="text-lg font-bold text-white mt-6">4. Content Moderation</h2>
          <p>VibeMatch does not provide automated content moderation. We rely on user reports, which are reviewed manually. We reserve the right to suspend or terminate accounts that violate our community guidelines.</p>
          <h2 className="text-lg font-bold text-white mt-6">5. Disclaimer of Warranties</h2>
          <p>VibeMatch is provided "as is" without warranties of any kind. We do not guarantee the behavior of other users or the availability of the service.</p>
          <h2 className="text-lg font-bold text-white mt-6">6. Limitation of Liability</h2>
          <p>To the fullest extent permitted by law, VibeMatch shall not be liable for any indirect, incidental, or consequential damages arising from your use of the service.</p>
          <h2 className="text-lg font-bold text-white mt-6">7. Changes</h2>
          <p>We may update these terms from time to time. Continued use of the service constitutes acceptance of the updated terms.</p>
        </div>
      </div>
    </div>
  );
}
