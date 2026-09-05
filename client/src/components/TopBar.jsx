import { Menu } from 'lucide-react';
import { useLayout } from './Layout';

export default function TopBar({ title, subtitle, actions }) {
  const { toggleMobileMenu } = useLayout();

  return (
    <header
      className="flex flex-col sm:flex-row sm:items-center justify-between px-4 sm:px-8 py-3 sm:py-4 sticky top-0 z-20 flex-shrink-0 gap-2.5 sm:gap-4"
      style={{ borderBottom: '1px solid #1e1e22', background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(12px)' }}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={toggleMobileMenu}
          className="lg:hidden p-1.5 -ml-1 rounded-xl text-[#94a3b8] hover:text-white hover:bg-white/[0.06] transition-colors flex-shrink-0 cursor-pointer"
          title="Open Menu"
        >
          <Menu size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-base sm:text-xl font-semibold text-white tracking-tight truncate">{title}</h1>
          {subtitle && <p className="text-xs sm:text-sm mt-0.5 truncate text-[#64748b]">{subtitle}</p>}
        </div>
      </div>
      {actions && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 max-w-full sm:max-w-none flex-shrink-0">
          {actions}
        </div>
      )}
    </header>
  );
}
