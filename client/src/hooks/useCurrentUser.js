import { useState, useEffect } from 'react';
import { supabase } from '../supabase';

export function useCurrentUser() {
  const [user, setUser] = useState(() => {
    try {
      const authKey = Object.keys(localStorage).find((k) => k.includes('-auth-token'));
      if (authKey) {
        const parsed = JSON.parse(localStorage.getItem(authKey));
        if (parsed?.user) return parsed.user;
      }
    } catch {}
    return null;
  });

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user: freshUser } }) => {
      if (freshUser) setUser(freshUser);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => {
      setUser(session?.user || null);
    });

    return () => subscription?.unsubscribe();
  }, []);

  return user;
}
