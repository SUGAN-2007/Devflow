import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../supabase';
import { Sparkles } from 'lucide-react';

export default function AuthCallback() {
  const navigate = useNavigate();
  const navigated = useRef(false);

  useEffect(() => {
    // Always clear any stale provider tokens from previous sessions
    localStorage.removeItem('provider_token');

    // With implicit flow, Supabase parses the hash fragment and fires SIGNED_IN
    // with the full session including provider_token (GitHub/GitLab OAuth token).
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      console.log('[AuthCallback] event:', event, '| has session:', !!session, '| has provider_token:', !!session?.provider_token);

      if (navigated.current) return;

      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session) {
        navigated.current = true;
        // Store the GitHub/GitLab OAuth token for backend API calls
        if (session.provider_token) {
          localStorage.setItem('provider_token', session.provider_token);
          console.log('[AuthCallback] provider_token stored successfully');
        } else {
          console.warn('[AuthCallback] No provider_token in session — GitHub API calls may fail');
        }
        navigate('/dashboard', { replace: true });
        return;
      }

      if (event === 'SIGNED_OUT') {
        navigated.current = true;
        localStorage.removeItem('provider_token');
        navigate('/login', { replace: true });
      }
    });

    // Safety fallback: if no auth event fires within 8s, check session manually
    const timeout = setTimeout(async () => {
      if (navigated.current) return;
      const { data: { session } } = await supabase.auth.getSession();
      navigated.current = true;
      if (session) {
        if (session.provider_token) {
          localStorage.setItem('provider_token', session.provider_token);
        }
        navigate('/dashboard', { replace: true });
      } else {
        navigate('/login', { replace: true });
      }
    }, 8000);

    return () => {
      subscription?.unsubscribe();
      clearTimeout(timeout);
    };
  }, [navigate]);

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#000000] text-[#e2e8f0]">
      <div className="relative flex items-center justify-center mb-6">
        <div className="absolute w-20 h-20 rounded-full bg-[#4FC3F7]/20 blur-xl animate-pulse" />
        <div className="w-12 h-12 rounded-xl flex items-center justify-center border border-[#4FC3F7]/30 bg-[#000000] z-10">
          <Sparkles className="text-[#4FC3F7] animate-spin" style={{ animationDuration: '4s' }} size={22} />
        </div>
      </div>
      <h2 className="text-base font-semibold text-white tracking-wide mb-1 animate-pulse">Establishing Session</h2>
      <p className="text-xs text-[#64748b]">Please wait while we connect to your workspace...</p>
    </div>
  );
}
