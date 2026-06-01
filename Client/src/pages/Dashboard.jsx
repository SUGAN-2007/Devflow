import { useState } from 'react';
import { GitCommit, Star, AlertCircle, Clock, Sparkles, CheckCircle2, Circle, TrendingUp, Plus, X } from 'lucide-react';
import TopBar from '../components/TopBar';

const initialActivity = [
  { icon: GitCommit, color: '#4FC3F7', text: 'Pushed 3 commits to', repo: 'devflow/frontend', time: '12m ago' },
  { icon: CheckCircle2, color: '#A5D6A7', text: 'Closed issue #247:', repo: 'Fix navbar collapse', time: '1h ago' },
  { icon: Star, color: '#FFAB40', text: 'Starred repository', repo: 'shadcn/ui', time: '2h ago' },
  { icon: AlertCircle, color: '#EF9A9A', text: 'CI failed on branch', repo: 'feature/auth-flow', time: '3h ago' },
  { icon: GitCommit, color: '#4FC3F7', text: 'Merged PR #89 into', repo: 'main', time: '4h ago' },
  { icon: Clock, color: '#CE93D8', text: 'Review requested for', repo: 'PR #92: Add dark mode', time: '5h ago' },
];

const initialTasks = [
  { id: 1, label: 'Refactor auth module', done: false, color: '#4FC3F7' },
  { id: 2, label: 'Write API docs', done: false, color: '#4FC3F7' },
  { id: 3, label: 'Fix mobile layout', done: false, color: '#FFAB40' },
  { id: 4, label: 'Add E2E tests', done: false, color: '#FFAB40' },
  { id: 5, label: 'Deploy to staging', done: false, color: '#CE93D8' },
];

const habits = [
  { label: 'Exercise', pct: 0, color: '#EF9A9A' },
  { label: 'Water', pct: 0, color: '#4FC3F7' },
  { label: 'Sleep', pct: 0, color: '#CE93D8' },
];

function ContributionHeatmap() {
  const weeks = 16;
  const days = 7;
  const data = Array.from({ length: weeks }, () =>
    Array.from({ length: days }, () => 0)
  );
  return (
    <div className="flex gap-1">
      {data.map((week, wi) => (
        <div key={wi} className="flex flex-col gap-1">
          {week.map((val, di) => (
            <div key={di} className="w-3 h-3 rounded-sm" style={{ background: 'rgba(79,195,247,0.04)' }}
              title="0 contributions" />
          ))}
        </div>
      ))}
    </div>
  );
}

function Toast({ message, onClose }) {
  return (
    <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-white animate-pulse"
      style={{ background: '#161619', border: '1px solid #27272B', boxShadow: '0 8px 32px rgba(0,0,0,0.4)' }}>
      <CheckCircle2 size={15} style={{ color: '#A5D6A7' }} />
      {message}
      <button onClick={onClose} className="ml-2" style={{ color: '#64748b' }}><X size={13} /></button>
    </div>
  );
}

