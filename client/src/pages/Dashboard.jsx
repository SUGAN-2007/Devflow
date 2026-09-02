import { useState, useEffect, useCallback } from 'react';
import { GitCommit, Star, AlertCircle, Clock, Sparkles, CheckCircle2, Circle, Plus, X, RefreshCw, ExternalLink } from 'lucide-react';
import axios from 'axios';
import { supabase } from '../supabase';
import { store } from '../store';
import TopBar from '../components/TopBar';
import { API_BASE_URL } from '../config';

const iconMap = {
  PushEvent: GitCommit,
  WatchEvent: Star,
  IssuesEvent: AlertCircle,
  PullRequestEvent: GitCommit,
};

// ---------- Commit Heatmap (GitHub-style, black & white) ----------
const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const DAY_LABELS  = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

function CommitHeatmap({ grid }) {
  const CELL = 11;   // px per cell
  const GAP  = 3;    // px gap

  // B&W intensity levels — empty = very dark, max = white
  const getColor = (count, maxCount) => {
    if (count === 0) return '#1e1e22';
    const intensity = Math.min(count / Math.max(maxCount, 1), 1);
    if (intensity < 0.25) return '#4a4a52';
    if (intensity < 0.5)  return '#787882';
    if (intensity < 0.75) return '#b0b0bc';
    return '#e8e8f0';
  };

  if (!grid || grid.length === 0) {
    // Loading skeleton — mimics GitHub layout
    return (
      <div style={{ overflowX: 'auto' }}>
        <div className="flex gap-1">
          {Array.from({ length: 16 }).map((_, wi) => (
            <div key={wi} className="flex flex-col gap-1">
              {Array.from({ length: 7 }).map((_, di) => (
                <div key={di} className="rounded-sm animate-pulse"
                  style={{ width: CELL, height: CELL, background: '#1e1e22' }} />
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Pad grid so it starts on a Monday
  // grid[0].date is the oldest date
  const firstDate = new Date(grid[0].date + 'T00:00:00');
  // getDay(): 0=Sun,1=Mon,...,6=Sat → convert to Mon=0 … Sun=6
  const firstDow = (firstDate.getDay() + 6) % 7; // 0=Mon
  const padded = [
    ...Array.from({ length: firstDow }, (_, i) => ({ date: '', count: -1 })),
    ...grid,
  ];

  // Split into weeks
  const weeks = [];
  for (let i = 0; i < padded.length; i += 7) {
    weeks.push(padded.slice(i, i + 7));
  }

  const maxCount = Math.max(...grid.map((d) => d.count), 1);
  const totalCommits = grid.reduce((s, d) => s + d.count, 0);

  // Build month label positions
  const monthLabels = [];
  let lastMonth = -1;
  weeks.forEach((week, wi) => {
    const realDay = week.find((d) => d.date);
    if (!realDay) return;
    const m = new Date(realDay.date + 'T00:00:00').getMonth();
    if (m !== lastMonth) {
      monthLabels.push({ wi, label: MONTH_NAMES[m] });
      lastMonth = m;
    }
  });

  const gridWidth  = weeks.length * (CELL + GAP);
  const gridHeight = 7 * (CELL + GAP);

  return (
    <div style={{ userSelect: 'none' }}>
      {/* Header */}
      <p className="text-xs font-semibold text-white mb-3">
        {totalCommits.toLocaleString()} commits in the last 16 weeks
      </p>

      <div style={{ overflowX: 'auto' }}>
        {/* Month labels row */}
        <div style={{ display: 'flex', marginLeft: 28, marginBottom: 4, width: gridWidth, position: 'relative', height: 14 }}>
          {monthLabels.map(({ wi, label }) => (
            <span
              key={`${wi}-${label}`}
              style={{
                position: 'absolute',
                left: wi * (CELL + GAP),
                fontSize: 10,
                color: '#64748b',
                lineHeight: '14px',
                whiteSpace: 'nowrap',
              }}
            >{label}</span>
          ))}
        </div>

        {/* Grid with day labels */}
        <div style={{ display: 'flex', gap: 0 }}>
          {/* Day-of-week labels: Mon / Wed / Fri */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: GAP, marginRight: 4, paddingTop: 0 }}>
            {DAY_LABELS.map((label, i) => (
              <div key={label} style={{ height: CELL, display: 'flex', alignItems: 'center' }}>
                <span style={{ fontSize: 9, color: i % 2 === 0 ? '#64748b' : 'transparent', lineHeight: `${CELL}px`, width: 24, textAlign: 'right', paddingRight: 2 }}>
                  {i % 2 === 0 ? label : ''}
                </span>
              </div>
            ))}
          </div>

          {/* Week columns */}
          <div style={{ display: 'flex', gap: GAP }}>
            {weeks.map((week, wi) => (
              <div key={wi} style={{ display: 'flex', flexDirection: 'column', gap: GAP }}>
                {Array.from({ length: 7 }).map((_, di) => {
                  const day = week[di];
                  const isEmpty = !day || day.count === -1;
                  return (
                    <div
                      key={di}
                      style={{
                        width: CELL,
                        height: CELL,
                        borderRadius: 2,
                        background: isEmpty ? 'transparent' : getColor(day.count, maxCount),
                        transition: 'background 0.15s, transform 0.1s',
                        cursor: isEmpty ? 'default' : 'pointer',
                      }}
                      title={isEmpty ? '' : `${day.date}: ${day.count} commit${day.count !== 1 ? 's' : ''}`}
                      onMouseEnter={(e) => { if (!isEmpty) e.currentTarget.style.transform = 'scale(1.3)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Legend */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 8, marginLeft: 28 }}>
          <span style={{ fontSize: 10, color: '#475569' }}>Less</span>
          {['#1e1e22', '#4a4a52', '#787882', '#b0b0bc', '#e8e8f0'].map((c, i) => (
            <div key={i} style={{ width: CELL, height: CELL, borderRadius: 2, background: c }} />
          ))}
          <span style={{ fontSize: 10, color: '#475569' }}>More</span>
        </div>
      </div>
    </div>
  );
}


// ---------- Toast ----------
function Toast({ message, onClose }) {
  return (
    <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-white shadow-xl"
      style={{ background: '#161619', border: '1px solid rgba(165,214,167,0.3)', boxShadow: '0 8px 32px rgba(0,0,0,0.4)' }}>
      <CheckCircle2 size={15} style={{ color: '#A5D6A7' }} />
      {message}
      <button onClick={onClose} className="ml-2" style={{ color: '#64748b' }}><X size={13} /></button>
    </div>
  );
}

// ---------- Dashboard ----------
export default function Dashboard() {
  const [dbData, setDbData] = useState(null);
  const [heatmapGrid, setHeatmapGrid] = useState([]);
  const [loading, setLoading] = useState(true);
  const [heatmapLoading, setHeatmapLoading] = useState(true);
  const [tokenMissing, setTokenMissing] = useState(false);
  const [toast, setToast] = useState(null);
  const [aiSummary, setAiSummary] = useState(() => store.getAiSummary());
  const [aiLoading, setAiLoading] = useState(false);

  // ---- Real tasks from the Tasks page (via shared store) ----
  const [tasks, setTasks] = useState(() => store.getTasks());
  const todayIdx = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1;

  // ---- Real habits from HabitTracker page ----
  const [habits, setHabits] = useState(() => store.getHabits());

  // ---- Quick-add task on dashboard ----
  const [showAddTask, setShowAddTask] = useState(false);
  const [newTaskLabel, setNewTaskLabel] = useState('');

  const [sessionCompletedIds, setSessionCompletedIds] = useState(new Set());

  // Listen for store updates from other tabs/pages
  useEffect(() => {
    const onStorage = (e) => {
      setTasks(store.getTasks());
      setHabits(store.getHabits());
      if (!e || e.key === 'devflow_ai_summary') {
        setAiSummary(store.getAiSummary());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Fetch tasks from DB on mount
  useEffect(() => {
    store.apiGet('/api/tasks', () => store.getTasks())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setTasks(data);
          store.setTasks(data);
        }
      })
      .catch((err) => console.warn('Failed to load tasks in Dashboard:', err.message));
  }, []);

  // ---- Auth token helper ----
  const getProviderToken = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.provider_token || localStorage.getItem('provider_token') || '';
    if (token && token !== localStorage.getItem('provider_token')) {
      localStorage.setItem('provider_token', token);
    }
    return token;
  }, []);

  // ---- Fetch GitHub dashboard stats ----
  const fetchDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      setTokenMissing(false);
      const token = await getProviderToken();
      if (!token) { setTokenMissing(true); setLoading(false); return; }
      const res = await axios.get(`${API_BASE_URL}/api/github/dashboard`, {
        headers: { 'x-provider-token': token }
      });
      setDbData(res.data);
    } catch (err) {
      console.error('Dashboard data error:', err);
    } finally {
      setLoading(false);
    }
  }, [getProviderToken]);

  // ---- Fetch commit heatmap ----
  const fetchHeatmap = useCallback(async () => {
    try {
      setHeatmapLoading(true);
      const token = await getProviderToken();
      if (!token) return;
      const res = await axios.get(`${API_BASE_URL}/api/github/heatmap`, {
        headers: { 'x-provider-token': token }
      });
      setHeatmapGrid(res.data.grid || []);
    } catch (err) {
      console.error('Heatmap error:', err);
    } finally {
      setHeatmapLoading(false);
    }
  }, [getProviderToken]);

  useEffect(() => {
    fetchDashboardData();
    fetchHeatmap();
  }, [fetchDashboardData, fetchHeatmap]);

  // ---- Task helpers ----
  // Checklist shows actionable tasks (todo / in-progress) and items checked off during this session
  const allTasks = tasks;
  const checklistTasks = tasks.filter((t) => t.colId === 'todo' || t.colId === 'in-progress' || !t.colId || sessionCompletedIds.has(t.id));
  const doneTasks = tasks.filter((t) => t.colId === 'done');

  const toggleTask = (id) => {
    let movedTask = null;
    const updated = tasks.map((t) => {
      if (t.id === id) {
        const nextCol = t.colId === 'done' ? 'todo' : 'done';
        movedTask = { ...t, colId: nextCol };
        return movedTask;
      }
      return t;
    });

    setSessionCompletedIds((prev) => {
      const nextSet = new Set(prev);
      if (movedTask?.colId === 'done') {
        nextSet.add(id);
      } else {
        nextSet.delete(id);
      }
      return nextSet;
    });

    store.setTasks(updated);
    setTasks(updated);

    if (movedTask) {
      store.apiPut(`/api/tasks/${id}`, movedTask).catch((err) => console.warn('Failed to update task:', err.message));
    }
  };

  const addQuickTask = () => {
    if (!newTaskLabel.trim()) return;
    const newTask = {
      id: `t${Date.now()}`,
      title: newTaskLabel.trim(),
      priority: 'medium',
      tags: [],
      assignee: 'JD',
      colId: 'todo',
      createdAt: new Date().toISOString()
    };
    const updated = [...tasks, newTask];
    store.setTasks(updated);
    setTasks(updated);
    setNewTaskLabel('');
    setShowAddTask(false);
    showToast('Task added!');

    store.apiPost('/api/tasks', newTask).catch((err) => console.warn('Failed to save quick task:', err.message));
  };

  // ---- Habit helpers ----
  // Today's completions: index 3*7 + todayIdx (week 4, current day)
  const todayHabitProgress = habits.map((h) => {
    const todayFlatIdx = 3 * 7 + todayIdx;
    const done = h.completions?.[todayFlatIdx] || false;
    return { ...h, todayDone: done };
  });

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(null), 2500); };

  // ---- Derived stats ----
  const checkedToday = tasks.filter((t) => t.colId === 'done').length;
  const totalTaskCount = allTasks.length;

  const stats = [
    { label: 'Commits Today', value: dbData?.stats?.commitsToday ?? '—', change: `+${dbData?.stats?.commitsToday ?? 0}`, color: 'var(--color-accent-cyan)' },
    { label: 'Open PRs', value: dbData?.stats?.openPRs ?? '—', change: `+${dbData?.stats?.openPRs ?? 0}`, color: 'var(--color-accent-purple)' },
    { label: 'Tasks Done', value: `${checkedToday}/${totalTaskCount}`, change: totalTaskCount > 0 ? `${Math.round((checkedToday / totalTaskCount) * 100)}%` : '0%', color: 'var(--color-accent-green)' },
    { label: 'Total Repos', value: dbData?.stats?.totalRepos ?? '—', change: 'Live', color: 'var(--color-accent-orange)' },
  ];

  return (
    <div className="flex flex-col h-full bg-[#000000] text-[#e2e8f0]">
      <TopBar
        title="Dashboard"
        subtitle={`Good morning, ${dbData?.profile?.name || 'Developer'} — here's your overview`}
        actions={
          <>
            <button className="btn-primary flex items-center gap-2" onClick={async () => {
              fetchDashboardData();
              fetchHeatmap();
            }}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              Sync Stats
            </button>
          </>
        }
      />

      <div className="flex-1 overflow-y-auto p-8 space-y-6">
        {/* Loading */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-40 gap-3">
            <RefreshCw size={24} className="text-[#4FC3F7] animate-spin" />
            <p className="text-xs text-[#64748b]">Loading synchronized workspace details...</p>
          </div>
        )}

        {/* Token missing warning */}
        {!loading && tokenMissing && (
          <div className="flex flex-col items-center justify-center py-24 gap-4">
            <div className="w-12 h-12 rounded-xl flex items-center justify-center border border-[#FFAB40]/20 bg-[#FFAB40]/5">
              <AlertCircle size={22} className="text-[#FFAB40]" />
            </div>
            <div className="text-center">
              <p className="text-sm font-semibold text-white mb-1">GitHub token not found</p>
              <p className="text-xs text-[#64748b] max-w-xs">Your session doesn't have a GitHub access token. Please sign out and log in again.</p>
            </div>
            <button onClick={() => supabase.auth.signOut()} className="btn-primary text-xs px-4 py-2">
              Sign out &amp; reconnect
            </button>
          </div>
        )}

        {!loading && (
          <>
            {/* Stat Cards */}
            <div className="grid grid-cols-4 gap-4">
              {stats.map((s) => (
                <div key={s.label} className="card relative overflow-hidden"
                  style={{ boxShadow: `0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, ${s.color} 15%, transparent)` }}>
                  <div className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: `linear-gradient(90deg, transparent, ${s.color}, transparent)` }} />
                  <div className="absolute -top-4 -right-4 w-20 h-20 rounded-full pointer-events-none"
                    style={{ background: `radial-gradient(circle, color-mix(in srgb, ${s.color} 8%, transparent) 0%, transparent 70%)` }} />
                  <p className="text-xs font-medium" style={{ color: '#64748b' }}>{s.label}</p>
                  <p className="text-3xl font-bold text-white mt-2 mb-1">{s.value}</p>
                  <span className="text-xs font-medium px-1.5 py-0.5 rounded"
                    style={{ background: `color-mix(in srgb, ${s.color} 10%, transparent)`, color: s.color }}>
                    {s.change}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-6">
              {/* Activity Feed */}
              <div className="col-span-1 card relative overflow-hidden" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, var(--color-accent-cyan) 15%, transparent)' }}>
                <div className="absolute top-0 left-0 right-0 h-px"
                  style={{ background: 'linear-gradient(90deg, transparent, var(--color-accent-cyan), transparent)' }} />
                <h3 className="text-sm font-semibold text-white mb-4">Live Activity Feed</h3>
                <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1">
                  {!dbData?.activity || dbData.activity.length === 0 ? (
                    <div className="text-center py-10 text-xs text-[#64748b]">No recent git activities found.</div>
                  ) : (
                    dbData.activity.map((a, i) => {
                      const Icon = iconMap[a.type] || GitCommit;
                      return (
                        <div key={i} className="flex items-start gap-3 group">
                          <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                            style={{ background: 'color-mix(in srgb, var(--color-accent-cyan) 10%, transparent)' }}>
                            <Icon size={12} style={{ color: 'var(--color-accent-cyan)' }} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs" style={{ color: '#cbd5e1' }}>
                              {a.text}{' '}
                              <span className="font-semibold text-white">{a.repo}</span>
                            </p>
                            <p className="text-[10px] mt-1" style={{ color: '#64748b' }}>{a.time}</p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Center: AI Insight + Heatmap */}
              <div className="col-span-1 space-y-4">
                {/* AI Summary */}
                <div className="card relative overflow-hidden"
                  style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, var(--color-accent-purple) 20%, transparent)' }}>
                  <div className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, var(--color-accent-purple), transparent)' }} />
                  <div className="flex items-center gap-2 mb-3">
                    <Sparkles size={14} style={{ color: 'var(--color-accent-purple)' }} />
                    <h3 className="text-sm font-semibold text-white">AI Assistant</h3>
                  </div>
                  
                  <p className="text-xs leading-relaxed text-[#cbd5e1] font-medium italic">
                    {aiSummary ? `"${aiSummary}"` : 'No insights generated yet. Go to the AI Summary page to generate.'}
                  </p>
                </div>

                {/* Commit Heatmap — real data, GitHub-style B&W */}
                <div className="card relative overflow-hidden"
                  style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(255,255,255,0.04)' }}>
                  <div className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.15), transparent)' }} />
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-medium uppercase tracking-widest" style={{ color: '#475569' }}>Contribution Activity</span>
                    {heatmapLoading && <RefreshCw size={11} className="text-[#94a3b8] animate-spin" />}
                  </div>
                  <CommitHeatmap grid={heatmapGrid} />
                </div>

              </div>

              {/* Right: Tasks + Habits */}
              <div className="col-span-1 space-y-4">
                {/* Today's Checklist — from Tasks page */}
                <div className="card relative overflow-hidden"
                  style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, var(--color-accent-green) 15%, transparent)' }}>
                  <div className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, var(--color-accent-green), transparent)' }} />
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-white">Today's Checklist</h3>
                    <div className="flex items-center gap-2">
                      <span className="text-xs" style={{ color: '#64748b' }}>{checkedToday}/{totalTaskCount}</span>
                      <a href="/tasks" className="text-[10px] flex items-center gap-0.5 hover:text-[#4FC3F7] transition-colors" style={{ color: '#475569' }}>
                        <ExternalLink size={9} /> Manage
                      </a>
                    </div>
                  </div>

                  {checklistTasks.length === 0 ? (
                    allTasks.length > 0 ? (
                      <p className="text-xs text-center py-4 font-medium" style={{ color: 'var(--color-accent-green)' }}>All tasks completed! Great job.</p>
                    ) : (
                      <p className="text-xs text-center py-4" style={{ color: '#475569' }}>No tasks yet. Add some from the Tasks page!</p>
                    )
                  ) : (
                    <div className="space-y-2.5 max-h-[180px] overflow-y-auto pr-1">
                      {checklistTasks.slice(0, 8).map((t) => {
                        const isDone = t.colId === 'done';
                        return (
                          <button key={t.id} onClick={() => toggleTask(t.id)}
                            className="flex items-center gap-2.5 w-full text-left group">
                            {isDone
                              ? <CheckCircle2 size={15} style={{ color: 'var(--color-accent-green)' }} />
                              : <Circle size={15} style={{ color: '#475569' }} className="group-hover:text-slate-300 transition-colors" />}
                            <span className={`text-xs flex-1 transition-all ${isDone ? 'line-through' : ''}`}
                              style={{ color: isDone ? '#475569' : '#cbd5e1' }}>
                              {t.title}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {showAddTask ? (
                    <div className="mt-3 flex gap-2">
                      <input className="input flex-1 text-xs py-1" placeholder="Task name..."
                        value={newTaskLabel} autoFocus
                        onChange={(e) => setNewTaskLabel(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') addQuickTask(); if (e.key === 'Escape') setShowAddTask(false); }} />
                      <button onClick={addQuickTask} className="btn-primary text-xs py-1 px-2">Add</button>
                      <button onClick={() => setShowAddTask(false)} className="btn-secondary text-xs py-1 px-2"><X size={12} /></button>
                    </div>
                  ) : (
                    <button onClick={() => setShowAddTask(true)}
                      className="mt-3 flex items-center gap-1.5 text-xs transition-colors"
                      style={{ color: '#475569' }}>
                      <Plus size={12} /> Add task
                    </button>
                  )}

                  <div className="mt-3">
                    <div className="progress-bar">
                      <div className="progress-fill transition-all duration-500"
                        style={{ width: `${totalTaskCount > 0 ? (checkedToday / totalTaskCount) * 100 : 0}%`, background: 'var(--color-accent-green)' }} />
                    </div>
                  </div>
                </div>

                {/* Habits Today — from HabitTracker page */}
                <div className="card relative overflow-hidden"
                  style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, var(--color-accent-pink) 15%, transparent)' }}>
                  <div className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, var(--color-accent-pink), transparent)' }} />
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-white">Habits Today</h3>
                    <a href="/habits" className="text-[10px] flex items-center gap-0.5 hover:text-[#4FC3F7] transition-colors" style={{ color: '#475569' }}>
                      <ExternalLink size={9} /> Manage
                    </a>
                  </div>

                  {todayHabitProgress.length === 0 ? (
                    <p className="text-xs text-center py-4" style={{ color: '#475569' }}>No habits yet. Add some from the Habit Tracker!</p>
                  ) : (
                    <div className="space-y-3">
                      {todayHabitProgress.slice(0, 5).map((h) => {
                        const thisWeekDone = Array.from({ length: 7 }, (_, i) => h.completions?.[3 * 7 + i] || false).filter(Boolean).length;
                        const pct = Math.round((thisWeekDone / 7) * 100);
                        return (
                          <div key={h.id}>
                            <div className="flex justify-between mb-1 items-center">
                              <div className="flex items-center gap-1.5">
                                <div className="w-1.5 h-1.5 rounded-full" style={{ background: h.color }} />
                                <span className="text-xs" style={{ color: '#94a3b8' }}>{h.name}</span>
                                {h.todayDone && (
                                  <CheckCircle2 size={10} style={{ color: '#A5D6A7' }} />
                                )}
                              </div>
                              <span className="text-xs font-medium" style={{ color: h.color }}>{pct}%</span>
                            </div>
                            <div className="progress-bar">
                              <div className="progress-fill transition-all duration-500"
                                style={{ width: `${pct}%`, background: h.color }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
