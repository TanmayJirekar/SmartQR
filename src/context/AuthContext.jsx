import { createContext, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user) {
      setProfile(null);
      setLoading(false);
      return;
    }
    loadProfile(session.user.id)
      .then(setProfile)
      .catch((error) => console.error('Could not load the account profile.', error))
      .finally(() => setLoading(false));
  }, [session]);

  async function refreshProfile() {
    if (!session?.user) return null;
    const data = await loadProfile(session.user.id);
    setProfile(data);
    return data;
  }

  const value = {
    session,
    user: session?.user ?? null,
    profile,
    refreshProfile,
    loading,
    isConfigured: isSupabaseConfigured,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

async function loadProfile(userId) {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw error;
  if (!data?.avatar_path) return data;
  const { data: signedUrl, error: signedUrlError } = await supabase.storage
    .from('profile-avatars').createSignedUrl(data.avatar_path, 604800);
  if (signedUrlError) throw signedUrlError;
  return { ...data, avatar_url: signedUrl.signedUrl };
}

export function useAuth() {
  return useContext(AuthContext);
}
