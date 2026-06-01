import { useState } from 'react';
import { Sparkles, TrendingUp, TrendingDown, Minus, Zap, Target, Clock, RefreshCw } from 'lucide-react';
import TopBar from '../components/TopBar';

const weeklyData = [
  { day: 'Mon', score: 0, commits: 0, tasks: 0, focus: 0 },
  { day: 'Tue', score: 0, commits: 0, tasks: 0, focus: 0 },
  { day: 'Wed', score: 0, commits: 0, tasks: 0, focus: 0 },
  { day: 'Thu', score: 0, commits: 0, tasks: 0, focus: 0 },
  { day: 'Fri', score: 0, commits: 0, tasks: 0, focus: 0 },
  { day: 'Sat', score: 0, commits: 0, tasks: 0, focus: 0 },
  { day: 'Sun', score: 0, commits: 0, tasks: 0, focus: 0 },
];

const insights = [
  { title: 'Peak productivity window identified', body: 'Your highest-quality commits happen between 9–11am. Consider protecting this block for deep work.', color: '#4FC3F7', trend: 'up' },
  { title: 'Wednesday dip pattern detected', body: 'You consistently score 15% lower on Wednesdays. This may correlate with your team standup schedule.', color: '#FFAB40', trend: 'down' },
  { title: 'Streak milestone approaching', body: "You're 3 days away from a 30-day GitHub contribution streak. Keep the momentum!", color: '#A5D6A7', trend: 'up' },
  { title: 'Health-productivity correlation', body: 'On days you log exercise, your task completion rate is 34% higher. Strong positive signal.', color: '#CE93D8', trend: 'up' },
];

function WeeklyChart() {
  const chartHeight = 120;
  return (
    <div className="flex items-end gap-3 pt-4">
      {weeklyData.map((d, i) => {
        const h = (d.score / 100) * chartHeight;
        const isToday = i === 1;
        return (
          <div key={d.day} className="flex flex-col items-center gap-2 flex-1">
            <div className="relative group" style={{ height: chartHeight, display: 'flex', alignItems: 'flex-end' }}>
              <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-2 py-1 rounded text-[10px] text-white opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10 whitespace-nowrap"
                style={{ background: '#27272B', border: '1px solid #3a3a3f' }}>Score: {d.score}</div>
              <div className="rounded-t-md transition-all duration-300" style={{
                width: 28, height: h,
                background: isToday ? 'linear-gradient(180deg, #4FC3F7, #29B6F6)' : `rgba(79,195,247,${0.15 + (d.score / 100) * 0.35})`,
                boxShadow: isToday ? '0 0 12px rgba(79,195,247,0.4)' : undefined,
              }} />
            </div>
            <span className="text-[10px] font-medium" style={{ color: isToday ? '#4FC3F7' : '#64748b' }}>{d.day}</span>
          </div>
        );
      })}
    </div>
  );
}

function TrendIcon({ trend }) {
  if (trend === 'up') return <TrendingUp size={13} style={{ color: '#A5D6A7' }} />;
  if (trend === 'down') return <TrendingDown size={13} style={{ color: '#FFAB40' }} />;
  return <Minus size={13} style={{ color: '#64748b' }} />;
}