export default function Dashboard() {
  const [tasks, setTasks] = useState(initialTasks);
  const [showAddTask, setShowAddTask] = useState(false);
  const [newTaskLabel, setNewTaskLabel] = useState('');
  const [toast, setToast] = useState(null);
  const [view, setView] = useState('today'); // 'today' | 'weekly'

  const doneCount = tasks.filter((t) => t.done).length;
  const total = tasks.length;

  const stats = [
    { label: 'Commits Today', value: '0', change: '+0', color: '#4FC3F7' },
    { label: 'Open PRs', value: '0', change: '+0', color: '#CE93D8' },
    { label: 'Tasks Done', value: `${doneCount}/${total}`, change: `+${doneCount}`, color: '#A5D6A7' },
    { label: 'Focus Time', value: '0h', change: '+0h', color: '#FFAB40' },
  ];

  const toggleTask = (id) => {
    setTasks((prev) => prev.map((t) => t.id === id ? { ...t, done: !t.done } : t));
  };

  const addTask = () => {
    if (!newTaskLabel.trim()) return;
    setTasks((prev) => [...prev, { id: Date.now(), label: newTaskLabel.trim(), done: false, color: '#4FC3F7' }]);
    setNewTaskLabel('');
    setShowAddTask(false);
    showToast('Task added!');
  };

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const handleWeeklyReport = () => showToast('Weekly report generated!');

  return (
    <div className="flex flex-col h-full">
      <TopBar
        title="Dashboard"
        subtitle="Good morning, Jane — here's your overview"
        actions={
          <>
            <button
              className="btn-secondary flex items-center gap-2"
              style={view === 'today' ? { border: '1px solid rgba(79,195,247,0.4)', color: '#4FC3F7' } : {}}
              onClick={() => setView(view === 'today' ? 'weekly' : 'today')}
            >
              <Clock size={14} />
              {view === 'today' ? 'Today' : 'Weekly'}
            </button>
            <button className="btn-primary flex items-center gap-2" onClick={handleWeeklyReport}>
              <TrendingUp size={14} />
              Weekly Report
            </button>
          </>
        }
      />

      <div className="flex-1 overflow-y-auto p-8 space-y-6">
        {/* Stat Cards */}
        <div className="grid grid-cols-4 gap-4">
          {stats.map((s) => (
            <div key={s.label} className="card relative overflow-hidden"
              style={{ boxShadow: `0 0 0 1px #27272B, inset 0 1px 0 0 ${s.color}25` }}>
              <div className="absolute top-0 left-0 right-0 h-px"
                style={{ background: `linear-gradient(90deg, transparent, ${s.color}, transparent)` }} />
              <div className="absolute -top-4 -right-4 w-20 h-20 rounded-full pointer-events-none"
                style={{ background: `radial-gradient(circle, ${s.color}15 0%, transparent 70%)` }} />
              <p className="text-xs font-medium" style={{ color: '#64748b' }}>{s.label}</p>
              <p className="text-3xl font-bold text-white mt-2 mb-1">{s.value}</p>
              <span className="text-xs font-medium px-1.5 py-0.5 rounded"
                style={{ background: `${s.color}15`, color: s.color }}>
                {s.change} today
              </span>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-4">
          {/* Activity Feed */}
          <div className="col-span-1 card" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(79,195,247,0.15)' }}>
            <div className="absolute top-0 left-0 right-0 h-px"
              style={{ background: 'linear-gradient(90deg, transparent, #4FC3F7, transparent)' }} />
            <h3 className="text-sm font-semibold text-white mb-4">Activity Feed</h3>
            <div className="space-y-3">
              {initialActivity.map((a, i) => {
                const Icon = a.icon;
                return (
                  <div key={i} className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                      style={{ background: `${a.color}15` }}>
                      <Icon size={11} style={{ color: a.color }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs" style={{ color: '#94a3b8' }}>
                        {a.text}{' '}
                        <span className="font-medium" style={{ color: '#4FC3F7' }}>{a.repo}</span>
                      </p>
                      <p className="text-[10px] mt-0.5" style={{ color: '#475569' }}>{a.time}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Center column */}
          <div className="col-span-1 space-y-4">
            {/* AI Summary */}
            <div className="card relative overflow-hidden"
              style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(206,147,216,0.2)' }}>
              <div className="absolute top-0 left-0 right-0 h-px"
                style={{ background: 'linear-gradient(90deg, transparent, #CE93D8, transparent)' }} />
              <div className="flex items-center gap-2 mb-3">
                <Sparkles size={14} style={{ color: '#CE93D8' }} />
                <h3 className="text-sm font-semibold text-white">AI Summary</h3>
                <span className="badge ml-auto"
                  style={{ background: 'rgba(206,147,216,0.1)', color: '#CE93D8', border: '1px solid rgba(206,147,216,0.2)' }}>
                  {view === 'today' ? 'Today' : 'Weekly'}
                </span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: '#94a3b8' }}>
                {view === 'today'
                  ? `No activity yet today. Complete tasks and make commits to build your streak. You've completed ${doneCount} of ${total} tasks.`
                  : 'No weekly data yet. Start tracking your commits and tasks to get weekly insights.'}
              </p>
            </div>

            {/* Contribution Heatmap */}
            <div className="card relative overflow-hidden"
              style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(79,195,247,0.1)' }}>
              <div className="absolute top-0 left-0 right-0 h-px"
                style={{ background: 'linear-gradient(90deg, transparent, #4FC3F7, transparent)' }} />
              <h3 className="text-sm font-semibold text-white mb-3">Contributions</h3>
              <div className="overflow-hidden"><ContributionHeatmap /></div>
              <p className="text-xs mt-2" style={{ color: '#475569' }}>Last 16 weeks · 0 contributions</p>
            </div>
          </div>

          {/* Right column */}
          <div className="col-span-1 space-y-4">
            {/* Task Progress */}
            <div className="card relative overflow-hidden"
              style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(165,214,167,0.15)' }}>
              <div className="absolute top-0 left-0 right-0 h-px"
                style={{ background: 'linear-gradient(90deg, transparent, #A5D6A7, transparent)' }} />
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-white">Today's Tasks</h3>
                <span className="text-xs" style={{ color: '#64748b' }}>{doneCount}/{total} done</span>
              </div>
              <div className="space-y-2.5">
                {tasks.map((t) => (
                  <button key={t.id} onClick={() => toggleTask(t.id)}
                    className="flex items-center gap-2.5 w-full text-left group">
                    {t.done
                      ? <CheckCircle2 size={15} style={{ color: '#A5D6A7' }} />
                      : <Circle size={15} style={{ color: '#475569' }} className="group-hover:text-slate-300 transition-colors" />}
                    <span className={`text-xs flex-1 transition-all ${t.done ? 'line-through' : ''}`}
                      style={{ color: t.done ? '#475569' : '#cbd5e1' }}>
                      {t.label}
                    </span>
                  </button>
                ))}
              </div>

              {showAddTask ? (
                <div className="mt-3 flex gap-2">
                  <input
                    className="input flex-1 text-xs py-1"
                    placeholder="Task name..."
                    value={newTaskLabel}
                    autoFocus
                    onChange={(e) => setNewTaskLabel(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') addTask(); if (e.key === 'Escape') setShowAddTask(false); }}
                  />
                  <button onClick={addTask} className="btn-primary text-xs py-1 px-2">Add</button>
                  <button onClick={() => setShowAddTask(false)} className="btn-secondary text-xs py-1 px-2"><X size={12} /></button>
                </div>
              ) : (
                <button onClick={() => setShowAddTask(true)}
                  className="mt-3 flex items-center gap-1.5 text-xs transition-colors"
                  style={{ color: '#475569' }}>
                  <Plus size={12} /> Add task
                </button>
              )}

              <div className="mt-4">
                <div className="progress-bar">
                  <div className="progress-fill transition-all duration-500"
                    style={{ width: `${total > 0 ? (doneCount / total) * 100 : 0}%`, background: 'linear-gradient(90deg, #A5D6A7, #66BB6A)' }} />
                </div>
              </div>
            </div>

            {/* Health Widget */}
            <div className="card relative overflow-hidden"
              style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(239,154,154,0.15)' }}>
              <div className="absolute top-0 left-0 right-0 h-px"
                style={{ background: 'linear-gradient(90deg, transparent, #EF9A9A, transparent)' }} />
              <h3 className="text-sm font-semibold text-white mb-4">Health Today</h3>
              <div className="space-y-3">
                {habits.map((h) => (
                  <div key={h.label}>
                    <div className="flex justify-between mb-1">
                      <span className="text-xs" style={{ color: '#94a3b8' }}>{h.label}</span>
                      <span className="text-xs font-medium" style={{ color: h.color }}>0%</span>
                    </div>
                    <div className="progress-bar">
                      <div className="progress-fill" style={{ width: '0%', background: h.color }} />
                    </div>
                  </div>
                ))}
                <p className="text-[10px] mt-2" style={{ color: '#475569' }}>Log habits in Habit Tracker to see progress</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
