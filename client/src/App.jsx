import { useState, useEffect, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import axios from 'axios';
import { supabase } from './supabase';
import Layout from './components/Layout';
import Login from './pages/Login';
import AuthCallback from './pages/AuthCallback';
import OpenRouterKeyModal from './components/OpenRouterKeyModal';
import ErrorBoundary from './components/ErrorBoundary';
import { Sparkles } from 'lucide-react';
import { store } from './store';
import { API_BASE_URL } from './config';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const GitHubAnalytics = lazy(() => import('./pages/GitHub'));
const Notes = lazy(() => import('./pages/Notes'));
const Tasks = lazy(() => import('./pages/Tasks'));
const HabitTracker = lazy(() => import('./pages/HabitTracker'));
const Calendar = lazy(() => import('./pages/Calendar'));
const AISummary = lazy(() => import('./pages/AISummary'));
const Settings = lazy(() => import('./pages/Settings'));

export function applyThemeSettings({ theme, accent, fontSize, reduceMotion }) {
  const root = document.documentElement;

  // 1. Theme
  if (theme === 'light') {
    root.classList.add('light-theme');
  } else {
    root.classList.remove('light-theme');
  }

  // 2. Accent
  if (accent) {
    if (accent === '#5E6AD2') {
      root.style.setProperty('--color-bg', '#000000');
      root.style.setProperty('--color-surface', '#000000');
      root.style.setProperty('--color-border', '#1e1e22');
      root.style.setProperty('--color-text', '#F4F5F6');

      root.style.setProperty('--color-cyan', '#5E6AD2');
      root.style.setProperty('--background-image-cyan-gradient', 'linear-gradient(135deg, #5E6AD2, #8F9DF7)');
      root.style.setProperty('--color-accent-cyan', '#5E6AD2');
      root.style.setProperty('--color-accent-purple', '#5E6AD2');
      root.style.setProperty('--color-accent-green', '#5E6AD2');
      root.style.setProperty('--color-accent-orange', '#5E6AD2');
      root.style.setProperty('--color-accent-pink', '#5E6AD2');

      const rgbStr = '94, 106, 210';
      root.style.setProperty('--shadow-glow-color', `rgba(${rgbStr}, 0.4)`);
      root.style.setProperty('--shadow-glow', `0 0 20px rgba(${rgbStr}, 0.15)`);
      root.style.setProperty('--shadow-glow-sm', `0 0 10px rgba(${rgbStr}, 0.1)`);
      root.style.setProperty('--shadow-glow-purple', `0 0 20px rgba(${rgbStr}, 0.15)`);
      root.style.setProperty('--shadow-glow-green', `0 0 20px rgba(${rgbStr}, 0.15)`);
      root.style.setProperty('--shadow-glow-orange', `0 0 20px rgba(${rgbStr}, 0.15)`);
    } else {
      root.style.setProperty('--color-bg', '#000000');
      root.style.setProperty('--color-surface', '#000000');
      root.style.setProperty('--color-border', '#1e1e22');
      root.style.setProperty('--color-text', '#e2e8f0');

      if (accent.startsWith('linear-gradient') || accent === 'mix') {
        root.style.setProperty('--color-cyan', '#4FC3F7');
        root.style.setProperty('--background-image-cyan-gradient', 'linear-gradient(135deg, #4FC3F7, #29B6F6)');
        root.style.setProperty('--color-accent-cyan', '#4FC3F7');
        root.style.setProperty('--color-[#CE93D8]', '#CE93D8');
        root.style.setProperty('--color-accent-green', '#A5D6A7');
        root.style.setProperty('--color-accent-orange', '#FFAB40');
        root.style.setProperty('--color-accent-pink', '#EF9A9A');
        root.style.setProperty('--shadow-glow-color', 'rgba(79, 195, 247, 0.4)');
        root.style.setProperty('--shadow-glow', '0 0 20px rgba(79, 195, 247, 0.15)');
        root.style.setProperty('--shadow-glow-sm', '0 0 10px rgba(79, 195, 247, 0.1)');
        root.style.setProperty('--shadow-glow-purple', '0 0 20px rgba(206, 147, 216, 0.15)');
        root.style.setProperty('--shadow-glow-green', '0 0 20px rgba(165, 214, 167, 0.15)');
        root.style.setProperty('--shadow-glow-orange', '0 0 20px rgba(255, 171, 64, 0.15)');
      } else {
        root.style.setProperty('--color-cyan', accent);
        root.style.setProperty('--background-image-cyan-gradient', `linear-gradient(135deg, ${accent}, ${accent})`);
        root.style.setProperty('--color-accent-cyan', accent);
        root.style.setProperty('--color-accent-purple', accent);
        root.style.setProperty('--color-accent-green', accent);
        root.style.setProperty('--color-accent-orange', accent);
        root.style.setProperty('--color-accent-pink', accent);

        let rgbStr = '79, 195, 247';
        try {
          let hex = accent.replace('#', '');
          if (hex.length === 3) {
            hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
          }
          const r = parseInt(hex.substring(0, 2), 16);
          const g = parseInt(hex.substring(2, 4), 16);
          const b = parseInt(hex.substring(4, 6), 16);
          if (!isNaN(r) && !isNaN(g) && !isNaN(b)) {
            rgbStr = `${r}, ${g}, ${b}`;
          }
        } catch (e) {
          console.error(e);
        }

        root.style.setProperty('--shadow-glow-color', `rgba(${rgbStr}, 0.4)`);
        root.style.setProperty('--shadow-glow', `0 0 20px rgba(${rgbStr}, 0.15)`);
        root.style.setProperty('--shadow-glow-sm', `0 0 10px rgba(${rgbStr}, 0.1)`);
        root.style.setProperty('--shadow-glow-purple', `0 0 20px rgba(${rgbStr}, 0.15)`);
        root.style.setProperty('--shadow-glow-green', `0 0 20px rgba(${rgbStr}, 0.15)`);
        root.style.setProperty('--shadow-glow-orange', `0 0 20px rgba(${rgbStr}, 0.15)`);
      }
    }
  }

  // 3. Font Size
  if (fontSize === 'small') {
    root.style.setProperty('--font-size-base', '12px');
  } else if (fontSize === 'large') {
    root.style.setProperty('--font-size-base', '16px');
  } else {
    root.style.setProperty('--font-size-base', '14px');
  }

  // 4. Reduce Motion
  if (reduceMotion) {
    root.classList.add('reduce-motion');
  } else {
    root.classList.remove('reduce-motion');
  }
}

function RequireAuth() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showKeyModal, setShowKeyModal] = useState(false);

  useEffect(() => {
    // Check active session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.provider_token) {
        localStorage.setItem('provider_token', session.provider_token);
      }
      if (session) {
        const hasKey = !!store.getOpenRouterKey();
        const dismissed = sessionStorage.getItem('openrouter_key_prompt_dismissed') === 'true';
        if (!hasKey && !dismissed) {
          setShowKeyModal(true);
        }
      }
      setLoading(false);
    });

    // Listen for auth events
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      if (session?.provider_token) {
        localStorage.setItem('provider_token', session.provider_token);
      }
      if (session) {
        const hasKey = !!store.getOpenRouterKey();
        const dismissed = sessionStorage.getItem('openrouter_key_prompt_dismissed') === 'true';
        if (!hasKey && !dismissed) {
          setShowKeyModal(true);
        }
      }
      setLoading(false);
    });

    return () => subscription?.unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#0D0D0F] text-[#e2e8f0]">
        <div className="relative flex items-center justify-center mb-6">
          <div className="absolute w-20 h-20 rounded-full bg-[#4FC3F7]/10 blur-xl animate-pulse" />
          <div className="w-12 h-12 rounded-xl flex items-center justify-center border border-[#4FC3F7]/20 bg-[#161619] z-10">
            <Sparkles className="text-[#4FC3F7] animate-spin" style={{ animationDuration: '4s' }} size={22} />
          </div>
        </div>
        <p className="text-xs text-[#64748b]">Verifying account authentication...</p>
      </div>
    );
  }

  return session ? (
    <>
      <Outlet />
      <OpenRouterKeyModal
        isOpen={showKeyModal}
        onClose={() => setShowKeyModal(false)}
      />
    </>
  ) : (
    <Navigate to="/login" replace />
  );
}

