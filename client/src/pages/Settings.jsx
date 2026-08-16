import { useState, useEffect } from 'react';
import { User, Palette, ChevronRight, Check, Moon, Sun, CheckCircle2, X, GitBranch, Lock } from 'lucide-react';
import TopBar from '../components/TopBar';
import { supabase } from '../supabase';
import { store } from '../store';
import { applyThemeSettings } from '../App';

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
];

function Toggle({ value, onChange }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className="relative w-10 h-5 rounded-full transition-all duration-200 flex-shrink-0"
      style={{
        background: value ? 'var(--color-cyan)' : '#27272B',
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
  const [activeSection, setActiveSection] = useState('profile');
  const [toast, setToast] = useState(null);

  // GitHub profile from session — read-only
  const [ghProfile, setGhProfile] = useState(null);

  // Appearance state
  const [selectedAccent, setSelectedAccent] = useState(() => localStorage.getItem('devflow_accent') || '#FFFFFF');
  const [theme, setTheme] = useState(() => localStorage.getItem('devflow_theme') || 'dark');
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem('devflow_reduce_motion') === 'true');
  const [fontSize, setFontSize] = useState(() => localStorage.getItem('devflow_font_size') || 'medium');

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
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

      // Load remote settings if available
      try {
        const res = await store.apiGet('http://localhost:5000/api/settings', () => ({}));
        if (res && res.user_id) {
          setSelectedAccent(res.accent || '#FFFFFF');
          setTheme(res.theme || 'dark');
          setReduceMotion(res.reduce_motion === true);
          setFontSize(res.font_size || 'medium');
        }
      } catch (err) {
        console.warn('Failed to load settings from DB:', err.message);
      }
    });
  }, []);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleSave = async () => {
    if (activeSection === 'profile') {
      showToast('Profile saved successfully!');
    } else {
      localStorage.setItem('devflow_theme', theme);
      localStorage.setItem('devflow_accent', selectedAccent);
      localStorage.setItem('devflow_font_size', fontSize);
      localStorage.setItem('devflow_reduce_motion', String(reduceMotion));
      
      applyThemeSettings({ theme, accent: selectedAccent, fontSize, reduceMotion });

      try {
        await store.apiPost('http://localhost:5000/api/settings', {
          theme,
          accent: selectedAccent,
          fontSize,
          reduceMotion
        });
      } catch (err) {
        console.warn('Failed to save settings to DB:', err.message);
      }
      
      showToast('Appearance settings saved!');
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#000000]">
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
                    ? { background: `color-mix(in srgb, ${s.color} 7%, transparent)`, color: s.color, border: `1px solid color-mix(in srgb, ${s.color} 15%, transparent)` }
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
                      { label: 'Bio', value: ghProfile?.bio },
                      { label: 'Location', value: ghProfile?.location },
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
                          onClick={() => setTheme(label.toLowerCase())}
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
                        onClick={() => setSelectedAccent(c.value)}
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
                        onClick={() => setFontSize(size)}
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

          </div>
        </div>
      </div>

      {toast && (
        <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />
      )}
    </div>
  );
}
