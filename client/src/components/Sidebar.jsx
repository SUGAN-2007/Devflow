import {
  LayoutDashboard,
  GitBranch,
  FileText,
  CheckSquare,
  Heart,
  Sparkles,
  Settings,
  LogOut,
  ChevronRight,
  Calendar,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { supabase } from '../supabase';
import { clearAllUserCache } from '../hooks/useSWR';

const navItems = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, color: 'var(--color-accent-cyan)' },
  { path: '/github', label: 'GitHub Analytics', icon: GitBranch, color: 'var(--color-accent-purple)' },
  { path: '/ai-summary', label: 'AI Summary', icon: Sparkles, color: 'var(--color-accent-cyan)' },
  { path: '/notes', label: 'Notes', icon: FileText, color: 'var(--color-accent-orange)' },
  { path: '/tasks', label: 'Tasks', icon: CheckSquare, color: 'var(--color-accent-green)' },
  { path: '/habits', label: 'Habit Tracker', icon: Heart, color: 'var(--color-accent-pink)' },
  { path: '/calendar', label: 'Calendar', icon: Calendar, color: 'var(--color-accent-cyan)' },
  { path: '/settings', label: 'Settings', icon: Settings, color: '#94a3b8' },
];

export default function Sidebar({ isOpen, onClose }) {
  return (
    <>
      {/* Mobile backdrop overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-30 lg:hidden transition-opacity"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed left-0 top-0 h-screen flex flex-col z-40 transition-transform duration-250 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
        style={{ width: 236, background: '#000000', borderRight: '1px solid #27272B' }}
      >
        {/* Logo */}
        <div className="px-5 pt-6 pb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg overflow-hidden flex items-center justify-center p-0.5 bg-white/[0.04] shadow-[0_0_14px_rgba(255,255,255,0.1)]">
              <img
                src="/github.png"
                alt="GitLytics Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <span className="font-bold text-white tracking-tight">GitLytics</span>
              <span className="block text-xs" style={{ color: '#64748b', lineHeight: 1 }}>v2.4.1</span>
            </div>
          </div>
          {/* Close button for mobile */}
          <button
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg text-[#64748b] hover:text-white hover:bg-white/[0.05]"
          >
            ✕
          </button>
        </div>

        {/* Category label */}
        <div className="px-5 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: '#475569' }}>Workspace</p>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => { if (onClose) onClose(); }}
                className={({ isActive }) =>
                  `w-full text-left group transition-all duration-150 flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                    isActive ? 'bg-opacity-20' : ''
                  }`
                }
                style={({ isActive }) =>
                  isActive
                    ? {
                        background: `color-mix(in srgb, ${item.color} 9%, transparent)`,
                        border: `1px solid color-mix(in srgb, ${item.color} 19%, transparent)`,
                        color: item.color,
                      }
                    : { color: '#94a3b8', border: '1px solid transparent' }
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      size={16}
                      style={isActive ? { color: item.color } : {}}
                      className={!isActive ? 'group-hover:text-slate-300 transition-colors' : ''}
                    />
                    <span className={`flex-1 ${!isActive ? 'group-hover:text-slate-300 transition-colors' : ''}`}>
                      {item.label}
                    </span>
                    {isActive && <ChevronRight size={12} style={{ color: item.color, opacity: 0.6 }} />}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom divider + logout */}
        <div className="mt-auto px-3 pb-5" style={{ borderTop: '1px solid #27272B', paddingTop: 16 }}>
          <button
            onClick={() => {
              clearAllUserCache();
              supabase.auth.signOut();
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 group"
            style={{ color: '#64748b', border: '1px solid transparent' }}
            onMouseEnter={e => { e.currentTarget.style.color = '#EF9A9A'; e.currentTarget.style.borderColor = 'rgba(239,154,154,0.2)'; e.currentTarget.style.background = 'rgba(239,154,154,0.06)'; }}
            onMouseLeave={e => { e.currentTarget.style.color = '#64748b'; e.currentTarget.style.borderColor = 'transparent'; e.currentTarget.style.background = ''; }}
          >
            <LogOut size={15} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