export default function App() {
  useEffect(() => {
    // 1. First, apply local settings instantly to prevent flash of style
    const theme = localStorage.getItem('devflow_theme') || 'dark';
    const accent = localStorage.getItem('devflow_accent') || '#FFFFFF';
    const fontSize = localStorage.getItem('devflow_font_size') || 'medium';
    const reduceMotion = localStorage.getItem('devflow_reduce_motion') === 'true';
    applyThemeSettings({ theme, accent, fontSize, reduceMotion });

    // 2. Fetch remote settings if user is logged in
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (session) {
        try {
          const res = await axios.get(`${API_BASE_URL}/api/settings`, {
            headers: { 'Authorization': `Bearer ${session.access_token}` }
          });
          if (res.data && res.data.user_id) {
            const localTheme = localStorage.getItem('devflow_theme');
            const localAccent = localStorage.getItem('devflow_accent');
            const localFontSize = localStorage.getItem('devflow_font_size');
            const localReduceMotion = localStorage.getItem('devflow_reduce_motion');

            const remoteSettings = {
              theme: localTheme || res.data.theme || 'dark',
              accent: localAccent || res.data.accent || '#FFFFFF',
              fontSize: localFontSize || res.data.font_size || 'medium',
              reduceMotion: localReduceMotion !== null ? localReduceMotion === 'true' : (res.data.reduce_motion === true)
            };
            localStorage.setItem('devflow_theme', remoteSettings.theme);
            localStorage.setItem('devflow_accent', remoteSettings.accent);
            localStorage.setItem('devflow_font_size', remoteSettings.fontSize);
            localStorage.setItem('devflow_reduce_motion', String(remoteSettings.reduceMotion));
            applyThemeSettings(remoteSettings);

            if (res.data.openrouter_api_key) {
              store.setOpenRouterKey(res.data.openrouter_api_key);
            }
          }
        } catch (err) {
          console.warn('Failed to load settings from DB:', err.message);
        }
      }
    });
  }, []);

  const PageLoader = (
    <div className="flex items-center justify-center min-h-[400px] w-full text-[#64748b]">
      <Sparkles className="animate-spin text-[#4FC3F7] mr-2" size={20} />
      <span>Loading view...</span>
    </div>
  );

  return (
    <ErrorBoundary>
      <Router>
        <Suspense fallback={PageLoader}>
          <Routes>
            {/* Unprotected SSO auth routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/auth/callback" element={<AuthCallback />} />

            {/* Protected Dashboard/workspace routes */}
            <Route element={<RequireAuth />}>
              <Route path="/" element={<Layout />}>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="github" element={<GitHubAnalytics />} />
                <Route path="notes" element={<Notes />} />
                <Route path="tasks" element={<Tasks />} />
                <Route path="habits" element={<HabitTracker />} />
                <Route path="calendar" element={<Calendar />} />
                <Route path="ai-summary" element={<AISummary />} />
                <Route path="settings" element={<Settings />} />
              </Route>
            </Route>
          </Routes>
        </Suspense>
      </Router>
    </ErrorBoundary>
  );
}
