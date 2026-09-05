import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Palette, ChevronRight, Check, Moon, Sun, CheckCircle2, X, GitBranch, Lock, Mail, Send, Sparkles, KeyRound, Eye, EyeOff, ExternalLink, Bell, Calendar, CheckSquare, Clock, Sliders, Zap, Bot, Loader2 } from 'lucide-react';
import TopBar from '../components/TopBar';
import { supabase } from '../supabase';
import { store } from '../store';
import { applyThemeSettings } from '../App';
import { useSWR, useUserId, getCacheKey, invalidateCache } from '../hooks/useSWR';
import SyncIndicator from '../components/SyncIndicator';

const accentColors = [
  { name: 'Linear', value: '#5E6AD2' },
  { name: 'Cyan', value: '#4FC3F7' },
  { name: 'Green', value: '#A5D6A7' },
  { name: 'Orange', value: '#FFAB40' },
  { name: 'Pink', value: '#EF9A9A' },
  { name: 'Purple', value: '#CE93D8' },
  { name: 'White', value: '#FFFFFF' },
  { name: 'Mix', value: 'linear-gradient(135deg, #4FC3F7, #A5D6A7, #FFAB40, #CE93D8)' },
];

const sections = [
  { id: 'profile', icon: User, label: 'Profile', color: 'var(--color-accent-cyan)' },
  { id: 'appearance', icon: Palette, label: 'Appearance', color: 'var(--color-accent-purple)' },
  { id: 'ai', icon: KeyRound, label: 'AI & OpenRouter Key', color: 'var(--color-accent-cyan)' },
  { id: 'email', icon: Mail, label: 'Email Notifications', color: 'var(--color-accent-green)' },
];

function Toggle({ value, onChange, disabled }) {
  const isChecked = Boolean(value) && !disabled;
  return (
    <button
      type="button"
      onClick={() => !disabled && onChange && onChange(!value)}
      disabled={disabled}
      className={`relative inline-flex items-center h-6 w-11 rounded-full transition-all duration-200 focus:outline-none flex-shrink-0 cursor-pointer ${
        disabled ? 'opacity-35 cursor-not-allowed' : 'hover:scale-105 active:scale-95'
      }`}
      style={{
        background: isChecked
          ? 'linear-gradient(135deg, #4FC3F7 0%, #7E57C2 100%)'
          : '#161619',
        border: isChecked
          ? '1px solid rgba(79,195,247,0.6)'
          : '1px solid rgba(255,255,255,0.15)',
        boxShadow: isChecked
          ? '0 0 12px rgba(79,195,247,0.45)'
          : 'inset 0 1px 2px rgba(0,0,0,0.5)',
      }}
    >
      <span
        className="inline-block w-4.5 h-4.5 rounded-full transition-all duration-200 transform shadow-md"
        style={{
          transform: isChecked ? 'translateX(22px)' : 'translateX(2px)',
          background: isChecked
            ? 'linear-gradient(180deg, #ffffff 0%, #e2e8f0 100%)'
            : 'linear-gradient(180deg, #94a3b8 0%, #64748b 100%)',
          boxShadow: isChecked
            ? '0 2px 6px rgba(0,0,0,0.4), 0 0 4px rgba(79,195,247,0.6)'
            : '0 1px 3px rgba(0,0,0,0.5)',
        }}
      />
    </button>
  );
}

function Toast({ message, type = 'success', onClose }) {
  const color = type === 'error' ? 'var(--color-accent-pink)' : 'var(--color-accent-green)';
  return (
    <div
      className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-white"
      style={{
        background: '#161619',
        border: `1px solid color-mix(in srgb, ${color} 25%, transparent)`,
        boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
      }}
    >
      <CheckCircle2 size={15} style={{ color }} />
      {message}
      <button onClick={onClose} className="ml-2" style={{ color: '#64748b' }}>
        <X size={13} />
      </button>
    </div>
  );
}

