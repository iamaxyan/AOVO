// ---- Auth & User Types ----
export interface UserProfile {
  id: string;
  display_name: string;
  is_guest: boolean;
  is_verified?: boolean;
  age_confirmed: boolean;
  guidelines_accepted: boolean;
  onboarding_complete: boolean;
  language: string;
  interests: string[];
  created_at: string;
  updated_at: string;
}

// ---- Chat / Matching Types ----
export type ChatState = 'idle' | 'searching' | 'connecting' | 'connected' | 'ended';

export interface MatchPreferences {
  language: string;
  interests: string[];
}

// ---- Report & Block Types ----
export type ReportCategory =
  | 'nudity_sexual'
  | 'harassment'
  | 'hate_speech'
  | 'scam_spam'
  | 'underage'
  | 'other';

export interface Report {
  id?: string;
  reporter_id?: string;
  reporter_session_id?: string;
  reported_session_id: string;
  reported_user_id?: string;
  category: ReportCategory;
  note?: string;
  moderation_status?: string;
  created_at?: string;
}

export interface Block {
  id?: string;
  blocker_id: string;
  blocked_session_id: string;
  blocked_user_id?: string;
  created_at?: string;
}

// ---- WebSocket Message Types ----
export type WSMessageType =
  | 'ready'
  | 'waiting'
  | 'matched'
  | 'signal'
  | 'next'
  | 'stop'
  | 'report'
  | 'partner-left'
  | 'chat'
  | 'authenticate'
  | 'ping'
  | 'pong';

export interface WSMessage {
  type: WSMessageType;
  data?: unknown;
  role?: 'initiator' | 'receiver';
  partnerSessionId?: string;
  preferences?: MatchPreferences;
  userId?: string;
  sessionId?: string;
  reason?: string;
}

// ---- Onboarding Step Types ----
export type OnboardingStep = 'profile' | 'age' | 'interests' | 'guidelines';

// ---- Toast Types ----
export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

// ---- Suggested Interests ----
export const SUGGESTED_INTERESTS = [
  'Music', 'Gaming', 'Travel', 'Photography', 'Cooking',
  'Fitness', 'Movies', 'Reading', 'Art', 'Technology',
  'Sports', 'Fashion', 'Science', 'Languages', 'Nature',
  'Comedy', 'Anime', 'Startups', 'Philosophy', 'Pets',
];

export const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
  { value: 'fr', label: 'Français' },
  { value: 'de', label: 'Deutsch' },
  { value: 'pt', label: 'Português' },
  { value: 'hi', label: 'हिन्दी' },
  { value: 'ja', label: '日本語' },
  { value: 'ko', label: '한국어' },
  { value: 'zh', label: '中文' },
  { value: 'ar', label: 'العربية' },
  { value: 'any', label: 'Any Language' },
];

export const REPORT_CATEGORIES: { value: ReportCategory; label: string }[] = [
  { value: 'nudity_sexual', label: 'Nudity or Sexual Content' },
  { value: 'harassment', label: 'Harassment or Bullying' },
  { value: 'hate_speech', label: 'Hate Speech' },
  { value: 'scam_spam', label: 'Scam or Spam' },
  { value: 'underage', label: 'Appears Under 18' },
  { value: 'other', label: 'Other' },
];
