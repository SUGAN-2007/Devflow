import { GitPullRequest, GitMerge, GitBranch, Star, ExternalLink } from 'lucide-react';
import TopBar from '../components/TopBar';

const languages = [
  { lang: 'TypeScript', pct: 42, color: '#4FC3F7' },
  { lang: 'Python', pct: 28, color: '#A5D6A7' },
  { lang: 'Go', pct: 16, color: '#FFAB40' },
  { lang: 'Rust', pct: 9, color: '#EF9A9A' },
  { lang: 'Other', pct: 5, color: '#CE93D8' },
];

const prs = [
  { title: 'feat: Add dark mode toggle', repo: 'devflow/frontend', status: 'open', time: '2h ago' },
  { title: 'fix: Auth token refresh race condition', repo: 'devflow/api', status: 'merged', time: '5h ago' },
  { title: 'chore: Upgrade React to v19', repo: 'devflow/frontend', status: 'open', time: '1d ago' },
  { title: 'refactor: Extract database layer', repo: 'devflow/api', status: 'review', time: '1d ago' },
];

const repos = [
  { name: 'devflow/frontend', desc: 'Main React frontend application', lang: 'TypeScript', stars: 284, commits: 47, color: '#4FC3F7' },
  { name: 'devflow/api', desc: 'REST API built with Go + Postgres', lang: 'Go', stars: 136, commits: 23, color: '#FFAB40' },
  { name: 'devflow/cli', desc: 'Command-line tooling for DevFlow', lang: 'Rust', stars: 89, commits: 12, color: '#EF9A9A' },
  { name: 'devflow/docs', desc: 'Documentation and guides site', lang: 'MDX', stars: 52, commits: 8, color: '#A5D6A7' },
];

function ContributionHeatmap() {
  const weeks = 24;
  const data = Array.from({ length: weeks }, () => Array.from({ length: 7 }, () => Math.random()));
  const levels = (v) => {
    if (v < 0.15) return 'rgba(79,195,247,0.04)';
    if (v < 0.35) return 'rgba(79,195,247,0.18)';
    if (v < 0.55) return 'rgba(79,195,247,0.38)';
    if (v < 0.75) return 'rgba(79,195,247,0.65)';
    return 'rgba(79,195,247,0.92)';
  };
  return (
    <div className="flex gap-1 flex-wrap">
      {data.map((week, wi) => (
        <div key={wi} className="flex flex-col gap-1">
          {week.map((val, di) => (
            <div key={di} className="w-3 h-3 rounded-sm" style={{ background: levels(val) }} />
          ))}
        </div>
      ))}
    </div>
  );
}

function PRStatusBadge({ status }) {
  const map = {
    open: { bg: 'rgba(165,214,167,0.1)', color: '#A5D6A7', label: 'Open', Icon: GitPullRequest },
    merged: { bg: 'rgba(206,147,216,0.1)', color: '#CE93D8', label: 'Merged', Icon: GitMerge },
    review: { bg: 'rgba(255,171,64,0.1)', color: '#FFAB40', label: 'In Review', Icon: GitBranch },
  };
  const s = map[status] || map.open;
  const Icon = s.Icon;
  return (
    <span className="badge flex items-center gap-1" style={{ background: s.bg, color: s.color, border: `1px solid ${s.color}30` }}>
      <Icon size={10} />{s.label}
    </span>
  );
}