export default function AISummary() {
  const todayScore = 0;
  const [loading, setLoading] = useState(false);
  const [generated, setGenerated] = useState(false);

  const regenerate = () => {
    setLoading(true);
    setTimeout(() => { setLoading(false); setGenerated(true); }, 1500);
  };
  return (
    <div className="flex flex-col h-full">
      <TopBar title="AI Summary" subtitle="Intelligent insights powered by your activity data"
        actions={
          <button className="btn-primary flex items-center gap-2" onClick={regenerate} disabled={loading}>
            {loading
              ? <RefreshCw size={14} className="animate-spin" />
              : <Sparkles size={14} />}
            {loading ? 'Generating...' : 'Regenerate'}
          </button>
        }
      />
      <div className="flex-1 overflow-y-auto p-8 space-y-6">
        <div className="grid grid-cols-3 gap-4">
          <div className="card col-span-1 flex flex-col items-center justify-center text-center relative overflow-hidden py-8"
            style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(79,195,247,0.2)' }}>
            <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, #4FC3F7, transparent)' }} />
            <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(circle at 50% 50%, rgba(79,195,247,0.06) 0%, transparent 70%)' }} />
            <div className="relative">
              <div className="relative w-28 h-28 mx-auto mb-4">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r="52" fill="none" stroke="#27272B" strokeWidth="8" />
                  <circle cx="60" cy="60" r="52" fill="none" stroke="#4FC3F7" strokeWidth="8" strokeLinecap="round"
                    strokeDasharray={`${(todayScore / 100) * (2 * Math.PI * 52)} ${2 * Math.PI * 52}`}
                    style={{ filter: 'drop-shadow(0 0 8px rgba(79,195,247,0.5))' }} />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-4xl font-bold text-white">{todayScore}</span>
                  <span className="text-xs" style={{ color: '#64748b' }}>/ 100</span>
                </div>
              </div>
              <p className="text-sm font-semibold text-white">Productivity Score</p>
              <p className="text-xs" style={{ color: '#475569' }}>Avg: 0</p>
              <div className="mt-3 flex items-center gap-1.5 justify-center px-3 py-1.5 rounded-full"
                style={{ background: 'rgba(165,214,167,0.1)', border: '1px solid rgba(165,214,167,0.2)' }}>
                <TrendingUp size={12} style={{ color: '#A5D6A7' }} />
                <span className="text-xs font-medium" style={{ color: '#A5D6A7' }}>Above average</span>
              </div>
            </div>
          </div>

          <div className="card col-span-2 relative overflow-hidden" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(206,147,216,0.2)' }}>
            <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, #CE93D8, transparent)' }} />
            <div className="absolute -bottom-8 -right-8 w-40 h-40 rounded-full pointer-events-none" style={{ background: 'radial-gradient(circle, rgba(206,147,216,0.08) 0%, transparent 70%)' }} />
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'rgba(206,147,216,0.15)', border: '1px solid rgba(206,147,216,0.25)' }}>
                <Sparkles size={15} style={{ color: '#CE93D8' }} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Today's Summary</h3>
                <p className="text-xs" style={{ color: '#64748b' }}>Generated from your last 24 hours</p>
              </div>
              <span className="badge ml-auto" style={{ background: 'rgba(165,214,167,0.1)', color: '#A5D6A7', border: '1px solid rgba(165,214,167,0.2)' }}>High Performance</span>
            </div>
            <p className="text-sm leading-relaxed mb-4" style={{ color: '#cbd5e1' }}>
              {generated
                ? <>Great start! Your productivity score is <span style={{ color: '#4FC3F7' }} className="font-semibold">0/100</span>. Begin logging commits, completing tasks, and tracking habits to build your score.</>
                : 'No activity tracked yet today. Click Regenerate to analyze your data and get personalized insights.'}
            </p>
            <p className="text-sm leading-relaxed" style={{ color: '#94a3b8' }}>
              {generated
                ? 'Tip: Connect GitHub in Settings → Integrations to automatically sync your commits and pull requests.'
                : 'Your AI summary will appear here once you start tracking activity across the app.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="card" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(79,195,247,0.1)' }}>
            <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, #4FC3F7, transparent)' }} />
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-semibold text-white">Weekly Trend</h3>
              <span className="text-xs" style={{ color: '#64748b' }}>Avg: 70</span>
            </div>
            <WeeklyChart />
            <div className="flex items-center gap-4 mt-4 pt-4" style={{ borderTop: '1px solid #27272B' }}>
              {[{ icon: Zap, label: 'Avg commits', value: '0/day', color: '#4FC3F7' },
                { icon: Target, label: 'Tasks done', value: '0/day', color: '#A5D6A7' },
                { icon: Clock, label: 'Focus time', value: '0h/day', color: '#FFAB40' }].map(({ icon: Icon, label, value, color }) => (
                <div key={label} className="flex items-center gap-2">
                  <Icon size={12} style={{ color }} />
                  <div>
                    <p className="text-[10px]" style={{ color: '#64748b' }}>{label}</p>
                    <p className="text-xs font-semibold" style={{ color }}>{value}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {insights.map((ins, i) => (
              <div key={i} className="card" style={{ boxShadow: `0 0 0 1px #27272B, inset 0 1px 0 0 ${ins.color}15`, padding: '14px' }}>
                <div className="absolute top-0 left-0 right-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${ins.color}, transparent)` }} />
                <div className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5" style={{ background: `${ins.color}15` }}>
                    <Zap size={13} style={{ color: ins.color }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-xs font-semibold text-white">{ins.title}</p>
                      <TrendIcon trend={ins.trend} />
                    </div>
                    <p className="text-[11px] leading-relaxed" style={{ color: '#64748b' }}>{ins.body}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
