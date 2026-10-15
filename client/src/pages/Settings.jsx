import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Palette, ChevronRight, Check, CheckCircle2, X, GitBranch, Lock, Mail, Send, Sparkles, KeyRound, Eye, EyeOff, ExternalLink, Bell, Calendar, CheckSquare, Clock, Zap, Bot, Loader2 } from 'lucide-react';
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
  { id: 'profile', icon: User, label: 'Profile', shortLabel: 'Profile', color: 'var(--color-accent-cyan)' },
  { id: 'appearance', icon: Palette, label: 'Appearance', shortLabel: 'Appearance', color: 'var(--color-accent-purple)' },
  { id: 'ai', icon: KeyRound, label: 'AI & OpenRouter Key', shortLabel: 'AI & Key', color: 'var(--color-accent-cyan)' },
  { id: 'email', icon: Mail, label: 'Email Notifications', shortLabel: 'Email Alerts', color: 'var(--color-accent-green)' },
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
  const [selectedAccent, setSelectedAccent] = useState(() => (typeof document !== 'undefined' ? document.documentElement.style.getPropertyValue('--user-accent')?.trim() : '') || '#FFFFFF');
  const [fontSize, setFontSize] = useState('medium');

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
  const [emailNotifs, setEmailNotifs] = useState({
    masterEnabled: true,
    tasksEmail: true,
    calendarEmail: true,
    habitReminderEmail: true,
    targetEmail: '',
    taskReminderFreq: '1_day_before',
    habitReminderFreq: '1_a_day',
    calendarLeadTimeShort: '15_min',
    calendarLeadTimeDays: '1_day',
    calendarReminderTiming: '15_min'
  });

  const updateEmailNotifs = (keyOrObj, value) => {
    setEmailNotifs(prev => {
      let updated;
      if (typeof keyOrObj === 'string') {
        updated = { ...prev, [keyOrObj]: value };
      } else {
        updated = { ...prev, ...keyOrObj };
      }

      store.apiPost('/api/settings', {
        emailNotifications: updated
      }).catch(err => console.warn('Auto-save email settings DB error:', err.message));

      showToast('Notification controls auto-saved!', 'success');
      return updated;
    });
  };

  // Brevo email test state
  const [testEmailAddress, setTestEmailAddress] = useState(() => emailNotifs.targetEmail || '');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [sendingChannel, setSendingChannel] = useState({});

  const getRecipientEmail = () => (emailNotifs.targetEmail || ghProfile?.email || testEmailAddress || '').trim();

  const sendChannelTest = async (channelKey, handlerFn) => {
    setSendingChannel((p) => ({ ...p, [channelKey]: true }));
    try {
      await handlerFn();
    } finally {
      setSendingChannel((p) => ({ ...p, [channelKey]: false }));
    }
  };

  const handleSendTestEmail = async () => {
    const recipient = getRecipientEmail();
    if (!recipient) {
      setToast({ msg: 'Please enter or connect a recipient email address first.', type: 'error' });
      return;
    }
    setSendingTestEmail(true);
    try {
      const res = await store.apiPost('/api/email/send-test', {
        recipientEmail: recipient
      });
      if (res?.success) {
        setToast({ msg: `Connection verified! Test email sent to ${recipient}`, type: 'success' });
      } else {
        setToast({ msg: res?.error || 'Failed to send test email', type: 'error' });
      }
    } catch (err) {
      console.error('Test email error:', err);
      const errMsg = err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Failed to trigger Brevo email service.';
      setToast({ msg: errMsg, type: 'error' });
    } finally {
      setSendingTestEmail(false);
    }
  };

  const handleSendDummyCalendar = async () => {
    const recipient = getRecipientEmail();
    if (!recipient) {
      setToast({ msg: 'Please enter or connect a recipient email address first.', type: 'error' });
      return;
    }
    try {
      const res = await store.apiPost('/api/email/send-dummy-calendar', {
        recipientEmail: recipient,
        leadTimeShort: emailNotifs.calendarLeadTimeShort || emailNotifs.calendarReminderTiming || '15_min',
        leadTimeDays: emailNotifs.calendarLeadTimeDays || '1_day'
      });
      if (res?.success) {
        setToast({ msg: `Calendar alert test email sent to ${recipient}!`, type: 'success' });
      } else {
        setToast({ msg: res?.error || 'Failed to send calendar test email', type: 'error' });
      }
    } catch (err) {
      const errMsg = err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Failed to send calendar email';
      setToast({ msg: errMsg, type: 'error' });
    }
  };

  const handleSendDummyTask = async () => {
    const recipient = getRecipientEmail();
    if (!recipient) {
      setToast({ msg: 'Please enter or connect a recipient email address first.', type: 'error' });
      return;
    }
    try {
      const res = await store.apiPost('/api/email/send-dummy-task', { recipientEmail: recipient });
      if (res?.success) {
        setToast({ msg: `Task deadline alert test email sent to ${recipient}!`, type: 'success' });
      } else {
        setToast({ msg: res?.error || 'Failed to send task test email', type: 'error' });
      }
    } catch (err) {
      const errMsg = err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Failed to send task email';
      setToast({ msg: errMsg, type: 'error' });
    }
  };

  const handleSendDummyHabit = async () => {
    const recipient = getRecipientEmail();
    if (!recipient) {
      setToast({ msg: 'Please enter or connect a recipient email address first.', type: 'error' });
      return;
    }
    try {
      const res = await store.apiPost('/api/email/send-habit-reminder', { recipientEmail: recipient });
      if (res?.success) {
        setToast({ msg: `Habit fill reminder test email sent to ${recipient}!`, type: 'success' });
      } else {
        setToast({ msg: res?.error || 'Failed to send habit test email', type: 'error' });
      }
    } catch (err) {
      const errMsg = err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Failed to send habit reminder email';
      setToast({ msg: errMsg, type: 'error' });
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
      const finalAccent = res.accent || '#FFFFFF';
      const finalFontSize = res.font_size || 'medium';

      setSelectedAccent(finalAccent);
      setFontSize(finalFontSize);

      applyThemeSettings({ accent: finalAccent, fontSize: finalFontSize });

      if (res.email_notifications) {
        setEmailNotifs(prev => ({
          ...prev,
          ...res.email_notifications,
          targetEmail: res.email_notifications.targetEmail || prev.targetEmail || settingsData.profile?.email || ''
        }));
        if (res.email_notifications.targetEmail) {
          setTestEmailAddress(res.email_notifications.targetEmail);
        }
      } else if (settingsData.profile?.email) {
        setEmailNotifs(prev => ({
          ...prev,
          targetEmail: prev.targetEmail || settingsData.profile.email
        }));
      }
    } else if (settingsData.profile?.email) {
      setEmailNotifs(prev => ({
        ...prev,
        targetEmail: prev.targetEmail || settingsData.profile.email
      }));
    }
  }, [settingsData]);

  const handleAccentChange = (newAccent) => {
    setSelectedAccent(newAccent);
    window.dispatchEvent(new CustomEvent('devflow_theme_change', { detail: { accent: newAccent } }));
    applyThemeSettings({ accent: newAccent, fontSize });
    invalidateCache('settings', userId);
    store.apiPost('/api/settings', { theme: 'dark', accent: newAccent, fontSize, reduceMotion: false }).catch(() => {});
  };

  const handleFontSizeChange = (newSize) => {
    setFontSize(newSize);
    applyThemeSettings({ accent: selectedAccent, fontSize: newSize });
    invalidateCache('settings', userId);
    store.apiPost('/api/settings', { theme: 'dark', accent: selectedAccent, fontSize: newSize, reduceMotion: false }).catch(() => {});
  };

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleSave = async () => {
    if (activeSection === 'profile') {
      showToast('Profile saved successfully!');
    } else if (activeSection === 'email') {
      invalidateCache('settings', userId);
      try {
        await store.apiPost('/api/settings', {
          emailNotifications: emailNotifs
        });
      } catch (e) {
        console.warn('Could not sync email settings to server:', e);
      }
      showToast('Email preferences saved!');
    } else if (activeSection === 'appearance') {
      applyThemeSettings({ accent: selectedAccent, fontSize: fontSize });
      invalidateCache('settings', userId);
      try {
        await store.apiPost('/api/settings', {
          theme: 'dark',
          accent: selectedAccent,
          fontSize: fontSize,
          reduceMotion: false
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
        {/* Enhanced Left Nav Sidebar on Desktop / Sleek Scrollable Tab Strip on Mobile */}
        <div
          className="w-full md:w-64 flex-shrink-0 p-2 sm:p-3 md:p-4 flex md:flex-col gap-1.5 sm:gap-2 overflow-x-auto md:overflow-y-auto no-scrollbar bg-[#050507]"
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
                className={`flex-shrink-0 md:w-full text-left flex items-center gap-2 sm:gap-3 px-3 sm:px-3.5 py-2 sm:py-2.5 md:py-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 group relative cursor-pointer ${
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
                    className="hidden md:block absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full"
                    style={{ background: s.color }}
                  />
                )}
                <div
                  className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center transition-colors flex-shrink-0 ${
                    active ? 'bg-[#000000]/40' : 'bg-transparent group-hover:bg-white/5'
                  }`}
                  style={{ color: active ? s.color : '#94a3b8' }}
                >
                  <Icon size={15} />
                </div>
                <span className="whitespace-nowrap">
                  <span className="md:hidden">{s.shortLabel}</span>
                  <span className="hidden md:inline">{s.label}</span>
                </span>
                {active && (
                  <ChevronRight size={14} className="hidden md:block ml-auto opacity-70 flex-shrink-0" style={{ color: s.color }} />
                )}
              </button>
            );
          })}
        </div>

        {/* Main content */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 lg:p-8">
          <div className="max-w-4xl w-full space-y-6 pb-12 sm:pb-6">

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
                  className="card p-4 sm:p-6"
                  style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(79,195,247,0.15)' }}
                >
                  <div className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, var(--color-cyan), transparent)' }} />

                  {/* Avatar + name banner */}
                  <div className="flex items-center gap-3.5 sm:gap-4 mb-5 sm:mb-6">
                    {ghProfile?.avatar ? (
                      <img
                        src={ghProfile.avatar}
                        alt={ghProfile.name}
                        className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover flex-shrink-0"
                        style={{ border: '2px solid rgba(79,195,247,0.3)' }}
                      />
                    ) : (
                      <div
                        className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center text-xl font-bold flex-shrink-0"
                        style={{ background: 'linear-gradient(135deg, var(--color-cyan), #CE93D8)', color: '#0D0D0F' }}
                      >
                        {ghProfile?.name?.[0]?.toUpperCase() || ghProfile?.username?.[0]?.toUpperCase() || '?'}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{ghProfile?.name || '—'}</p>
                      <p className="text-xs truncate" style={{ color: '#64748b' }}>{ghProfile?.email || '—'}</p>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <GitBranch size={11} style={{ color: 'var(--color-cyan)' }} />
                        <span className="text-[11px] truncate" style={{ color: 'var(--color-cyan)' }}>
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
                        className="flex items-start justify-between py-3 px-1 gap-3"
                        style={{ borderBottom: '1px solid #1e1e22' }}
                      >
                        <span className="text-xs font-medium min-w-[85px] sm:min-w-[120px] flex-shrink-0" style={{ color: '#64748b' }}>{label}</span>
                        <span className="text-xs text-right truncate break-all sm:break-normal" style={{ color: value ? '#e2e8f0' : '#3f3f46' }}>
                          {value || 'Not provided'}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-6 sm:mt-8 pt-5 sm:pt-6 border-t border-[#27272B] flex justify-end">
                    <button
                      onClick={() => supabase.auth.signOut()}
                      className="btn-primary text-xs px-4 py-2.5 w-full sm:w-auto"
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

                {/* Accent Color */}
                <div
                  className="card"
                  style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(206,147,216,0.15)' }}
                >
                  <div
                    className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, #CE93D8, transparent)' }}
                  />
                  <h3 className="text-sm font-semibold text-white mb-4">Accent Color</h3>
                  <div className="flex items-center gap-4 flex-wrap">
                    {accentColors.map((c) => (
                      <button
                        key={c.value}
                        onClick={() => handleAccentChange(c.value)}
                        className="relative w-9 h-9 rounded-full transition-all hover:scale-110 cursor-pointer"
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
                        className="flex flex-col items-center gap-2 p-3 rounded-xl transition-all capitalize cursor-pointer"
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
                  className="card relative overflow-hidden p-4 sm:p-6"
                  style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(79,195,247,0.2)' }}
                >
                  <div
                    className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, #4FC3F7, transparent)' }}
                  />
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 sm:mb-6">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#4FC3F7]/10 border border-[#4FC3F7]/30 text-[#4FC3F7] flex-shrink-0">
                        <KeyRound size={20} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-white truncate">OpenRouter API Key</h3>
                        <p className="text-xs text-[#64748b] truncate">
                          {openrouterKey ? 'API Key configured & ready for AI requests' : 'No key set — AI features will prompt for key'}
                        </p>
                      </div>
                    </div>
                    <span className={`self-start sm:self-auto px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${openrouterKey ? 'border-[#A5D6A7]/30 bg-[#A5D6A7]/10 text-[#A5D6A7]' : 'border-[#FFAB40]/30 bg-[#FFAB40]/10 text-[#FFAB40]'}`}>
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

                  <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
                    <button
                      onClick={handleSaveOpenrouterKey}
                      disabled={savingKey}
                      className="btn-primary text-xs py-2.5 px-4 cursor-pointer w-full sm:w-auto"
                      style={{ background: '#4FC3F7', color: '#000' }}
                    >
                      {savingKey ? (
                        <span className="flex items-center justify-center gap-1.5">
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
                        className="btn-secondary text-xs py-2.5 px-4 text-[#EF9A9A] border border-[#EF9A9A]/30 hover:bg-[#EF9A9A]/10 cursor-pointer w-full sm:w-auto"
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
                  className="card relative overflow-hidden p-4 sm:p-6 md:p-7 space-y-5 sm:space-y-6"
                  style={{ boxShadow: '0 0 0 1px #27272B' }}
                >
                  {/* Master Switch */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 sm:pb-6 border-b border-[#27272B]">
                    <div className="flex items-center gap-3.5 sm:gap-4">
                      <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center bg-[#4FC3F7]/10 text-[#4FC3F7] border border-[#4FC3F7]/25 shadow-sm flex-shrink-0">
                        <Bell size={20} />
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <h3 className="text-sm sm:text-base font-bold text-white tracking-tight">Master Email Notifications Switch</h3>
                        <p className="text-xs text-[#cbd5e1] leading-relaxed font-normal">Global control to pause or enable all email dispatches across channels</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-start gap-3 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={handleSendTestEmail}
                        disabled={sendingTestEmail}
                        className="btn-secondary text-xs py-2 px-3.5 flex-1 sm:flex-none flex items-center justify-center gap-1.5 font-semibold transition-all cursor-pointer"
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

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                <div className="card p-4 sm:p-6 md:p-7 space-y-5 sm:space-y-6" style={{ boxShadow: '0 0 0 1px #27272B' }}>
                  <div className="flex items-center gap-3.5 sm:gap-4">
                    <div className="w-10 h-10 rounded-2xl flex items-center justify-center bg-[#4FC3F7]/10 text-[#4FC3F7] border border-[#4FC3F7]/25 shadow-sm flex-shrink-0">
                      <Clock size={20} />
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-white tracking-tight">Reminder Controls & Category Schedules</h3>
                      <p className="text-xs text-[#cbd5e1] leading-relaxed">Configure specific reminder timing and frequency (1, 2, or 3 times a day or lead days)</p>
                    </div>
                  </div>

                  <div className="space-y-5 sm:space-y-6 pt-1">
                    {/* Notification Destination Email Input & Verification */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-[#000000] border border-[#27272B] space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3.5">
                          <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#161619] border border-[#27272B] text-[#4FC3F7] flex-shrink-0">
                            <Mail size={18} />
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-white tracking-tight">Notification Destination Email</span>
                              {ghProfile?.email && (emailNotifs.targetEmail === ghProfile.email || !emailNotifs.targetEmail) ? (
                                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-semibold bg-[#A5D6A7]/15 text-[#A5D6A7] border border-[#A5D6A7]/30">
                                  <CheckCircle2 size={10} /> Synced from GitHub
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-semibold bg-[#4FC3F7]/15 text-[#4FC3F7] border border-[#4FC3F7]/30">
                                  Custom Delivery Address
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#cbd5e1] leading-relaxed">
                              Transaction emails, reminders, and alerts will be delivered to this inbox
                            </p>
                          </div>
                        </div>

                        {ghProfile?.email && emailNotifs.targetEmail && emailNotifs.targetEmail !== ghProfile.email && (
                          <button
                            type="button"
                            onClick={() => updateEmailNotifs('targetEmail', ghProfile.email)}
                            className="text-xs text-[#4FC3F7] hover:underline self-start sm:self-auto font-medium cursor-pointer"
                          >
                            Reset to GitHub Email ({ghProfile.email})
                          </button>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        <div className="relative flex-1 w-full">
                          <input
                            type="email"
                            value={emailNotifs.targetEmail !== undefined ? emailNotifs.targetEmail : (ghProfile?.email || '')}
                            onChange={(e) => updateEmailNotifs('targetEmail', e.target.value)}
                            placeholder={ghProfile?.email || 'Enter notification email'}
                            className="input w-full font-mono text-xs py-2.5 px-3.5 bg-[#161619] text-white rounded-xl border border-[#27272B] focus:border-[#4FC3F7]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleSendTestEmail}
                          disabled={sendingTestEmail}
                          className="btn-primary w-full sm:w-auto text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 font-semibold whitespace-nowrap cursor-pointer transition-all shadow-md flex-shrink-0"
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
                      <div className="p-4 sm:p-5 rounded-2xl bg-[#000000] border border-[#27272B] space-y-3">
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

                      {/* Calendar Reminders - Short-Term Alert (5 min to 12 hrs) */}
                      <div className="p-5 rounded-2xl bg-[#000000] border border-[#27272B] space-y-3 hover:border-[#4FC3F7]/30 transition-all">
                        <label className="text-sm font-bold text-white flex items-center justify-between tracking-tight">
                          <span className="flex items-center gap-2">
                            <Clock size={16} className="text-[#4FC3F7]" />
                            Calendar Lead Time (Short-Term)
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-[#4FC3F7]/15 text-[#4FC3F7] border border-[#4FC3F7]/30">
                            5 min – 12 hrs
                          </span>
                        </label>
                        <p className="text-xs text-[#cbd5e1] leading-relaxed">Alert time shortly before event starts</p>
                        <select
                          value={emailNotifs.calendarLeadTimeShort || emailNotifs.calendarReminderTiming || '15_min'}
                          onChange={(e) => {
                            updateEmailNotifs({
                              calendarLeadTimeShort: e.target.value,
                              calendarReminderTiming: e.target.value
                            });
                          }}
                          className="input text-xs font-medium w-full py-2.5 px-3.5 rounded-xl bg-[#161619] text-white tracking-wide border border-[#27272B] focus:border-[#4FC3F7] transition-all cursor-pointer"
                        >
                          <option value="5_min">5 minutes before</option>
                          <option value="10_min">10 minutes before</option>
                          <option value="15_min">15 minutes before (Default)</option>
                          <option value="30_min">30 minutes before</option>
                          <option value="45_min">45 minutes before</option>
                          <option value="1_hour">1 hour before</option>
                          <option value="2_hours">2 hours before</option>
                          <option value="3_hours">3 hours before</option>
                          <option value="6_hours">6 hours before</option>
                          <option value="12_hours">12 hours before</option>
                          <option value="disabled">None (Disabled)</option>
                        </select>
                      </div>

                      {/* Calendar Reminders - Advance Notice (1 to 7 days) */}
                      <div className="p-5 rounded-2xl bg-[#000000] border border-[#27272B] space-y-3 hover:border-[#4FC3F7]/30 transition-all">
                        <label className="text-sm font-bold text-white flex items-center justify-between tracking-tight">
                          <span className="flex items-center gap-2">
                            <Calendar size={16} className="text-[#4FC3F7]" />
                            Calendar Lead Time (Advance Notice)
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-[#A5D6A7]/15 text-[#A5D6A7] border border-[#A5D6A7]/30">
                            1 – 7 days
                          </span>
                        </label>
                        <p className="text-xs text-[#cbd5e1] leading-relaxed">Advance notice days before event date</p>
                        <select
                          value={emailNotifs.calendarLeadTimeDays || '1_day'}
                          onChange={(e) => updateEmailNotifs('calendarLeadTimeDays', e.target.value)}
                          className="input text-xs font-medium w-full py-2.5 px-3.5 rounded-xl bg-[#161619] text-white tracking-wide border border-[#27272B] focus:border-[#4FC3F7] transition-all cursor-pointer"
                        >
                          <option value="1_day">1 day before event</option>
                          <option value="2_days">2 days before event</option>
                          <option value="3_days">3 days before event</option>
                          <option value="4_days">4 days before event</option>
                          <option value="5_days">5 days before event</option>
                          <option value="6_days">6 days before event</option>
                          <option value="7_days">7 days (1 week) before event</option>
                          <option value="disabled">None (Disabled)</option>
                        </select>
                      </div>
                    </div>

                    {/* Multi-tier Reminder Notification Info Bar */}
                    <div className="p-3.5 rounded-xl bg-[#161619] border border-[#27272B] flex items-center gap-2.5 text-xs text-[#cbd5e1]">
                      <span className="w-2 h-2 rounded-full bg-[#4FC3F7] flex-shrink-0 animate-pulse"></span>
                      <span>
                        <strong className="text-white">Dual-tier Calendar Alerts:</strong> You will receive both the advance notice (1–7 days) and the final prompt reminder (5 min–12 hrs) at their respective scheduled times.
                      </span>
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