export default function GitHubAnalytics() {
  return (
    <div className="flex flex-col h-full">
      <TopBar title="GitHub Analytics" subtitle="Track your contribution patterns and repository health"
        actions={<button className="btn-primary flex items-center gap-2"><GitBranch size={14} />Sync Now</button>}
      />
      <div className="flex-1 overflow-y-auto p-8 space-y-6">
        <div className="grid grid-cols-4 gap-4">
          {[
            { label: 'Total Commits', value: '1,247', color: '#4FC3F7' },
            { label: 'Pull Requests', value: '89', color: '#CE93D8' },
            { label: 'Repositories', value: '12', color: '#FFAB40' },
            { label: 'Stars Earned', value: '561', color: '#A5D6A7' },
          ].map((s) => (
            <div key={s.label} className="card" style={{ boxShadow: `0 0 0 1px #27272B, inset 0 1px 0 0 ${s.color}25` }}>
              <div className="absolute top-0 left-0 right-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${s.color}, transparent)` }} />
              <p className="text-xs" style={{ color: '#64748b' }}>{s.label}</p>
              <p className="text-3xl font-bold text-white mt-2">{s.value}</p>
            </div>
          ))}
        </div>

        <div className="card" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(79,195,247,0.15)' }}>
          <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, #4FC3F7, transparent)' }} />
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-white">Contribution Heatmap</h3>
            <span className="text-xs" style={{ color: '#64748b' }}>1,247 contributions in the last 6 months</span>
          </div>
          <ContributionHeatmap />
          <div className="flex items-center gap-2 mt-3">
            <span className="text-[10px]" style={{ color: '#475569' }}>Less</span>
            {[0.04, 0.18, 0.38, 0.65, 0.92].map((o) => (
              <div key={o} className="w-3 h-3 rounded-sm" style={{ background: `rgba(79,195,247,${o})` }} />
            ))}
            <span className="text-[10px]" style={{ color: '#475569' }}>More</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="card" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(206,147,216,0.15)' }}>
            <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, #CE93D8, transparent)' }} />
            <h3 className="text-sm font-semibold text-white mb-4">Languages</h3>
            <div className="flex h-4 rounded-full overflow-hidden mb-4">
              {languages.map((l) => <div key={l.lang} style={{ width: `${l.pct}%`, background: l.color }} />)}
            </div>
            <div className="space-y-2.5">
              {languages.map((l) => (
                <div key={l.lang} className="flex items-center gap-3">
                  <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: l.color }} />
                  <span className="text-xs flex-1" style={{ color: '#94a3b8' }}>{l.lang}</span>
                  <div className="flex-1 mx-2"><div className="progress-bar"><div className="progress-fill" style={{ width: `${l.pct}%`, background: l.color }} /></div></div>
                  <span className="text-xs font-medium w-8 text-right" style={{ color: '#cbd5e1' }}>{l.pct}%</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(165,214,167,0.15)' }}>
            <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, #A5D6A7, transparent)' }} />
            <h3 className="text-sm font-semibold text-white mb-4">Recent Pull Requests</h3>
            <div className="space-y-3">
              {prs.map((pr, i) => (
                <div key={i} className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium truncate" style={{ color: '#e2e8f0' }}>{pr.title}</p>
                    <p className="text-[10px] mt-0.5" style={{ color: '#64748b' }}>{pr.repo} · {pr.time}</p>
                  </div>
                  <PRStatusBadge status={pr.status} />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white mb-3">Repositories</h3>
          <div className="grid grid-cols-2 gap-4">
            {repos.map((r) => (
              <div key={r.name} className="card group cursor-pointer transition-all" style={{ boxShadow: `0 0 0 1px #27272B, inset 0 1px 0 0 ${r.color}15` }}>
                <div className="absolute top-0 left-0 right-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${r.color}, transparent)` }} />
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <p className="text-sm font-semibold" style={{ color: r.color }}>{r.name}</p>
                    <p className="text-xs mt-1" style={{ color: '#64748b' }}>{r.desc}</p>
                  </div>
                  <ExternalLink size={13} style={{ color: '#475569' }} />
                </div>
                <div className="flex items-center gap-4 mt-3">
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full" style={{ background: `${r.color}15`, color: r.color }}>{r.lang}</span>
                  <span className="flex items-center gap-1 text-xs" style={{ color: '#64748b' }}><Star size={11} />{r.stars}</span>
                  <span className="flex items-center gap-1 text-xs" style={{ color: '#64748b' }}>{r.commits} commits</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
