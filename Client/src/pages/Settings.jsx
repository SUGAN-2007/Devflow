import { useState, useEffect } from 'react';
import { User, Palette, Shield, ChevronRight, Check, Moon, Sun, CheckCircle2, X, Eye, EyeOff, GitBranch, Lock } from 'lucide-react';
import TopBar from '../components/TopBar';
import { supabase } from '../supabase';

const accentColors = [
  { name: 'Cyan', value: '#4FC3F7' },
  { name: 'Green', value: '#A5D6A7' },
  { name: 'Orange', value: '#FFAB40' },
  { name: 'Pink', value: '#EF9A9A' },
  { name: 'Purple', value: '#CE93D8' },
];

const sections = [
  { id: 'profile', icon: User, label: 'Profile', color: '#4FC3F7' },
  { id: 'appearance', icon: Palette, label: 'Appearance', color: '#CE93D8' },
  { id: 'security', icon: Shield, label: 'Security', color: '#EF9A9A' },
];

function Toggle({ value, onChange }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className="relative w-10 h-5 rounded-full transition-all duration-200 flex-shrink-0"
      style={{
        background: value ? '#4FC3F7' : '#27272B',
        boxShadow: value ? '0 0 8px rgba(79,195,247,0.4)' : undefined,
      }}
    >
      <span
        className="absolute top-0.5 w-4 h-4 rounded-full transition-all duration-200"
        style={{ background: value ? '#0D0D0F' : '#94a3b8', left: value ? 22 : 2 }}
      />
    </button>
  );
}