export default function Settings() {
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState('profile');
  const [toast, setToast] = useState(null);

  // GitHub profile from session — read-only
  const [ghProfile, setGhProfile] = useState(null);

  // Appearance state
  const [selectedAccent, setSelectedAccent] = useState(() => localStorage.getItem('devflow_accent') || '#FFFFFF');
  const [theme, setTheme] = useState(() => localStorage.getItem('devflow_theme') || 'dark');
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem('devflow_reduce_motion') === 'true');
  const [fontSize, setFontSize] = useState(() => localStorage.getItem('devflow_font_size') || 'medium');

  // OpenRouter API Key state
  const [openrouterKey, setOpenrouterKey] = useState(() => store.getOpenRouterKey());
  const [showOpenrouterKey, setShowOpenrouterKey] = useState(false);
  const [savingKey, setSavingKey] = useState(false);

  const handleSaveOpenrouterKey = async () => {
    const cleanKey = openrouterKey.trim();
    if (!cleanKey) {
      store.setOpenRouterKey('');
      setToast({ msg: 'OpenRouter API Key removed.', type: 'info' });
      return;
    }

    try {
      setSavingKey(true);

      // 1. Check API Key connection
      try {
        const verifyRes = await store.apiPost('/api/ai/verify-key', {
          apiKey: cleanKey
        });

        if (!verifyRes || !verifyRes.valid) {
          setToast({ msg: verifyRes?.error || 'Invalid OpenRouter API Key. Verification failed.', type: 'error' });
          return;
        }
      } catch (vErr) {
        const errDetail = vErr.response?.data?.error || vErr.message || 'Verification failed';
        setToast({ msg: `API key verification failed: ${errDetail}`, type: 'error' });
        return;
      }

      // 2. Save locally and to server settings DB
      store.setOpenRouterKey(cleanKey);

      await store.apiPost('/api/settings', {
        openrouterApiKey: cleanKey
      });

      setToast({ msg: 'API Key verified & saved! Moving to Dashboard...', type: 'success' });

      // 3. Navigate to Dashboard
      setTimeout(() => {
        navigate('/dashboard');
      }, 600);
    } catch (err) {
      console.error('Save OpenRouter key error:', err);
      setToast({ msg: 'Failed to save OpenRouter API key to server.', type: 'error' });
    } finally {
      setSavingKey(false);
    }
  };

  // Brevo email notification controls state
  const [emailNotifs, setEmailNotifs] = useState(() => {
    try {
      const saved = localStorage.getItem('devflow_email_notifications');
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      masterEnabled: true,
      tasksEmail: true,
      calendarEmail: true,
      aiReportEmail: true,
      habitReminderEmail: true,
      targetEmail: 'sugan.nerd@gmail.com',
      taskReminderFreq: '1_day_before',
      habitReminderFreq: '1_a_day',
      calendarReminderTiming: '15_min',
      aiReportFreq: 'daily'
    };
  });

  const updateEmailNotifs = (keyOrObj, value) => {
    setEmailNotifs(prev => {
      let updated;
      if (typeof keyOrObj === 'string') {
        updated = { ...prev, [keyOrObj]: value };
      } else {
        updated = { ...prev, ...keyOrObj };
      }

      localStorage.setItem('devflow_email_notifications', JSON.stringify(updated));

      store.apiPost('/api/settings', {
        emailNotifications: updated
      }).catch(err => console.warn('Auto-save email settings DB error:', err.message));

      showToast('Notification controls auto-saved!', 'success');
      return updated;
    });
  };

  // Brevo email test state
  const [testEmailAddress, setTestEmailAddress] = useState(() => emailNotifs.targetEmail || 'sugan.nerd@gmail.com');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [sendingChannel, setSendingChannel] = useState({});

  const sendChannelTest = async (channelKey, handlerFn) => {
    setSendingChannel((p) => ({ ...p, [channelKey]: true }));
    try {
      await handlerFn();
    } finally {
      setSendingChannel((p) => ({ ...p, [channelKey]: false }));
    }
  };

  const handleSendTestEmail = async () => {
    setSendingTestEmail(true);
    const recipient = emailNotifs.targetEmail || testEmailAddress || 'sugan.nerd@gmail.com';
    try {
      const res = await store.apiPost('/api/email/send-test', {
        recipientEmail: recipient.trim()
      });
      if (res?.success) {
        setToast({ msg: `Connection verified! Test email sent to ${recipient}`, type: 'success' });
      } else {
        setToast({ msg: res?.error || 'Failed to send test email', type: 'error' });
      }
    } catch (err) {
      console.error('Test email error:', err);
      setToast({ msg: 'Failed to trigger Brevo email service.', type: 'error' });
    } finally {
      setSendingTestEmail(false);
    }
  };

  const handleSendDummyCalendar = async () => {
    const recipient = emailNotifs.targetEmail || testEmailAddress || 'sugan.nerd@gmail.com';
    try {
      const res = await store.apiPost('/api/email/send-dummy-calendar', { recipientEmail: recipient });
      if (res?.success) {
        setToast({ msg: `Calendar alert test email sent to ${recipient}!`, type: 'success' });
      } else {
        setToast({ msg: res?.error || 'Failed to send calendar test email', type: 'error' });
      }
    } catch (err) {
      setToast({ msg: 'Failed to send dummy calendar email', type: 'error' });
    }
  };

  const handleSendDummyTask = async () => {
    const recipient = emailNotifs.targetEmail || testEmailAddress || 'sugan.nerd@gmail.com';
    try {
      const res = await store.apiPost('/api/email/send-dummy-task', { recipientEmail: recipient });
      if (res?.success) {
        setToast({ msg: `Task deadline alert test email sent to ${recipient}!`, type: 'success' });
      } else {
        setToast({ msg: res?.error || 'Failed to send task test email', type: 'error' });
      }
    } catch (err) {
      setToast({ msg: 'Failed to send dummy task email', type: 'error' });
    }
  };

  const handleSendDummyHabit = async () => {
    const recipient = emailNotifs.targetEmail || testEmailAddress || 'sugan.nerd@gmail.com';
    try {
      const res = await store.apiPost('/api/email/send-habit-reminder', { recipientEmail: recipient });
      if (res?.success) {
        setToast({ msg: `Habit fill reminder test email sent to ${recipient}!`, type: 'success' });
      } else {
        setToast({ msg: res?.error || 'Failed to send habit test email', type: 'error' });
      }
    } catch (err) {
      setToast({ msg: 'Failed to send habit reminder email', type: 'error' });
    }
  };

  const handleSendDummyAIReport = async () => {
    const recipient = emailNotifs.targetEmail || testEmailAddress || 'sugan.nerd@gmail.com';
    try {
      const res = await store.apiPost('/api/email/send-github-report', {
        recipientEmail: recipient,
        username: ghProfile?.name || 'Developer',
        summary: 'Daily AI GitLytics Insights: 12 commits analyzed, 4 pull requests merged, 100% test coverage.',
        repos: [{ name: 'GitLytics', stars: 42, commits: 12 }]
      });
      if (res?.success) {
        setToast({ msg: `AI analytics report test email sent to ${recipient}!`, type: 'success' });
      } else {
        setToast({ msg: res?.error || 'Failed to send AI report test email', type: 'error' });
      }
    } catch (err) {
      setToast({ msg: 'Failed to send AI Report email', type: 'error' });
    }
  };
  const userId = useUserId();

  const fetchSettingsData = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    let profile = null;
    if (session) {
      const meta = session.user?.user_metadata || {};
      profile = {
        name: meta.full_name || meta.name || meta.user_name || '',
        username: meta.user_name || meta.preferred_username || '',
        email: session.user?.email || meta.email || '',
        avatar: meta.avatar_url || '',
        bio: meta.bio || '',
        location: meta.location || '',
        provider: session.user?.app_metadata?.provider || 'github',
      };
    }

    let remoteSettings = {};
    try {
      remoteSettings = await store.apiGet('/api/settings', () => ({}));
    } catch (err) {
      console.warn('Failed to load settings from DB:', err.message);
    }

    return {
      profile,
      settings: remoteSettings || {}
    };
  };

  const {
    data: settingsData,
    updating,
    error: syncError,
    refresh
  } = useSWR(
    getCacheKey(userId, 'settings'),
    fetchSettingsData,
    { ttl: 30 * 60 * 1000 }
  );

  useEffect(() => {
    if (!settingsData) return;

    if (settingsData.profile) {
      setGhProfile(settingsData.profile);
    }

    const res = settingsData.settings;
    if (res && res.user_id) {
      const localAccent = localStorage.getItem('devflow_accent');
      const localTheme = localStorage.getItem('devflow_theme');
      const localFontSize = localStorage.getItem('devflow_font_size');
      const localReduceMotion = localStorage.getItem('devflow_reduce_motion');

      const finalAccent = localAccent || res.accent || '#FFFFFF';
      const finalTheme = localTheme || res.theme || 'dark';
      const finalFontSize = localFontSize || res.font_size || 'medium';
      const finalReduceMotion = localReduceMotion !== null ? localReduceMotion === 'true' : (res.reduce_motion === true);

      setSelectedAccent(finalAccent);
      setTheme(finalTheme);
      setFontSize(finalFontSize);
      setReduceMotion(finalReduceMotion);

      localStorage.setItem('devflow_accent', finalAccent);
      localStorage.setItem('devflow_theme', finalTheme);
      localStorage.setItem('devflow_font_size', finalFontSize);
      localStorage.setItem('devflow_reduce_motion', String(finalReduceMotion));

      applyThemeSettings({ theme: finalTheme, accent: finalAccent, fontSize: finalFontSize, reduceMotion: finalReduceMotion });

      if (res.email_notifications) {
        setEmailNotifs(prev => ({ ...prev, ...res.email_notifications }));
        if (res.email_notifications.targetEmail) {
          setTestEmailAddress(res.email_notifications.targetEmail);
        }
      }
    }
  }, [settingsData]);

  const handleThemeChange = (newTheme) => {
    setTheme(newTheme);
    localStorage.setItem('devflow_theme', newTheme);
    applyThemeSettings({ theme: newTheme, accent: selectedAccent, fontSize, reduceMotion });
    invalidateCache('settings', userId);
    store.apiPost('/api/settings', { theme: newTheme, accent: selectedAccent, fontSize, reduceMotion }).catch(() => {});
  };

  const handleAccentChange = (newAccent) => {
    setSelectedAccent(newAccent);
    localStorage.setItem('devflow_accent', newAccent);
    applyThemeSettings({ theme, accent: newAccent, fontSize, reduceMotion });
    invalidateCache('settings', userId);
    store.apiPost('/api/settings', { theme, accent: newAccent, fontSize, reduceMotion }).catch(() => {});
  };

  const handleFontSizeChange = (newSize) => {
    setFontSize(newSize);
    localStorage.setItem('devflow_font_size', newSize);
    applyThemeSettings({ theme, accent: selectedAccent, fontSize: newSize, reduceMotion });
    invalidateCache('settings', userId);
    store.apiPost('/api/settings', { theme, accent: selectedAccent, fontSize: newSize, reduceMotion }).catch(() => {});
  };

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleSave = async () => {
    if (activeSection === 'profile') {
      showToast('Profile saved successfully!');
    } else if (activeSection === 'email') {
      localStorage.setItem('devflow_email_notifications', JSON.stringify(emailNotifs));
      invalidateCache('settings', userId);
      try {
        await store.apiPost('/api/settings', {
          email_notifications: emailNotifs
        });
      } catch (e) {
        console.warn('Could not sync email settings to server:', e);
      }
      showToast('Email preferences saved!');
    } else if (activeSection === 'appearance') {
      localStorage.setItem('devflow_theme', theme);
      localStorage.setItem('devflow_accent', selectedAccent);
      localStorage.setItem('devflow_font_size', fontSize);
      localStorage.setItem('devflow_reduce_motion', String(reduceMotion));
      applyThemeSettings({ theme, accent: selectedAccent, fontSize, reduceMotion });
      invalidateCache('settings', userId);
      try {
        await store.apiPost('/api/settings', {
          theme,
          accent: selectedAccent,
          font_size: fontSize,
          reduce_motion: reduceMotion
        });
      } catch (e) {
        console.warn('Could not sync appearance settings to server:', e);
      }
      
      showToast('Appearance settings saved!');
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#000000] relative">
      <SyncIndicator updating={updating} syncError={syncError} onRetry={refresh} />
      <TopBar
        title="Settings"
        subtitle="Manage your account and preferences"
      />

      <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
        {/* Enhanced Left Nav Sidebar */}
        <div
          className="w-full md:w-64 flex-shrink-0 p-3 md:p-4 flex md:flex-col gap-1.5 overflow-x-auto md:overflow-y-auto bg-[#050507]"
          style={{ borderRight: '1px solid #27272B', borderBottom: '1px solid #27272B' }}
        >
          <div className="hidden md:block px-3 pt-1 pb-2">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#94a3b8] block">
              Preferences
            </span>
          </div>

          {sections.map((s) => {
            const Icon = s.icon;
            const active = activeSection === s.id;
            return (
              <button
                key={s.id}
                onClick={() => setActiveSection(s.id)}
                className={`w-full text-left flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold transition-all duration-200 group relative cursor-pointer ${
                  active
                    ? 'text-white shadow-md'
                    : 'text-[#94a3b8] hover:text-white hover:bg-[#161619]'
                }`}
                style={
                  active
                    ? {
                        background: `linear-gradient(135deg, color-mix(in srgb, ${s.color} 12%, transparent), rgba(22, 22, 25, 0.8))`,
                        border: `1px solid color-mix(in srgb, ${s.color} 25%, transparent)`,
                        boxShadow: `0 4px 16px color-mix(in srgb, ${s.color} 10%, transparent)`
                      }
                    : { border: '1px solid transparent' }
                }
              >
                {active && (
                  <div
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full"
                    style={{ background: s.color }}
                  />
                )}
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors flex-shrink-0 ${
                    active ? 'bg-[#000000]/40' : 'bg-transparent group-hover:bg-white/5'
                  }`}
                  style={{ color: active ? s.color : '#94a3b8' }}
                >
                  <Icon size={16} />
                </div>
                <span className="whitespace-nowrap overflow-hidden text-ellipsis">{s.label}</span>
                {active && (
                  <ChevronRight size={14} className="ml-auto opacity-70 flex-shrink-0" style={{ color: s.color }} />
                )}
              </button>
            );
          })}
        </div>

        {/* Main content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="max-w-4xl w-full space-y-6">

            {/* ── PROFILE — read-only from GitHub ── */}
            {activeSection === 'profile' && (
              <>
                <div>
                  <h2 className="text-base font-semibold text-white mb-1">Profile</h2>
                  <p className="text-sm" style={{ color: '#64748b' }}>
                    Your profile information is synced from GitHub and cannot be edited here.
                  </p>
                </div>

                <div
                  className="card"
                  style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(79,195,247,0.15)' }}
                >
                  <div className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, var(--color-cyan), transparent)' }} />

                  {/* Avatar + name banner */}
                  <div className="flex items-center gap-4 mb-6">
                    {ghProfile?.avatar ? (
                      <img
                        src={ghProfile.avatar}
                        alt={ghProfile.name}
                        className="w-16 h-16 rounded-2xl object-cover flex-shrink-0"
                        style={{ border: '2px solid rgba(79,195,247,0.3)' }}
                      />
                    ) : (
                      <div
                        className="w-16 h-16 rounded-2xl flex items-center justify-center text-xl font-bold flex-shrink-0"
                        style={{ background: 'linear-gradient(135deg, var(--color-cyan), #CE93D8)', color: '#0D0D0F' }}
                      >
                        {ghProfile?.name?.[0]?.toUpperCase() || ghProfile?.username?.[0]?.toUpperCase() || '?'}
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-semibold text-white">{ghProfile?.name || '—'}</p>
                      <p className="text-xs" style={{ color: '#64748b' }}>{ghProfile?.email || '—'}</p>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <GitBranch size={11} style={{ color: 'var(--color-cyan)' }} />
                        <span className="text-[11px]" style={{ color: 'var(--color-cyan)' }}>
                          github.com/{ghProfile?.username || '—'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Read-only info rows */}
                  <div className="space-y-3">
                    {[
                      { label: 'Full Name', value: ghProfile?.name },
                      { label: 'Username', value: ghProfile?.username ? `@${ghProfile.username}` : undefined },
                      { label: 'Email', value: ghProfile?.email },
                    ].map(({ label, value }) => (
                      <div key={label}
                        className="flex items-start justify-between py-3 px-1"
                        style={{ borderBottom: '1px solid #1e1e22' }}
                      >
                        <span className="text-xs font-medium" style={{ color: '#64748b', minWidth: 120 }}>{label}</span>
                        <span className="text-xs text-right" style={{ color: value ? '#e2e8f0' : '#3f3f46' }}>
                          {value || 'Not provided'}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-8 pt-6 border-t border-[#27272B] flex justify-end">
                    <button
                      onClick={() => supabase.auth.signOut()}
                      className="btn-primary text-xs px-4 py-2"
                      style={{ background: 'var(--color-accent-pink)', color: '#0D0D0F' }}
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* ── APPEARANCE ── */}
            {activeSection === 'appearance' && (
              <>
                <div>
                  <h2 className="text-base font-semibold text-white mb-1">Appearance</h2>
                  <p className="text-sm" style={{ color: '#64748b' }}>
                    Customize how GitLytics looks and feels
                  </p>
                </div>

                {/* Theme */}
                <div
                  className="card"
                  style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(206,147,216,0.15)' }}
                >
                  <div
                    className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, #CE93D8, transparent)' }}
                  />
                  <h3 className="text-sm font-semibold text-white mb-4">Theme</h3>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: 'Dark', icon: Moon },
                      { label: 'Light', icon: Sun },
                    ].map(({ label, icon: Icon }) => {
                      const active = theme === label.toLowerCase();
                      return (
                        <button
                          key={label}
                          onClick={() => handleThemeChange(label.toLowerCase())}
                          className="flex items-center gap-3 p-4 rounded-xl transition-all animate-none"
                          style={
                            active
                              ? { background: 'rgba(79,195,247,0.08)', border: '1px solid rgba(79,195,247,0.3)' }
                              : { background: 'rgba(255,255,255,0.02)', border: '1px solid #27272B' }
                          }
                        >
                          <Icon size={16} style={{ color: active ? 'var(--color-cyan)' : '#94a3b8' }} />
                          <span className="text-sm font-medium" style={{ color: active ? 'var(--color-cyan)' : '#94a3b8' }}>
                            {label}
                          </span>
                          {active && (
                            <div
                              className="w-4 h-4 rounded-full flex items-center justify-center ml-auto"
                              style={{ background: 'var(--color-cyan)' }}
                            >
                              <Check size={10} color="#0D0D0F" strokeWidth={3} />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Accent Color */}
                <div
                  className="card"
                  style={{ boxShadow: '0 0 0 1px #27272B' }}
                >
                  <h3 className="text-sm font-semibold text-white mb-4">Accent Color</h3>
                  <div className="flex items-center gap-4">
                    {accentColors.map((c) => (
                      <button
                        key={c.value}
                        onClick={() => handleAccentChange(c.value)}
                        className="relative w-9 h-9 rounded-full transition-all hover:scale-110"
                        style={{
                          background: c.value,
                          boxShadow:
                            selectedAccent === c.value
                              ? `0 0 0 2px var(--color-bg), 0 0 0 4px ${c.value.includes('gradient') ? '#CE93D8' : c.value}`
                              : undefined,
                        }}
                        title={c.name}
                      >
                        {selectedAccent === c.value && (
                          <Check size={14} color="#0D0D0F" strokeWidth={3}
                            style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }} />
                        )}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs mt-3" style={{ color: '#64748b' }}>
                    Selected: <span style={{ color: selectedAccent.includes('gradient') ? '#CE93D8' : selectedAccent }}>{accentColors.find((c) => c.value === selectedAccent)?.name}</span>
                  </p>
                </div>

                {/* Font size */}
                <div className="card" style={{ boxShadow: '0 0 0 1px #27272B' }}>
                  <h3 className="text-sm font-semibold text-white mb-4">Font Size</h3>
                  <div className="grid grid-cols-3 gap-3">
                    {['small', 'medium', 'large'].map((size) => (
                      <button
                        key={size}
                        onClick={() => handleFontSizeChange(size)}
                        className="flex flex-col items-center gap-2 p-3 rounded-xl transition-all capitalize"
                        style={
                          fontSize === size
                            ? { background: 'rgba(79,195,247,0.08)', border: '1px solid rgba(79,195,247,0.3)', color: 'var(--color-cyan)' }
                            : { background: 'rgba(255,255,255,0.02)', border: '1px solid #27272B', color: '#94a3b8' }
                        }
                      >
                        <span style={{ fontSize: size === 'small' ? 11 : size === 'large' ? 17 : 14, fontWeight: 600 }}>Aa</span>
                        <span className="text-[10px]">{size}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* ── AI & OPENROUTER KEY ── */}
            {activeSection === 'ai' && (
              <>
                <div>
                  <h2 className="text-base font-semibold text-white mb-1">AI & OpenRouter API Settings</h2>
                  <p className="text-sm" style={{ color: '#64748b' }}>
                    Configure your OpenRouter API key to power AI commit insights, note generation, and automated tasks.
                  </p>
                </div>

                <div
                  className="card relative overflow-hidden p-6"
                  style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(79,195,247,0.2)' }}
                >
                  <div
                    className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, #4FC3F7, transparent)' }}
                  />
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#4FC3F7]/10 border border-[#4FC3F7]/30 text-[#4FC3F7]">
                        <KeyRound size={20} />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-white">OpenRouter API Key</h3>
                        <p className="text-xs text-[#64748b]">
                          {openrouterKey ? 'API Key configured & ready for AI requests' : 'No key set — AI features will prompt for key'}
                        </p>
                      </div>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${openrouterKey ? 'border-[#A5D6A7]/30 bg-[#A5D6A7]/10 text-[#A5D6A7]' : 'border-[#FFAB40]/30 bg-[#FFAB40]/10 text-[#FFAB40]'}`}>
                      {openrouterKey ? 'Active' : 'Missing'}
                    </span>
                  </div>

                  <div className="space-y-4 mb-6">
                    <div>
                      <label className="text-xs font-semibold text-[#cbd5e1] block mb-2">API Key</label>
                      <div className="relative max-w-md">
                        <input
                          type={showOpenrouterKey ? 'text' : 'password'}
                          value={openrouterKey}
                          onChange={(e) => setOpenrouterKey(e.target.value)}
                          placeholder="sk-or-v1-..."
                          className="input w-full pr-10 font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setShowOpenrouterKey(!showOpenrouterKey)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-white"
                        >
                          {showOpenrouterKey ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#000000] border border-[#27272B] flex items-center justify-between text-xs text-[#94a3b8] max-w-md">
                      <span>Don't have an OpenRouter Key?</span>
                      <a
                        href="https://openrouter.ai/keys"
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#4FC3F7] hover:underline flex items-center gap-1 font-semibold"
                      >
                        Get Free Key <ExternalLink size={12} />
                      </a>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <button
                      onClick={handleSaveOpenrouterKey}
                      disabled={savingKey}
                      className="btn-primary text-xs py-2 px-4 cursor-pointer"
                      style={{ background: '#4FC3F7', color: '#000' }}
                    >
                      {savingKey ? (
                        <span className="flex items-center gap-1.5">
                          <Loader2 size={13} className="animate-spin" />
                          Testing & Saving Key...
                        </span>
                      ) : (
                        'Save & Connect API Key'
                      )}
                    </button>

                    {openrouterKey && (
                      <button
                        onClick={() => { setOpenrouterKey(''); store.setOpenRouterKey(''); setToast({ msg: 'API key cleared.', type: 'info' }); }}
                        className="btn-secondary text-xs py-2 px-4 text-[#EF9A9A] border border-[#EF9A9A]/30 hover:bg-[#EF9A9A]/10 cursor-pointer"
                      >
                        Clear Key
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* ── EMAIL NOTIFICATIONS & CONTROLS ── */}
            {activeSection === 'email' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div>
                    <h2 className="text-xl font-extrabold text-white tracking-tight mb-1">Email Notifications & Controls</h2>
                    <p className="text-xs text-[#94a3b8] leading-relaxed tracking-wide">
                      Configure transactional email preferences & schedule rules (Auto-saved on change)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs px-3.5 py-1.5 rounded-full bg-[#A5D6A7]/15 text-[#A5D6A7] border border-[#A5D6A7]/30 font-mono font-bold tracking-wider shadow-sm flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#A5D6A7] animate-pulse" />
                      ⚡ Auto-save Active
                    </span>
                  </div>
                </div>

                {/* Notification Controls Center */}
                <div
                  className="card relative overflow-hidden p-6 md:p-7 space-y-6"
                  style={{ boxShadow: '0 0 0 1px #27272B' }}
                >
                  {/* Master Switch */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#27272B]">
                    <div className="flex items-center gap-4">
                      <div className="w-11 h-11 rounded-2xl flex items-center justify-center bg-[#4FC3F7]/10 text-[#4FC3F7] border border-[#4FC3F7]/25 shadow-sm flex-shrink-0">
                        <Bell size={20} />
                      </div>
                      <div className="space-y-0.5">
                        <h3 className="text-base font-bold text-white tracking-tight">Master Email Notifications Switch</h3>
                        <p className="text-xs text-[#cbd5e1] leading-relaxed font-normal">Global control to pause or enable all email dispatches across channels</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 self-end sm:self-auto">
                      <button
                        type="button"
                        onClick={handleSendTestEmail}
                        disabled={sendingTestEmail}
                        className="btn-secondary text-xs py-2 px-3.5 flex items-center gap-1.5 font-semibold transition-all cursor-pointer"
                        style={{
                          background: 'rgba(79,195,247,0.12)',
                          color: '#4FC3F7',
                          border: '1px solid rgba(79,195,247,0.3)',
                        }}
                        title="Send connection verification email to test inbox"
                      >
                        {sendingTestEmail ? <Loader2 size={13} className="animate-spin" /> : <Send size={12} />}
                        <span>{sendingTestEmail ? 'Sending...' : 'Test Connection'}</span>
                      </button>
                      <Toggle
                        value={emailNotifs.masterEnabled}
                        onChange={(val) => updateEmailNotifs('masterEnabled', val)}
                      />
                    </div>
                  </div>

                  {/* Channel Controls (2-column layout utilizing right side space) */}
                  <div className="space-y-4 pt-1">
                    <span className="text-xs uppercase font-bold tracking-widest text-[#94a3b8] block">Notification Control Center</span>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Task Email Control */}
                      <div className={`flex flex-col justify-between p-5 rounded-2xl bg-[#000000] border border-[#27272B] gap-4 transition-all ${emailNotifs.masterEnabled ? 'hover:border-[#CE93D8]/40' : 'opacity-50 grayscale-[0.2]'}`}>
                        <div className="flex items-start gap-3.5">
                          <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-[#CE93D8]/10 text-[#CE93D8] flex-shrink-0 mt-0.5">
                            <CheckSquare size={18} />
                          </div>
                          <div className="space-y-1 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-white tracking-tight">Task & Kanban Alerts</span>
                              <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${emailNotifs.masterEnabled && emailNotifs.tasksEmail ? 'bg-[#A5D6A7]/15 text-[#A5D6A7] border border-[#A5D6A7]/30' : 'bg-[#27272B] text-[#94a3b8]'}`}>
                                {emailNotifs.masterEnabled && emailNotifs.tasksEmail ? 'Active' : 'Disabled'}
                              </span>
                            </div>
                            <p className="text-xs text-[#cbd5e1] leading-relaxed">Sends email notifications on task assignments, due dates, or status updates</p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-[#1e1e24]">
                          <button
                            type="button"
                            onClick={() => sendChannelTest('task', handleSendDummyTask)}
                            disabled={!emailNotifs.masterEnabled || !emailNotifs.tasksEmail || sendingChannel.task}
                            className="text-[11px] py-1.5 px-3 rounded-xl flex items-center gap-1.5 transition-all font-semibold cursor-pointer"
                            style={{
                              background: 'rgba(206,147,216,0.1)',
                              color: '#CE93D8',
                              border: '1px solid rgba(206,147,216,0.25)',
                              opacity: (!emailNotifs.masterEnabled || !emailNotifs.tasksEmail) ? 0.35 : 1,
                              cursor: (!emailNotifs.masterEnabled || !emailNotifs.tasksEmail) ? 'not-allowed' : 'pointer'
                            }}
                          >
                            {sendingChannel.task ? <Loader2 size={12} className="animate-spin" /> : <Send size={11} />}
                            <span>{sendingChannel.task ? 'Sending Alert...' : 'Send Test Alert'}</span>
                          </button>
                          <Toggle
                            value={emailNotifs.masterEnabled && emailNotifs.tasksEmail}
                            disabled={!emailNotifs.masterEnabled}
                            onChange={(val) => updateEmailNotifs('tasksEmail', val)}
                          />
                        </div>
                      </div>

                      {/* Calendar Email Control */}
                      <div className={`flex flex-col justify-between p-5 rounded-2xl bg-[#000000] border border-[#27272B] gap-4 transition-all ${emailNotifs.masterEnabled ? 'hover:border-[#4FC3F7]/40' : 'opacity-50 grayscale-[0.2]'}`}>
                        <div className="flex items-start gap-3.5">
                          <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-[#4FC3F7]/10 text-[#4FC3F7] flex-shrink-0 mt-0.5">
                            <Calendar size={18} />
                          </div>
                          <div className="space-y-1 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-white tracking-tight">Calendar Events Alerts</span>
                              <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${emailNotifs.masterEnabled && emailNotifs.calendarEmail ? 'bg-[#A5D6A7]/15 text-[#A5D6A7] border border-[#A5D6A7]/30' : 'bg-[#27272B] text-[#94a3b8]'}`}>
                                {emailNotifs.masterEnabled && emailNotifs.calendarEmail ? 'Active' : 'Disabled'}
                              </span>
                            </div>
                            <p className="text-xs text-[#cbd5e1] leading-relaxed">Sends email reminders for manual and AI-scheduled calendar events</p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-[#1e1e24]">
                          <button
                            type="button"
                            onClick={() => sendChannelTest('calendar', handleSendDummyCalendar)}
                            disabled={!emailNotifs.masterEnabled || !emailNotifs.calendarEmail || sendingChannel.calendar}
                            className="text-[11px] py-1.5 px-3 rounded-xl flex items-center gap-1.5 transition-all font-semibold cursor-pointer"
                            style={{
                              background: 'rgba(79,195,247,0.1)',
                              color: '#4FC3F7',
                              border: '1px solid rgba(79,195,247,0.25)',
                              opacity: (!emailNotifs.masterEnabled || !emailNotifs.calendarEmail) ? 0.35 : 1,
                              cursor: (!emailNotifs.masterEnabled || !emailNotifs.calendarEmail) ? 'not-allowed' : 'pointer'
                            }}
                          >
                            {sendingChannel.calendar ? <Loader2 size={12} className="animate-spin" /> : <Send size={11} />}
                            <span>{sendingChannel.calendar ? 'Sending Alert...' : 'Send Test Alert'}</span>
                          </button>
                          <Toggle
                            value={emailNotifs.masterEnabled && emailNotifs.calendarEmail}
                            disabled={!emailNotifs.masterEnabled}
                            onChange={(val) => updateEmailNotifs('calendarEmail', val)}
                          />
                        </div>
                      </div>

                      {/* AI Report Email Control */}
                      <div className={`flex flex-col justify-between p-5 rounded-2xl bg-[#000000] border border-[#27272B] gap-4 transition-all ${emailNotifs.masterEnabled ? 'hover:border-[#FFAB40]/40' : 'opacity-50 grayscale-[0.2]'}`}>
                        <div className="flex items-start gap-3.5">
                          <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-[#FFAB40]/10 text-[#FFAB40] flex-shrink-0 mt-0.5">
                            <Bot size={18} />
                          </div>
                          <div className="space-y-1 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-white tracking-tight">AI Insights & Reports</span>
                              <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${emailNotifs.masterEnabled && emailNotifs.aiReportEmail ? 'bg-[#A5D6A7]/15 text-[#A5D6A7] border border-[#A5D6A7]/30' : 'bg-[#27272B] text-[#94a3b8]'}`}>
                                {emailNotifs.masterEnabled && emailNotifs.aiReportEmail ? 'Active' : 'Disabled'}
                              </span>
                            </div>
                            <p className="text-xs text-[#cbd5e1] leading-relaxed">Sends GitHub repository commit summaries and AI analytics reports</p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-[#1e1e24]">
                          <button
                            type="button"
                            onClick={() => sendChannelTest('ai', handleSendDummyAIReport)}
                            disabled={!emailNotifs.masterEnabled || !emailNotifs.aiReportEmail || sendingChannel.ai}
                            className="text-[11px] py-1.5 px-3 rounded-xl flex items-center gap-1.5 transition-all font-semibold cursor-pointer"
                            style={{
                              background: 'rgba(255,171,64,0.1)',
                              color: '#FFAB40',
                              border: '1px solid rgba(255,171,64,0.25)',
                              opacity: (!emailNotifs.masterEnabled || !emailNotifs.aiReportEmail) ? 0.35 : 1,
                              cursor: (!emailNotifs.masterEnabled || !emailNotifs.aiReportEmail) ? 'not-allowed' : 'pointer'
                            }}
                          >
                            {sendingChannel.ai ? <Loader2 size={12} className="animate-spin" /> : <Send size={11} />}
                            <span>{sendingChannel.ai ? 'Sending Report...' : 'Send Test Report'}</span>
                          </button>
                          <Toggle
                            value={emailNotifs.masterEnabled && emailNotifs.aiReportEmail}
                            disabled={!emailNotifs.masterEnabled}
                            onChange={(val) => updateEmailNotifs('aiReportEmail', val)}
                          />
                        </div>
                      </div>

                      {/* Habit Reminder Control */}
                      <div className={`flex flex-col justify-between p-5 rounded-2xl bg-[#000000] border border-[#27272B] gap-4 transition-all ${emailNotifs.masterEnabled ? 'hover:border-[#A5D6A7]/40' : 'opacity-50 grayscale-[0.2]'}`}>
                        <div className="flex items-start gap-3.5">
                          <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-[#A5D6A7]/10 text-[#A5D6A7] flex-shrink-0 mt-0.5">
                            <Zap size={18} />
                          </div>
                          <div className="space-y-1 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-white tracking-tight">Habit Fill Reminders</span>
                              <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${emailNotifs.masterEnabled && emailNotifs.habitReminderEmail ? 'bg-[#A5D6A7]/15 text-[#A5D6A7] border border-[#A5D6A7]/30' : 'bg-[#27272B] text-[#94a3b8]'}`}>
                                {emailNotifs.masterEnabled && emailNotifs.habitReminderEmail ? 'Active' : 'Disabled'}
                              </span>
                            </div>
                            <p className="text-xs text-[#cbd5e1] leading-relaxed">Sends daily reminder emails to log and maintain active habit streaks</p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-[#1e1e24]">
                          <button
                            type="button"
                            onClick={() => sendChannelTest('habit', handleSendDummyHabit)}
                            disabled={!emailNotifs.masterEnabled || !emailNotifs.habitReminderEmail || sendingChannel.habit}
                            className="text-[11px] py-1.5 px-3 rounded-xl flex items-center gap-1.5 transition-all font-semibold cursor-pointer"
                            style={{
                              background: 'rgba(165,214,167,0.1)',
                              color: '#A5D6A7',
                              border: '1px solid rgba(165,214,167,0.25)',
                              opacity: (!emailNotifs.masterEnabled || !emailNotifs.habitReminderEmail) ? 0.35 : 1,
                              cursor: (!emailNotifs.masterEnabled || !emailNotifs.habitReminderEmail) ? 'not-allowed' : 'pointer'
                            }}
                          >
                            {sendingChannel.habit ? <Loader2 size={12} className="animate-spin" /> : <Send size={11} />}
                            <span>{sendingChannel.habit ? 'Sending Alert...' : 'Send Test Alert'}</span>
                          </button>
                          <Toggle
                            value={emailNotifs.masterEnabled && emailNotifs.habitReminderEmail}
                            disabled={!emailNotifs.masterEnabled}
                            onChange={(val) => updateEmailNotifs('habitReminderEmail', val)}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Category-Specific Reminder Frequency & Timing Controls */}
                <div className="card p-6 md:p-7 space-y-6" style={{ boxShadow: '0 0 0 1px #27272B' }}>
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-2xl flex items-center justify-center bg-[#4FC3F7]/10 text-[#4FC3F7] border border-[#4FC3F7]/25 shadow-sm flex-shrink-0">
                      <Clock size={20} />
                    </div>
                    <div className="space-y-0.5">
                      <h3 className="text-base font-bold text-white tracking-tight">Reminder Controls & Category Schedules</h3>
                      <p className="text-xs text-[#cbd5e1] leading-relaxed">Configure specific reminder timing and frequency (1, 2, or 3 times a day or lead days)</p>
                    </div>
                  </div>

                  <div className="space-y-6 pt-1">
                    {/* Target Email Input with Instant Verification Button */}
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-[#cbd5e1] uppercase tracking-wider block">Target Notification Email</label>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        <input
                          type="email"
                          value={emailNotifs.targetEmail || ''}
                          onChange={(e) => updateEmailNotifs('targetEmail', e.target.value)}
                          className="input text-sm font-medium flex-1 py-3 px-4 rounded-xl bg-[#161619] text-white tracking-wide border border-[#27272B] focus:border-[#4FC3F7] transition-all"
                          placeholder="sugan.nerd@gmail.com"
                        />
                        <button
                          type="button"
                          onClick={handleSendTestEmail}
                          disabled={sendingTestEmail}
                          className="btn-primary text-xs py-3 px-4 rounded-xl flex items-center justify-center gap-2 font-semibold whitespace-nowrap cursor-pointer transition-all shadow-md"
                          style={{
                            background: 'linear-gradient(135deg, #4FC3F7 0%, #0288D1 100%)',
                            color: '#000000',
                            boxShadow: '0 0 16px rgba(79,195,247,0.35)'
                          }}
                        >
                          {sendingTestEmail ? <Loader2 size={14} className="animate-spin" /> : <Send size={13} />}
                          <span>{sendingTestEmail ? 'Sending Test...' : 'Send Verification Email'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Habit Tracker Reminders Frequency */}
                      <div className="p-5 rounded-2xl bg-[#000000] border border-[#27272B] space-y-3">
                        <label className="text-sm font-bold text-white flex items-center gap-2 tracking-tight">
                          <Zap size={16} className="text-[#A5D6A7]" />
                          Habit Tracker Reminders
                        </label>
                        <p className="text-xs text-[#cbd5e1] leading-relaxed">How often to remind for logging daily habits</p>
                        <select
                          value={emailNotifs.habitReminderFreq || '1_a_day'}
                          onChange={(e) => updateEmailNotifs('habitReminderFreq', e.target.value)}
                          className="input text-xs font-medium w-full py-2.5 px-3.5 rounded-xl bg-[#161619] text-white tracking-wide border border-[#27272B] focus:border-[#4FC3F7] transition-all cursor-pointer"
                        >
                          <option value="1_a_day">1 time a day (Daily Evening)</option>
                          <option value="2_a_day">2 times a day (Morning & Evening)</option>
                          <option value="3_a_day">3 times a day (Morning, Midday & Night)</option>
                          <option value="every_2_days">Every 2 days</option>
                          <option value="every_3_days">Every 3 days</option>
                        </select>
                      </div>

                      {/* Task & Kanban Reminders Timing */}
                      <div className="p-5 rounded-2xl bg-[#000000] border border-[#27272B] space-y-3">
                        <label className="text-sm font-bold text-white flex items-center gap-2 tracking-tight">
                          <CheckSquare size={16} className="text-[#CE93D8]" />
                          Task Deadline Reminders
                        </label>
                        <p className="text-xs text-[#cbd5e1] leading-relaxed">When and how often to send task due reminders</p>
                        <select
                          value={emailNotifs.taskReminderFreq || '1_day_before'}
                          onChange={(e) => updateEmailNotifs('taskReminderFreq', e.target.value)}
                          className="input text-xs font-medium w-full py-2.5 px-3.5 rounded-xl bg-[#161619] text-white tracking-wide border border-[#27272B] focus:border-[#4FC3F7] transition-all cursor-pointer"
                        >
                          <option value="same_day">On due date (Same day)</option>
                          <option value="1_day_before">1 day before due date</option>
                          <option value="2_days_before">2 days before due date</option>
                          <option value="3_days_before">3 days before due date</option>
                          <option value="2_times_a_day">2 times a day (Morning & Evening)</option>
                          <option value="3_times_a_day">3 times a day (Morning, Midday & Evening)</option>
                        </select>
                      </div>

                      {/* Calendar Reminders Timing */}
                      <div className="p-5 rounded-2xl bg-[#000000] border border-[#27272B] space-y-3">
                        <label className="text-sm font-bold text-white flex items-center gap-2 tracking-tight">
                          <Calendar size={16} className="text-[#4FC3F7]" />
                          Calendar Event Lead Time
                        </label>
                        <p className="text-xs text-[#cbd5e1] leading-relaxed">Lead time before event start time</p>
                        <select
                          value={emailNotifs.calendarReminderTiming || '15_min'}
                          onChange={(e) => updateEmailNotifs('calendarReminderTiming', e.target.value)}
                          className="input text-xs font-medium w-full py-2.5 px-3.5 rounded-xl bg-[#161619] text-white tracking-wide border border-[#27272B] focus:border-[#4FC3F7] transition-all cursor-pointer"
                        >
                          <option value="at_time">At exact event start time</option>
                          <option value="15_min">15 minutes before</option>
                          <option value="30_min">30 minutes before</option>
                          <option value="1_hour">1 hour before</option>
                          <option value="1_day">1 day before</option>
                          <option value="2_days">2 days before</option>
                          <option value="3_days">3 days before</option>
                        </select>
                      </div>

                      {/* AI Analytics & Reports Frequency */}
                      <div className="p-5 rounded-2xl bg-[#000000] border border-[#27272B] space-y-3">
                        <label className="text-sm font-bold text-white flex items-center gap-2 tracking-tight">
                          <Bot size={16} className="text-[#FFAB40]" />
                          AI Analytics Report Schedule
                        </label>
                        <p className="text-xs text-[#cbd5e1] leading-relaxed">Automated report email schedule</p>
                        <select
                          value={emailNotifs.aiReportFreq || 'daily'}
                          onChange={(e) => updateEmailNotifs('aiReportFreq', e.target.value)}
                          className="input text-xs font-medium w-full py-2.5 px-3.5 rounded-xl bg-[#161619] text-white tracking-wide border border-[#27272B] focus:border-[#4FC3F7] transition-all cursor-pointer"
                        >
                          <option value="daily">1 time a day (Daily summary)</option>
                          <option value="2_times_a_day">2 times a day</option>
                          <option value="3_times_a_day">3 times a day</option>
                          <option value="every_2_days">Every 2 days</option>
                          <option value="every_3_days">Every 3 days</option>
                          <option value="weekly">Weekly summary</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}

          </div>
        </div>
      </div>

      {toast && (
        <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />
      )}
    </div>
  );
}
