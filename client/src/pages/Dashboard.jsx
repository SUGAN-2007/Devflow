import { useState, useEffect, useCallback } from 'react';
import { GitCommit, Star, AlertCircle, Clock, Sparkles, CheckCircle2, Circle, Plus, X, RefreshCw, ExternalLink } from 'lucide-react';
import axios from 'axios';
import { supabase } from '../supabase';
import { store } from '../store';
import TopBar from '../components/TopBar';
import { API_BASE_URL } from '../config';
import { useSWR, useUserId, getCacheKey } from '../hooks/useSWR';
import SyncIndicator from '../components/SyncIndicator';
import LoadingSkeleton from '../components/LoadingSkeleton';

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
  const userId = useUserId();
  const cacheKey = getCacheKey(userId, 'dashboard');

  const getInitialHabits = () => {
    try {
      const saved = localStorage.getItem('gl_habits2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [
      { id: "h1", name: "Sleep 7 hrs", emoji: "😴", color: "var(--color-accent-cyan)", target: "7h | 7" },
      { id: "h2", name: "3L Water", emoji: "💧", color: "var(--color-accent-green)", target: "3L | 7" },
      { id: "h3", name: "10,000 Steps", emoji: "🚶", color: "var(--color-accent-orange)", target: "10k | 7" },
      { id: "h4", name: "Workout 30 mins", emoji: "💪", color: "var(--color-accent-purple)", target: "30m | 4" },
    ];
  };

  const getInitialLogs = () => {
    try {
      const saved = localStorage.getItem('gl_logs2');
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  };

  const getProviderToken = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.provider_token || localStorage.getItem('provider_token') || '';
    if (token && token !== localStorage.getItem('provider_token')) {
      localStorage.setItem('provider_token', token);
    }
    return token;
  }, []);

  const [tokenMissing, setTokenMissing] = useState(false);
  const [toast, setToast] = useState(null);
  const [showAddTask, setShowAddTask] = useState(false);
  const [newTaskLabel, setNewTaskLabel] = useState('');
  const [newTaskColId, setNewTaskColId] = useState('todo');
  const [sessionCompletedIds, setSessionCompletedIds] = useState(new Set());

  // Unified Dashboard SWR Fetcher
  const fetchDashboardAll = useCallback(async () => {
    const token = await getProviderToken();
    if (!token) {
      setTokenMissing(true);
      throw new Error('No GitHub token');
    }
    setTokenMissing(false);

    const [statsRes, heatmapRes, tasksData, habitsData, settingsData, reportRes] = await Promise.all([
      axios.get(`${API_BASE_URL}/api/github/dashboard`, {
        headers: { 'x-provider-token': token }
      }),
      axios.get(`${API_BASE_URL}/api/github/heatmap`, {
        headers: { 'x-provider-token': token }
      }).catch(() => ({ data: { grid: [] } })),
      store.apiGet('/api/tasks', () => store.getTasks()).catch(() => store.getTasks()),
      store.apiGet('/api/habits', () => getInitialHabits()).catch(() => getInitialHabits()),
      store.apiGet('/api/settings', () => ({})).catch(() => ({})),
      store.apiGet('/api/ai/report?type=daily', () => null).catch(() => null)
    ]);

    const rawTasks = Array.isArray(tasksData) && tasksData.length > 0 ? tasksData : store.getTasks();
    const resolvedTasks = (Array.isArray(rawTasks) ? rawTasks : []).map((t) => {
      const colId = t.colId || t.col_id || 'todo';
      return { ...t, colId, col_id: colId };
    });
    const resolvedHabits = Array.isArray(habitsData) && habitsData.length > 0 ? habitsData : getInitialHabits();
    const resolvedLogs = settingsData?.habit_logs || getInitialLogs();
    const resolvedAiSummary = reportRes?.report?.content || settingsData?.ai_summary || store.getAiSummary() || '';

    return {
      dbData: statsRes.data,
      heatmapGrid: heatmapRes.data?.grid || [],
      tasks: resolvedTasks,
      habitsList: resolvedHabits,
      habitLogs: resolvedLogs,
      aiSummary: resolvedAiSummary,
    };
  }, [getProviderToken]);

  const { data: dashboardData, loading, updating, syncError, refresh, mutate } = useSWR(
    cacheKey,
    fetchDashboardAll,
    { ttl: 10 * 60 * 1000 }
  );

  const dbData = dashboardData?.dbData || null;
  const heatmapGrid = dashboardData?.heatmapGrid || [];
  const rawTasks = dashboardData?.tasks || store.getTasks();
  const tasks = (Array.isArray(rawTasks) ? rawTasks : []).map((t) => {
    const colId = t.colId || t.col_id || 'todo';
    return { ...t, colId, col_id: colId };
  });
  const habitsList = dashboardData?.habitsList || getInitialHabits();
  const habitLogs = dashboardData?.habitLogs || getInitialLogs();
  const aiSummary = dashboardData?.aiSummary || store.getAiSummary();

  useEffect(() => {
    const onStorage = (e) => {
      if (!e || e.key === 'devflow_tasks' || e.key === 'gl_habits2' || e.key === 'gl_logs2' || e.key === 'devflow_ai_summary') {
        const storedTasks = store.getTasks().map((t) => {
          const colId = t.colId || t.col_id || 'todo';
          return { ...t, colId, col_id: colId };
        });
        mutate((prev) => ({
          ...prev,
          tasks: storedTasks,
          habitsList: getInitialHabits(),
          habitLogs: getInitialLogs(),
          aiSummary: store.getAiSummary()
        }));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [mutate]);

  const inProgressTasks = tasks.filter((t) => t.colId === 'in-progress' && !sessionCompletedIds.has(t.id));
  const todoTasks = tasks.filter((t) => t.colId === 'todo' && !sessionCompletedIds.has(t.id));
  const sessionDoneTasks = tasks.filter((t) => t.colId === 'done' && sessionCompletedIds.has(t.id));

  // Active tasks for home dashboard (In Progress + To Do + completed in this session)
  const activeTasksList = [...inProgressTasks, ...todoTasks, ...sessionDoneTasks];
  const activeTaskCount = inProgressTasks.length + todoTasks.length + sessionDoneTasks.length;
  const completedTodayCount = sessionDoneTasks.length;
  const activeDonePct = activeTaskCount > 0 ? `${Math.round((completedTodayCount / activeTaskCount) * 100)}%` : '0%';

  const toggleTask = (id) => {
    let movedTask = null;
    const updated = tasks.map((t) => {
      if (t.id === id) {
        const nextCol = t.colId === 'done' ? (t.previousColId || 'todo') : 'done';
        movedTask = { ...t, colId: nextCol, col_id: nextCol, previousColId: t.colId };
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
    mutate((prev) => ({ ...prev, tasks: updated }), false);

    if (movedTask) {
      store.apiPut(`/api/tasks/${id}`, movedTask).catch((err) => console.warn('Failed to update task:', err.message));
    }
  };

  const addQuickTask = () => {
    if (!newTaskLabel.trim()) return;
    const newTask = {
      id: `t${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      title: newTaskLabel.trim(),
      priority: 'medium',
      tags: [],
      assignee: 'JD',
      colId: newTaskColId || 'todo',
      createdAt: new Date().toISOString()
    };
    const currentTasks = store.getTasks().map((t) => ({ ...t, colId: t.colId || t.col_id || 'todo' }));
    const updated = [...currentTasks, newTask];
    store.setTasks(updated);
    setTasks(updated);
    setNewTaskLabel('');
    setShowAddTask(false);
    showToast('Task added!');

    store.apiPost('/api/tasks', newTask).catch((err) => console.warn('Failed to save quick task:', err.message));
  };

  const getTodayKey = () => new Date().toISOString().split("T")[0];

  const toggleHabitToday = async (habitId) => {
    const todayKey = getTodayKey();
    const currentDayLog = habitLogs[todayKey] || {};
    const isDone = !currentDayLog[habitId];
    const updatedDayLog = { ...currentDayLog, [habitId]: isDone };
    const updatedLogs = { ...habitLogs, [todayKey]: updatedDayLog };

    setHabitLogs(updatedLogs);
    localStorage.setItem('gl_logs2', JSON.stringify(updatedLogs));
    window.dispatchEvent(new StorageEvent('storage', { key: 'gl_logs2' }));

    try {
      await store.apiPost('/api/settings', { habitLogs: updatedLogs });
    } catch (err) {
      console.warn('Failed to sync habit log to DB:', err.message);
    }
  };

  const todayHabitsDoneCount = habitsList.filter(h => (habitLogs[getTodayKey()] || {})[h.id]).length;
  const todayHabitsPct = habitsList.length > 0 ? Math.round((todayHabitsDoneCount / habitsList.length) * 100) : 0;

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(null), 2500); };

  const stats = [
    { label: 'Commits Today', value: dbData?.stats?.commitsToday ?? '—', change: `+${dbData?.stats?.commitsToday ?? 0}`, color: 'var(--color-accent-cyan)' },
    { label: 'Open PRs', value: dbData?.stats?.openPRs ?? '—', change: `+${dbData?.stats?.openPRs ?? 0}`, color: 'var(--color-accent-purple)' },
    {
      label: 'Tasks Status',
      value: `${completedTodayCount}/${activeTaskCount}`,
      change: activeDonePct,
      color: 'var(--color-accent-green)',
      breakdown: {
        todo: todoTasks.length,
        inProgress: inProgressTasks.length,
      }
    },
    { label: 'Total Repos', value: dbData?.stats?.totalRepos ?? '—', change: 'Live', color: 'var(--color-accent-orange)' },
  ];

  return (
    <div className="flex flex-col h-full bg-[#000000] text-[#e2e8f0]">
      <SyncIndicator updating={updating} syncError={syncError} />
      <TopBar
        title="Dashboard"
        subtitle={`Good morning, ${dbData?.profile?.name || 'Developer'} — here's your overview`}
        actions={
          <>
            <button className="btn-primary flex items-center gap-2" onClick={() => refresh()}>
              <RefreshCw size={14} className={updating ? 'animate-spin' : ''} /> Refresh
            </button>
          </>
        }
      />

      {loading && !dashboardData && !tokenMissing ? (
        <LoadingSkeleton />
      ) : (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-4 sm:space-y-6">
          {tokenMissing && (
            <div className="card text-center py-10 border border-[#FFAB40]/20 bg-[#FFAB40]/5 rounded-xl">
              <p className="text-sm font-semibold text-white mb-2">GitHub integration token missing</p>
              <p className="text-xs text-[#64748b] mb-4">Please log in again through GitHub to sync activities.</p>
            </div>
          )}

        {!tokenMissing && (
          <>
            {/* Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {stats.map((s, idx) => (
                <div key={s.label} className="card relative overflow-hidden"
                  style={{
                    boxShadow: `0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, ${s.color} 20%, transparent)`,
                    animationDelay: `${idx * 60}ms`,
                  }}>
                  <div className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: `linear-gradient(90deg, transparent, ${s.color}, transparent)` }} />
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs" style={{ color: '#64748b' }}>{s.label}</span>
                    <span className="badge" style={{ background: `color-mix(in srgb, ${s.color} 10%, transparent)`, color: s.color, border: `1px solid color-mix(in srgb, ${s.color} 20%, transparent)` }}>
                      {s.change}
                    </span>
                  </div>
                  <p className="text-2xl font-bold text-white tracking-tight">{s.value}</p>
                  {s.breakdown && (
                    <div className="flex items-center gap-2 mt-1.5 text-[10px] text-[#94a3b8]">
                      <span className="flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#94a3b8]" />
                        {s.breakdown.todo} To Do
                      </span>
                      <span>·</span>
                      <span className="flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-accent-cyan)]" />
                        {s.breakdown.inProgress} Progress
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Main grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
              {/* Left 2 cols */}
              <div className="col-span-1 lg:col-span-2 space-y-4">
                {/* AI Summary Banner */}
                <div className="card relative overflow-hidden"
                  style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, var(--color-accent-purple) 20%, transparent)' }}>
                  <div className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, var(--color-accent-purple), transparent)' }} />
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-md flex items-center justify-center"
                        style={{ background: 'color-mix(in srgb, var(--color-accent-purple) 15%, transparent)' }}>
                        <Sparkles size={13} style={{ color: 'var(--color-accent-purple)' }} />
                      </div>
                      <h3 className="text-xs font-semibold text-white">Daily AI Insight</h3>
                    </div>
                    <span className="text-[10px] text-[#64748b]">Summary</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#cbd5e1] italic">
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
                    {updating && <RefreshCw size={11} className="text-[#94a3b8] animate-spin" />}
                  </div>
                  <CommitHeatmap grid={heatmapGrid} />
                </div>
              </div>

              {/* Right Col: Tasks + Habits */}
              <div className="col-span-1 space-y-4">
                {/* Today's Checklist */}
                <div className="card relative overflow-hidden"
                  style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, var(--color-accent-green) 15%, transparent)' }}>
                  <div className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, var(--color-accent-green), transparent)' }} />
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-white">Today's Checklist</h3>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium" style={{ color: '#64748b' }}>
                        {inProgressTasks.length + todoTasks.length} active
                      </span>
                      <a href="/tasks" className="text-[10px] flex items-center gap-0.5 hover:text-[#4FC3F7] transition-colors" style={{ color: '#475569' }}>
                        <ExternalLink size={9} /> Manage
                      </a>
                    </div>
                  </div>

                  {inProgressTasks.length === 0 && todoTasks.length === 0 && sessionDoneTasks.length === 0 ? (
                    <p className="text-xs text-center py-4" style={{ color: '#475569' }}>No tasks in To Do or In Progress. Add some from the Tasks page!</p>
                  ) : (
                    <div className="space-y-3.5 max-h-[240px] overflow-y-auto pr-1">
                      {/* In Progress Section */}
                      {inProgressTasks.length > 0 && (
                        <div className="space-y-1.5 p-2 rounded-xl bg-white/[0.02] border border-white/[0.04]">
                          <div className="flex items-center justify-between pb-1 border-b border-white/[0.03]">
                            <div className="flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#CE93D8' }} />
                              <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: '#CE93D8' }}>
                                In Progress
                              </span>
                            </div>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold" style={{ background: 'rgba(206, 147, 216, 0.15)', color: '#CE93D8' }}>
                              {inProgressTasks.length}
                            </span>
                          </div>
                          {inProgressTasks.map((t) => (
                            <button key={t.id} onClick={() => toggleTask(t.id)}
                              className="flex items-center gap-2.5 w-full text-left p-1.5 rounded-lg hover:bg-white/[0.04] transition-all group">
                              <Circle size={14} style={{ color: '#CE93D8' }} className="group-hover:scale-110 transition-transform flex-shrink-0" />
                              <span className="text-xs flex-1 text-[#e2e8f0] font-medium">{t.title}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* To Do Section */}
                      {todoTasks.length > 0 && (
                        <div className="space-y-1.5 p-2 rounded-xl bg-white/[0.02] border border-white/[0.04]">
                          <div className="flex items-center justify-between pb-1 border-b border-white/[0.03]">
                            <div className="flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#CE93D8' }} />
                              <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: '#CE93D8' }}>
                                To Do
                              </span>
                            </div>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold" style={{ background: 'rgba(206, 147, 216, 0.15)', color: '#CE93D8' }}>
                              {todoTasks.length}
                            </span>
                          </div>
                          {todoTasks.map((t) => (
                            <button key={t.id} onClick={() => toggleTask(t.id)}
                              className="flex items-center gap-2.5 w-full text-left p-1.5 rounded-lg hover:bg-white/[0.04] transition-all group">
                              <Circle size={14} style={{ color: '#64748b' }} className="group-hover:text-[#CE93D8] transition-colors flex-shrink-0" />
                              <span className="text-xs flex-1 text-[#cbd5e1]">{t.title}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Completed Section (checked in this session) */}
                      {sessionDoneTasks.length > 0 && (
                        <div className="space-y-1 pt-1 border-t border-white/[0.04]">
                          <div className="flex items-center gap-1.5 pb-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-accent-green)]" />
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-accent-green)]">
                              Completed ({sessionDoneTasks.length})
                            </span>
                          </div>
                          {sessionDoneTasks.map((t) => (
                            <button key={t.id} onClick={() => toggleTask(t.id)}
                              className="flex items-center gap-2.5 w-full text-left p-1.5 rounded-lg hover:bg-white/[0.03] transition-all group">
                              <CheckCircle2 size={14} style={{ color: 'var(--color-accent-green)' }} className="flex-shrink-0" />
                              <span className="text-xs flex-1 line-through text-[#64748b]">{t.title}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {showAddTask ? (
                    <div className="mt-3 flex flex-col gap-2 p-2 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                      <input className="input flex-1 text-xs py-1" placeholder="Task name..."
                        value={newTaskLabel} autoFocus
                        onChange={(e) => setNewTaskLabel(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') addQuickTask(); if (e.key === 'Escape') setShowAddTask(false); }} />
                      <div className="flex items-center gap-2">
                        <select className="input text-[11px] py-1 flex-1" value={newTaskColId} onChange={(e) => setNewTaskColId(e.target.value)}>
                          <option value="todo">To Do</option>
                          <option value="in-progress">In Progress</option>
                        </select>
                        <button onClick={addQuickTask} className="btn-primary text-xs py-1 px-3">Add</button>
                        <button onClick={() => setShowAddTask(false)} className="btn-secondary text-xs py-1 px-2"><X size={12} /></button>
                      </div>
                    </div>
                  ) : (
                    <button onClick={() => setShowAddTask(true)}
                      className="mt-3 flex items-center gap-1.5 text-xs transition-colors hover:text-white"
                      style={{ color: '#475569' }}>
                      <Plus size={12} /> Add task
                    </button>
                  )}

                  <div className="mt-3">
                    <div className="progress-bar">
                      <div className="progress-fill transition-all duration-500"
                        style={{ width: `${activeTaskCount > 0 ? (completedTodayCount / activeTaskCount) * 100 : 0}%`, background: 'var(--color-accent-green)' }} />
                    </div>
                  </div>
                </div>

                {/* Habits Today — exact Today's Log layout (no scroll) */}
                <div className="card relative overflow-hidden"
                  style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, var(--color-accent-pink) 15%, transparent)' }}>
                  <div className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, var(--color-accent-pink), transparent)' }} />
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-white">Habits Today</h3>
                    <div className="flex items-center gap-2">
                      <span className="text-xs" style={{ color: '#64748b' }}>{todayHabitsDoneCount}/{habitsList.length}</span>
                      <a href="/habits" className="text-[10px] flex items-center gap-0.5 hover:text-[#4FC3F7] transition-colors" style={{ color: '#475569' }}>
                        <ExternalLink size={9} /> Manage
                      </a>
                    </div>
                  </div>

                  {habitsList.length === 0 ? (
                    <p className="text-xs text-center py-4" style={{ color: '#475569' }}>No habits yet. Add some from the Habit Tracker!</p>
                  ) : (
                    <div className="space-y-1.5">
                      {habitsList.map((h) => {
                        const todayKey = getTodayKey();
                        const isDone = !!(habitLogs[todayKey] || {})[h.id];
                        return (
                          <button
                            key={h.id}
                            onClick={() => toggleHabitToday(h.id)}
                            className="w-full flex items-center gap-2.5 p-2 rounded-xl transition-all text-left cursor-pointer group"
                            style={{
                              background: isDone ? `color-mix(in srgb, ${h.color} 12%, transparent)` : 'rgba(255,255,255,0.02)',
                              border: `1px solid ${isDone ? `color-mix(in srgb, ${h.color} 30%, transparent)` : 'rgba(255,255,255,0.04)'}`
                            }}
                          >
                            <div
                              className="w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 transition-all"
                              style={{
                                border: `1.5px solid ${isDone ? h.color : 'color-mix(in srgb, ' + h.color + ' 40%, transparent)'}`,
                                background: isDone ? `color-mix(in srgb, ${h.color} 20%, transparent)` : 'transparent',
                                boxShadow: isDone ? `0 0 8px color-mix(in srgb, ${h.color} 35%, transparent)` : 'none'
                              }}
                            >
                              {isDone && <span style={{ color: h.color, fontSize: 11, fontWeight: 800, lineHeight: 1 }}>✓</span>}
                            </div>
                            <span
                              className="text-xs transition-colors flex-1"
                              style={{
                                color: isDone ? h.color : '#cbd5e1',
                                fontWeight: isDone ? 600 : 400
                              }}
                            >
                              {h.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="mt-3">
                    <div className="progress-bar">
                      <div className="progress-fill transition-all duration-500"
                        style={{ width: `${todayHabitsPct}%`, background: 'var(--color-accent-purple)' }} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
      )}

      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </div>
  );
}
