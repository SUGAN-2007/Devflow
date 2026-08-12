import { useState } from 'react';
import { supabase } from '../supabase';
import { Zap, GitBranch, ShieldCheck } from 'lucide-react';

export default function Login() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleOAuthLogin = async (provider) => {
    try {
      setLoading(true);
      setError(null);
      
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          scopes: provider === 'github' ? 'read:user repo' : 'read_user api',
        }
      });

      if (error) throw error;
    } catch (err) {
      console.error('OAuth sign in error:', err);
      setError(err.message || 'An error occurred during authentication.');
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center bg-[#000000] overflow-hidden text-[#e2e8f0]">
      {/* Dynamic Background Glows */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-[#4FC3F7] opacity-[0.06] blur-[120px] pointer-events-none animate-pulse" style={{ animationDuration: '8s' }} />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-[#CE93D8] opacity-[0.06] blur-[120px] pointer-events-none animate-pulse" style={{ animationDuration: '12s' }} />

      {/* Main glass card */}
      <div className="relative z-10 w-full max-w-[420px] mx-4 p-8 rounded-2xl bg-[#000000]/70 backdrop-blur-xl border border-white/[0.06] shadow-[0_24px_64px_rgba(0,0,0,0.6)] flex flex-col items-center">
        {/* Top brand header */}
        <div className="flex items-center gap-3 mb-8">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{
              background: 'linear-gradient(135deg, #4FC3F7, #29B6F6)',
              boxShadow: '0 0 20px rgba(79,195,247,0.4)',
            }}
          >
            <Zap size={20} className="text-black" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white leading-none">GitLytics</h1>
            <span className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: '#64748b' }}>
              Developer Workspace
            </span>
          </div>
        </div>

        {/* Informative tagline */}
        <div className="text-center mb-8">
          <h2 className="text-lg font-semibold text-white mb-2">Welcome to GitLytics</h2>
          <p className="text-sm text-[#94a3b8]">
            Connect your version control profiles to track analytics, tasks, and commits in real-time.
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="w-full mb-5 p-3 rounded-lg border border-[#EF9A9A]/20 bg-[#EF9A9A]/5 text-xs text-[#EF9A9A] text-center">
            {error}
          </div>
        )}

        {/* SSO Buttons Stack */}
        <div className="w-full space-y-3.5">
          {/* GitHub Button */}
          <button
            onClick={() => handleOAuthLogin('github')}
            disabled={loading}
            className="w-full h-12 rounded-xl flex items-center justify-center gap-3 font-semibold text-sm transition-all duration-300 bg-[#24292e] text-white hover:bg-[#2f363d] hover:shadow-[0_0_20px_rgba(36,41,46,0.5)] border border-white/[0.04] disabled:opacity-50 active:scale-[0.98] cursor-pointer"
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.579.688.481C19.137 20.162 22 16.418 22 12c0-5.523-4.477-10-10-10z" />
            </svg>
            Continue with GitHub
          </button>

          {/* GitLab Button */}
          <button
            onClick={() => handleOAuthLogin('gitlab')}
            disabled={loading}
            className="w-full h-12 rounded-xl flex items-center justify-center gap-3 font-semibold text-sm transition-all duration-300 bg-[#161619] text-[#FC6D26] hover:bg-[#1C1C20] hover:text-[#ff7f41] hover:shadow-[0_0_20px_rgba(252,109,38,0.2)] border border-[#FC6D26]/20 disabled:opacity-50 active:scale-[0.98] cursor-pointer"
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path d="M22.65 14.39L12 22.13 1.35 14.39a.833.833 0 01-.3-.92l2.35-7.24a.833.833 0 01.79-.58h3.94l2.76 8.47 2.76-8.47h3.94a.833.833 0 01.79.58l2.35 7.24a.833.833 0 01-.3.92z" />
            </svg>
            Continue with GitLab
          </button>
        </div>

        {/* Footer badges */}
        <div className="w-full mt-10 pt-6 border-t border-white/[0.04] flex items-center justify-center gap-6 text-[11px] text-[#64748b]">
          <div className="flex items-center gap-1.5">
            <ShieldCheck size={13} className="text-[#A5D6A7]" />
            Secure Authentication
          </div>
          <div className="flex items-center gap-1.5">
            <GitBranch size={13} className="text-[#CE93D8]" />
            Scopes Authorization
          </div>
        </div>
      </div>
    </div>
  );
}
