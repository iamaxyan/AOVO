import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { apiUrl } from '../lib/api';
import type { UserProfile } from '../types';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  isConfigured: boolean;
  isVerified: boolean;
  signUp: (email: string, password: string) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  signInAsGuest: () => Promise<{ error: string | null }>;
  upgradeGuestAccount: (email: string, password?: string) => Promise<{ error: string | null }>;
  verifyAccount: () => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: string | null }>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<{ error: string | null }>;
  deleteAccount: () => Promise<{ error: string | null }>;
  refreshProfile: () => Promise<void>;
}

const LOCAL_USER_KEY = 'vibematch_local_user';
const LOCAL_PROFILE_KEY = 'vibematch_local_profile';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  // A user is verified if they have a non-guest registered profile and confirmed age
  const isVerified = Boolean(
    profile &&
    !profile.is_guest &&
    profile.age_confirmed &&
    (profile.is_verified || user?.email || !user?.is_anonymous)
  );

  const fetchProfile = useCallback(async (userId: string) => {
    if (!isSupabaseConfigured) {
      try {
        const res = await fetch(apiUrl(`/api/profile/${encodeURIComponent(userId)}`));
        if (res.ok) {
          const data = await res.json();
          if (data.profile) {
            setProfile(data.profile as UserProfile);
            localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(data.profile));
            return;
          }
        }
      } catch {
        // Fallback to localStorage below
      }
      try {
        const saved = localStorage.getItem(LOCAL_PROFILE_KEY);
        if (saved) setProfile(JSON.parse(saved));
      } catch {
        setProfile(null);
      }
      return;
    }

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error && error.code === 'PGRST116') {
        setProfile(null);
        return;
      }
      if (error) throw error;
      setProfile(data as UserProfile);
    } catch (err) {
      console.error('[Auth] Error fetching profile from Supabase:', err);
      try {
        const saved = localStorage.getItem(LOCAL_PROFILE_KEY);
        if (saved) setProfile(JSON.parse(saved));
      } catch {
        setProfile(null);
      }
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) await fetchProfile(user.id);
  }, [user, fetchProfile]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      try {
        const savedUser = localStorage.getItem(LOCAL_USER_KEY);
        const savedProfile = localStorage.getItem(LOCAL_PROFILE_KEY);
        if (savedUser) {
          const parsedUser = JSON.parse(savedUser) as User;
          setUser(parsedUser);
          if (savedProfile) setProfile(JSON.parse(savedProfile));
          fetchProfile(parsedUser.id);
        }
      } catch (e) {
        console.error('[Auth] Error restoring local session:', e);
      }
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) {
        fetchProfile(s.user.id).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    }).catch(() => {
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event, s) => {
        setSession(s);
        setUser(s?.user ?? null);
        if (s?.user) {
          await fetchProfile(s.user.id);
        } else {
          setProfile(null);
        }
      }
    );

    return () => subscription.unsubscribe();
  }, [fetchProfile]);

  const signUp = async (email: string, password: string) => {
    if (!isSupabaseConfigured) {
      try {
        const res = await fetch(apiUrl('/api/auth/signup'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) return { error: data.error || 'Failed to sign up.' };

        const apiUser = {
          id: data.user.id,
          email: data.user.email,
          app_metadata: {},
          user_metadata: { display_name: email.split('@')[0] },
          aud: 'authenticated',
          created_at: data.user.created_at,
          is_anonymous: false,
        } as unknown as User;
        setUser(apiUser);
        localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(apiUser));
        if (data.profile) {
          setProfile(data.profile as UserProfile);
          localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(data.profile));
        }
        return { error: null };
      } catch {
        return { error: 'Network error while creating account.' };
      }
    }
    const { error } = await supabase.auth.signUp({ email, password });
    return { error: error?.message ?? null };
  };

  const signIn = async (email: string, password: string) => {
    if (!isSupabaseConfigured) {
      try {
        const res = await fetch(apiUrl('/api/auth/signin'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) return { error: data.error || 'Failed to sign in.' };

        const apiUser = {
          id: data.user.id,
          email: data.user.email,
          app_metadata: {},
          user_metadata: { display_name: email.split('@')[0] },
          aud: 'authenticated',
          created_at: data.user.created_at,
          is_anonymous: Boolean(data.user.is_anonymous),
        } as unknown as User;
        setUser(apiUser);
        localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(apiUser));
        if (data.profile) {
          setProfile(data.profile as UserProfile);
          localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(data.profile));
        }
        return { error: null };
      } catch {
        return { error: 'Network error while signing in.' };
      }
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  };

  const signInWithGoogle = async () => {
    if (!isSupabaseConfigured) {
      return { error: 'Supabase OAuth is not configured. Please sign in as Guest or add Supabase credentials.' };
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/onboarding` },
    });
    return { error: error?.message ?? null };
  };

  const createLocalGuestSession = () => {
    const guestId = 'guest_' + Math.random().toString(36).substring(2, 9);
    const guestUser = {
      id: guestId,
      email: undefined,
      app_metadata: { provider: 'anonymous' },
      user_metadata: { is_guest: true, display_name: 'Guest_' + guestId.slice(-4) },
      aud: 'authenticated',
      created_at: new Date().toISOString(),
      is_anonymous: true,
    } as unknown as User;
    setUser(guestUser);
    localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(guestUser));
    return guestUser;
  };

  const signInAsGuest = async () => {
    if (!isSupabaseConfigured) {
      try {
        const res = await fetch(apiUrl('/api/auth/guest'), { method: 'POST' });
        if (res.ok) {
          const data = await res.json();
          const guestUser = {
            id: data.user.id,
            email: undefined,
            app_metadata: { provider: 'anonymous' },
            user_metadata: { is_guest: true, display_name: 'Guest_' + data.user.id.slice(-4) },
            aud: 'authenticated',
            created_at: data.user.created_at,
            is_anonymous: true,
          } as unknown as User;
          setUser(guestUser);
          localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(guestUser));
          return { error: null };
        }
      } catch {
        // Fallback to local guest session
      }
      createLocalGuestSession();
      return { error: null };
    }

    try {
      const { error } = await supabase.auth.signInAnonymously();
      if (error) {
        console.warn('[Auth] Supabase anonymous auth failed, using local guest session:', error.message);
        createLocalGuestSession();
        return { error: null };
      }
      return { error: null };
    } catch {
      createLocalGuestSession();
      return { error: null };
    }
  };

  const upgradeGuestAccount = async (email: string, password?: string) => {
    if (isSupabaseConfigured && password) {
      const { error } = await supabase.auth.updateUser({ email, password });
      if (error) return { error: error.message };
    } else if (!isSupabaseConfigured && user) {
      try {
        const res = await fetch(apiUrl('/api/auth/upgrade'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: user.id, email, password }),
        });
        if (!res.ok) {
          const data = await res.json();
          return { error: data.error || 'Failed to upgrade account.' };
        }
      } catch {
        // Continue with local state update
      }
    }

    if (user) {
      const updatedUser = {
        ...user,
        email,
        is_anonymous: false,
        user_metadata: { ...user.user_metadata, is_guest: false },
      } as User;
      setUser(updatedUser);
      localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(updatedUser));
    }

    await updateProfile({
      is_guest: false,
      is_verified: true,
    });

    return { error: null };
  };

  const verifyAccount = async () => {
    if (user) {
      const updatedUser = {
        ...user,
        email: user.email || 'verified.user@aovo.live',
        is_anonymous: false,
        user_metadata: { ...user.user_metadata, is_guest: false },
      } as User;
      setUser(updatedUser);
      localStorage.setItem(LOCAL_USER_KEY, JSON.stringify(updatedUser));
    }

    await updateProfile({
      is_guest: false,
      is_verified: true,
      age_confirmed: true,
    });
  };

  const signOut = async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut().catch(() => {});
    }
    localStorage.removeItem(LOCAL_USER_KEY);
    localStorage.removeItem(LOCAL_PROFILE_KEY);
    setUser(null);
    setSession(null);
    setProfile(null);
  };

  const resetPassword = async (email: string) => {
    if (!isSupabaseConfigured) {
      return { error: 'Password reset requires Supabase email service to be configured.' };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth`,
    });
    return { error: error?.message ?? null };
  };

  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (!user) return { error: 'Not authenticated' };

    const newProfile: UserProfile = {
      id: user.id,
      display_name: updates.display_name || profile?.display_name || 'Anonymous',
      is_guest: updates.is_guest ?? profile?.is_guest ?? true,
      is_verified: updates.is_verified ?? profile?.is_verified ?? false,
      age_confirmed: updates.age_confirmed ?? profile?.age_confirmed ?? false,
      guidelines_accepted: updates.guidelines_accepted ?? profile?.guidelines_accepted ?? false,
      onboarding_complete: updates.onboarding_complete ?? profile?.onboarding_complete ?? false,
      language: updates.language ?? profile?.language ?? 'any',
      interests: updates.interests ?? profile?.interests ?? [],
      created_at: profile?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
      ...updates,
    };

    setProfile(newProfile);
    localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(newProfile));

    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase
          .from('profiles')
          .upsert({
            id: user.id,
            ...updates,
            updated_at: new Date().toISOString(),
          });
        if (error) {
          console.warn('[Auth] Profile DB sync error:', error.message);
        }
      } catch (err) {
        console.warn('[Auth] Profile DB sync exception:', err);
      }
    } else {
      try {
        const res = await fetch(apiUrl(`/api/profile/${encodeURIComponent(user.id)}`), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newProfile),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.profile) {
            setProfile(data.profile as UserProfile);
            localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(data.profile));
          }
        }
      } catch (err) {
        console.warn('[Auth] Profile Postgres sync exception:', err);
      }
    }

    return { error: null };
  };

  const deleteAccount = async () => {
    if (!user) return { error: 'Not authenticated' };
    if (isSupabaseConfigured) {
      try {
        await supabase.from('profiles').delete().eq('id', user.id);
      } catch {}
    } else {
      try {
        await fetch(apiUrl(`/api/profile/${encodeURIComponent(user.id)}`), { method: 'DELETE' });
      } catch {}
    }
    await signOut();
    return { error: null };
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        isConfigured: isSupabaseConfigured,
        isVerified,
        signUp,
        signIn,
        signInWithGoogle,
        signInAsGuest,
        upgradeGuestAccount,
        verifyAccount,
        signOut,
        resetPassword,
        updateProfile,
        deleteAccount,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
