import { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { supabase } from './supabase';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import GitHubAnalytics from './pages/GitHub';
import Notes from './pages/Notes';
import Tasks from './pages/Tasks';
import HabitTracker from './pages/HabitTracker';
import AISummary from './pages/AISummary';
import Settings from './pages/Settings';
import Login from './pages/Login';
import AuthCallback from './pages/AuthCallback';
import { Sparkles } from 'lucide-react';

function RequireAuth() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check active session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.provider_token) {
        localStorage.setItem('provider_token', session.provider_token);
      }
      setLoading(false);
    });

    // Listen for auth events
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      if (session?.provider_token) {
        localStorage.setItem('provider_token', session.provider_token);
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

  return session ? <Outlet /> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Router>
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
            <Route path="ai-summary" element={<AISummary />} />
            <Route path="settings" element={<Settings />} />
          </Route>
        </Route>
      </Routes>
    </Router>
  );
}
