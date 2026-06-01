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

const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, color: '#4FC3F7' },
  { id: 'github', label: 'GitHub Analytics', icon: GitBranch, color: '#CE93D8' },
  { id: 'notes', label: 'Notes', icon: FileText, color: '#FFAB40' },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare, color: '#A5D6A7' },
  { id: 'health', label: 'Habit Tracker', icon: Heart, color: '#EF9A9A' },
  { id: 'ai', label: 'AI Summary', icon: Sparkles, color: '#4FC3F7' },
  { id: 'settings', label: 'Settings', icon: Settings, color: '#94a3b8' },
];

export default function Sidebar({ currentPage, onNavigate }) {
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
          <span className="font-bold text-white tracking-tight">DevFlow</span>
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
          const active = currentPage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`w-full text-left group transition-all duration-150 flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium`}
              style={
                active
                  ? {
                      background: `${item.color}18`,
                      border: `1px solid ${item.color}30`,
                      color: item.color,
                    }
                  : { color: '#94a3b8', border: '1px solid transparent' }
              }
              onMouseEnter={(e) => {
                if (!active) {
                  e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)';
                  e.currentTarget.style.color = '#e2e8f0';
                }
              }}
              onMouseLeave={(e) => {
                if (!active) {
                  e.currentTarget.style.backgroundColor = '';
                  e.currentTarget.style.color = '#94a3b8';
                }
              }}
            >
              <Icon
                size={16}
                style={active ? { color: item.color } : {}}
              />
              <span className="flex-1">{item.label}</span>
              {active && <ChevronRight size={12} style={{ color: item.color, opacity: 0.6 }} />}
            </button>
          );
        })}
      </nav>

      {/* Bottom divider + user */}
      <div className="mt-auto px-3 pb-5 space-y-1" style={{ borderTop: '1px solid #27272B', paddingTop: 16 }}>
        <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg">
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
            style={{ background: 'linear-gradient(135deg, #4FC3F7, #CE93D8)', color: '#0D0D0F' }}
          >
            JD
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate" style={{ color: '#e2e8f0' }}>Jane Dev</p>
            <p className="text-xs truncate" style={{ color: '#475569' }}>jane@devflow.io</p>
          </div>
          <button style={{ color: '#475569' }} className="transition-colors hover:text-slate-400">
            <LogOut size={14} />
          </button>
        </div>
      </div>
    </aside>
  );
}