function Toast({ message, type = 'success', onClose }) {
  const color = type === 'error' ? '#EF9A9A' : '#A5D6A7';
  return (
    <div
      className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-white"
      style={{
        background: '#161619',
        border: `1px solid ${color}40`,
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

function PasswordInput({ placeholder, value, onChange }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        className="input pr-10"
        type={show ? 'text' : 'password'}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        className="absolute right-3 top-1/2 -translate-y-1/2"
        style={{ color: '#64748b' }}
      >
        {show ? <EyeOff size={14} /> : <Eye size={14} />}
      </button>
    </div>
  );
}

export default function Settings() {
  const [activeSection, setActiveSection] = useState('profile');
  const [toast, setToast] = useState(null);

  // GitHub profile from session — read-only
  const [ghProfile, setGhProfile] = useState(null);
  const [profileErrors] = useState({});

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) return;
      const meta = session.user?.user_metadata || {};
      setGhProfile({
        name: meta.full_name || meta.name || meta.user_name || '',
        username: meta.user_name || meta.preferred_username || '',
        email: session.user?.email || meta.email || '',
        avatar: meta.avatar_url || '',
        bio: meta.bio || '',
        location: meta.location || '',
        provider: session.user?.app_metadata?.provider || 'github',
      });
    });
  }, []);

  // Appearance state
  const [selectedAccent, setSelectedAccent] = useState('#4FC3F7');
  const [theme, setTheme] = useState('dark');
  const [reduceMotion, setReduceMotion] = useState(false);
  const [fontSize, setFontSize] = useState('medium');

  // Security state
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const [twoFactor, setTwoFactor] = useState(false);
  const [sessionTimeout, setSessionTimeout] = useState('30');

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const validateProfile = () => {
    const errs = {};
    if (!profile.firstName.trim()) errs.firstName = 'First name is required';
    if (!profile.email.trim()) errs.email = 'Email is required';
    else if (!/\S+@\S+\.\S+/.test(profile.email)) errs.email = 'Invalid email address';
    setProfileErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validateSecurity = () => {
    if (passwords.next || passwords.confirm || passwords.current) {
      if (!passwords.current) { showToast('Enter your current password', 'error'); return false; }
      if (passwords.next.length < 8) { showToast('New password must be at least 8 characters', 'error'); return false; }
      if (passwords.next !== passwords.confirm) { showToast('Passwords do not match', 'error'); return false; }
    }
    return true;
  };

  const handleSave = () => {
    if (activeSection === 'profile') {
      if (!validateProfile()) { showToast('Please fix the errors above', 'error'); return; }
      showToast('Profile saved successfully!');
    } else if (activeSection === 'security') {
      if (!validateSecurity()) return;
      setPasswords({ current: '', next: '', confirm: '' });
      showToast('Security settings updated!');
    } else {
      showToast('Appearance settings saved!');
    }
  };

  const passwordStrength = (pw) => {
    if (!pw) return null;
    let score = 0;
    if (pw.length >= 8) score++;
    if (/[A-Z]/.test(pw)) score++;
    if (/[0-9]/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    if (score <= 1) return { label: 'Weak', color: '#EF9A9A', width: '25%' };
    if (score === 2) return { label: 'Fair', color: '#FFAB40', width: '50%' };
    if (score === 3) return { label: 'Good', color: '#4FC3F7', width: '75%' };
    return { label: 'Strong', color: '#A5D6A7', width: '100%' };
  };

  const strength = passwordStrength(passwords.next);

  return (
    <div className="flex flex-col h-full">
      <TopBar
        title="Settings"
        subtitle="Manage your account and preferences"
        actions={
          activeSection !== 'profile' ? (
            <button className="btn-primary" onClick={handleSave}>
              Save Changes
            </button>
          ) : null
        }
      />

      <div className="flex flex-1 overflow-hidden">
        {/* Left nav */}
        <div
          className="w-52 flex-shrink-0 p-4 space-y-0.5 overflow-y-auto"
          style={{ borderRight: '1px solid #27272B' }}
        >
          {sections.map((s) => {
            const Icon = s.icon;
            const active = activeSection === s.id;
            return (
              <button
                key={s.id}
                onClick={() => setActiveSection(s.id)}
                className="w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150"
                style={
                  active
                    ? { background: `${s.color}12`, color: s.color, border: `1px solid ${s.color}25` }
                    : { color: '#94a3b8', border: '1px solid transparent' }
                }
              >
                <Icon size={15} />
                {s.label}
                {active && <ChevronRight size={12} className="ml-auto opacity-60" />}
              </button>
            );
          })}
        </div>

        {/* Main content */}
        <div className="flex-1 overflow-y-auto p-8">
          <div className="max-w-xl space-y-6">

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
                    style={{ background: 'linear-gradient(90deg, transparent, #4FC3F7, transparent)' }} />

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
                        style={{ background: 'linear-gradient(135deg, #4FC3F7, #CE93D8)', color: '#0D0D0F' }}
                      >
                        {ghProfile?.name?.[0]?.toUpperCase() || ghProfile?.username?.[0]?.toUpperCase() || '?'}
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-semibold text-white">{ghProfile?.name || '—'}</p>
                      <p className="text-xs" style={{ color: '#64748b' }}>{ghProfile?.email || '—'}</p>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <GitBranch size={11} style={{ color: '#4FC3F7' }} />
                        <span className="text-[11px]" style={{ color: '#4FC3F7' }}>
                          github.com/{ghProfile?.username || '—'}
                        </span>
                      </div>
                    </div>
                    <div className="ml-auto flex items-center gap-1.5 px-2.5 py-1 rounded-full"
                      style={{ background: 'rgba(79,195,247,0.08)', border: '1px solid rgba(79,195,247,0.2)' }}>
                      <Lock size={10} style={{ color: '#4FC3F7' }} />
                      <span className="text-[10px] font-medium" style={{ color: '#4FC3F7' }}>GitHub Synced</span>
                    </div>
                  </div>

                  {/* Read-only info rows */}
                  <div className="space-y-3">
                    {[
                      { label: 'Full Name', value: ghProfile?.name },
                      { label: 'Username', value: ghProfile?.username ? `@${ghProfile.username}` : undefined },
                      { label: 'Email', value: ghProfile?.email },
                      { label: 'Bio', value: ghProfile?.bio },
                      { label: 'Location', value: ghProfile?.location },
                      { label: 'Connected via', value: ghProfile?.provider ? ghProfile.provider.charAt(0).toUpperCase() + ghProfile.provider.slice(1) : undefined },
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

                  <p className="text-[11px] mt-5" style={{ color: '#3f3f46' }}>
                    To update this information, visit your{' '}
                    <a href="https://github.com/settings/profile" target="_blank" rel="noreferrer"
                      className="underline hover:text-[#4FC3F7] transition-colors" style={{ color: '#475569' }}>
                      GitHub profile settings
                    </a>.
                  </p>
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
                          onClick={() => setTheme(label.toLowerCase())}
                          className="flex items-center gap-3 p-4 rounded-xl transition-all"
                          style={
                            active
                              ? { background: 'rgba(79,195,247,0.08)', border: '1px solid rgba(79,195,247,0.3)' }
                              : { background: 'rgba(255,255,255,0.02)', border: '1px solid #27272B' }
                          }
                        >
                          <Icon size={16} style={{ color: active ? '#4FC3F7' : '#94a3b8' }} />
                          <span className="text-sm font-medium" style={{ color: active ? '#4FC3F7' : '#94a3b8' }}>
                            {label}
                          </span>
                          {active && (
                            <div
                              className="w-4 h-4 rounded-full flex items-center justify-center ml-auto"
                              style={{ background: '#4FC3F7' }}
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
                        onClick={() => setSelectedAccent(c.value)}
                        className="relative w-9 h-9 rounded-full transition-all hover:scale-110"
                        style={{
                          background: c.value,
                          boxShadow:
                            selectedAccent === c.value
                              ? `0 0 0 2px #0D0D0F, 0 0 0 4px ${c.value}`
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
                    Selected: <span style={{ color: selectedAccent }}>{accentColors.find((c) => c.value === selectedAccent)?.name}</span>
                  </p>
                </div>

                {/* Font size */}
                <div className="card" style={{ boxShadow: '0 0 0 1px #27272B' }}>
                  <h3 className="text-sm font-semibold text-white mb-4">Font Size</h3>
                  <div className="grid grid-cols-3 gap-3">
                    {['small', 'medium', 'large'].map((size) => (
                      <button
                        key={size}
                        onClick={() => setFontSize(size)}
                        className="flex flex-col items-center gap-2 p-3 rounded-xl transition-all capitalize"
                        style={
                          fontSize === size
                            ? { background: 'rgba(79,195,247,0.08)', border: '1px solid rgba(79,195,247,0.3)', color: '#4FC3F7' }
                            : { background: 'rgba(255,255,255,0.02)', border: '1px solid #27272B', color: '#94a3b8' }
                        }
                      >
                        <span style={{ fontSize: size === 'small' ? 11 : size === 'large' ? 17 : 14, fontWeight: 600 }}>Aa</span>
                        <span className="text-[10px]">{size}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Reduce motion */}
                <div className="card" style={{ boxShadow: '0 0 0 1px #27272B' }}>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-white">Reduce motion</p>
                      <p className="text-xs mt-0.5" style={{ color: '#64748b' }}>
                        Minimize animations and transitions
                      </p>
                    </div>
                    <Toggle value={reduceMotion} onChange={setReduceMotion} />
                  </div>
                </div>
              </>
            )}

            {/* ── SECURITY ── */}
            {activeSection === 'security' && (
              <>
                <div>
                  <h2 className="text-base font-semibold text-white mb-1">Security</h2>
                  <p className="text-sm" style={{ color: '#64748b' }}>
                    Protect your account
                  </p>
                </div>

                {/* Change password */}
                <div
                  className="card"
                  style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(239,154,154,0.15)' }}
                >
                  <div
                    className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, #EF9A9A, transparent)' }}
                  />
                  <h3 className="text-sm font-semibold text-white mb-4">Change Password</h3>
                  <div className="space-y-4">
                    <div>
                      <label className="label">Current password</label>
                      <PasswordInput
                        placeholder="Enter current password"
                        value={passwords.current}
                        onChange={(e) => setPasswords((p) => ({ ...p, current: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="label">New password</label>
                      <PasswordInput
                        placeholder="At least 8 characters"
                        value={passwords.next}
                        onChange={(e) => setPasswords((p) => ({ ...p, next: e.target.value }))}
                      />
                      {strength && (
                        <div className="mt-2 space-y-1">
                          <div className="h-1 rounded-full overflow-hidden" style={{ background: '#27272B' }}>
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{ width: strength.width, background: strength.color }}
                            />
                          </div>
                          <p className="text-[11px]" style={{ color: strength.color }}>
                            {strength.label} password
                          </p>
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="label">Confirm new password</label>
                      <PasswordInput
                        placeholder="Re-enter new password"
                        value={passwords.confirm}
                        onChange={(e) => setPasswords((p) => ({ ...p, confirm: e.target.value }))}
                      />
                      {passwords.confirm && passwords.next && passwords.confirm !== passwords.next && (
                        <p className="text-[11px] mt-1" style={{ color: '#EF9A9A' }}>
                          Passwords do not match
                        </p>
                      )}
                      {passwords.confirm && passwords.next && passwords.confirm === passwords.next && (
                        <p className="text-[11px] mt-1" style={{ color: '#A5D6A7' }}>
                          ✓ Passwords match
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* 2FA */}
                <div className="card" style={{ boxShadow: '0 0 0 1px #27272B' }}>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-white">Two-factor authentication</p>
                      <p className="text-xs mt-0.5" style={{ color: '#64748b' }}>
                        Add an extra layer of security with an authenticator app
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {twoFactor && (
                        <span
                          className="text-[10px] px-2 py-0.5 rounded-full font-medium"
                          style={{ background: 'rgba(165,214,167,0.1)', color: '#A5D6A7', border: '1px solid rgba(165,214,167,0.2)' }}
                        >
                          Enabled
                        </span>
                      )}
                      <Toggle value={twoFactor} onChange={setTwoFactor} />
                    </div>
                  </div>
                  {twoFactor && (
                    <div
                      className="mt-4 p-3 rounded-lg text-xs"
                      style={{ background: 'rgba(165,214,167,0.06)', border: '1px solid rgba(165,214,167,0.15)', color: '#94a3b8' }}
                    >
                      ✓ Two-factor authentication is active. Use your authenticator app to generate codes when signing in.
                    </div>
                  )}
                </div>

                {/* Session timeout */}
                <div className="card" style={{ boxShadow: '0 0 0 1px #27272B' }}>
                  <h3 className="text-sm font-semibold text-white mb-4">Session Timeout</h3>
                  <label className="label">Auto-logout after</label>
                  <select
                    className="input select"
                    value={sessionTimeout}
                    onChange={(e) => setSessionTimeout(e.target.value)}
                  >
                    <option value="15">15 minutes</option>
                    <option value="30">30 minutes</option>
                    <option value="60">1 hour</option>
                    <option value="240">4 hours</option>
                    <option value="never">Never</option>
                  </select>
                  <p className="text-xs mt-2" style={{ color: '#475569' }}>
                    You will be automatically logged out after{' '}
                    {sessionTimeout === 'never' ? 'no' : sessionTimeout} minutes of inactivity.
                  </p>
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
