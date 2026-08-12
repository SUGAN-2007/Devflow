export default function TopBar({ title, subtitle, actions }) {
  return (
    <div
      className="flex items-center justify-between px-8 py-4"
      style={{ borderBottom: '1px solid #1e1e22', background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(12px)' }}
    >
      <div>
        <h1 className="text-xl font-semibold text-white">{title}</h1>
        {subtitle && <p className="text-sm mt-0.5" style={{ color: '#64748b' }}>{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
