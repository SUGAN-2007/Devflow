import {
  LayoutDashboard,
  GitBranch,
  FileText,
  CheckSquare,
  Heart,
  Sparkles,
  Settings,
  Zap,
  LogOut,
  ChevronRight,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { supabase } from '../supabase';

const navItems = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, color: '#4FC3F7' },
  { path: '/github', label: 'GitHub Analytics', icon: GitBranch, color: '#CE93D8' },
  { path: '/notes', label: 'Notes', icon: FileText, color: '#FFAB40' },
  { path: '/tasks', label: 'Tasks', icon: CheckSquare, color: '#A5D6A7' },
  { path: '/habits', label: 'Habit Tracker', icon: Heart, color: '#EF9A9A' },
  { path: '/ai-summary', label: 'AI Summary', icon: Sparkles, color: '#4FC3F7' },
  { path: '/settings', label: 'Settings', icon: Settings, color: '#94a3b8' },
];

export default function Sidebar() {
  return (
    <aside
      className="fixed left-0 top-0 h-screen flex flex-col z-20"
      style={{ width: 236, background: '#161619', borderRight: '1px solid #27272B' }}
    >
      {/* Logo */}
      <div className="px-5 pt-6 pb-4 flex items-center gap-2.5">
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center"
          style={{ background: 'linear-gradient(135deg, #4FC3F7, #29B6F6)', boxShadow: '0 0 14px rgba(79,195,247,0.4)' }}
        >
          <Zap size={16} className="text-black" />
        </div>
        <div>
          <span className="font-bold text-white tracking-tight">GitLytics</span>
          <span className="block text-xs" style={{ color: '#64748b', lineHeight: 1 }}>v2.4.1</span>
        </div>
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
              className={({ isActive }) =>
                `w-full text-left group transition-all duration-150 flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                  isActive ? 'bg-opacity-20' : ''
                }`
              }
              style={({ isActive }) =>
                isActive
                  ? {
                      background: `${item.color}18`,
                      border: `1px solid ${item.color}30`,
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
          onClick={() => supabase.auth.signOut()}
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
  );
}
