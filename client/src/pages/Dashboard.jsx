import { useState, useEffect, useCallback, useMemo } from 'react';
import { GitCommit, Star, AlertCircle, Clock, Sparkles, CheckCircle2, Circle, Plus, X, RefreshCw, ExternalLink, TrendingUp, Flame, Zap, BarChart2 } from 'lucide-react';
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

// ---------- Commit Heatmap (52-Week Theme-Matched Calendar + Velocity Chart) ----------
const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const DAY_LABELS  = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

function CommitHeatmap({ grid }) {
  const CELL = 10;   // px per cell
  const GAP  = 3;    // px gap
  const [hoveredCell, setHoveredCell] = useState(null);
  const [hoveredBar, setHoveredBar] = useState(null);

  // Read active appearance accent from settings/localStorage
  const rawAccent = typeof window !== 'undefined' ? (localStorage.getItem('devflow_accent') || '#A5D6A7') : '#A5D6A7';
  const accent = (rawAccent.includes('gradient') || !rawAccent) ? '#A5D6A7' : rawAccent;

  // Guarantee a full 52-week (364 days) dataset so heatmap spans properly
  const fullGrid = useMemo(() => {
    if (!grid || grid.length === 0) return [];
    if (grid.length >= 364) return grid;

    // Pad backwards to 364 days if fewer days provided
    const padded = [];
    const firstDate = new Date((grid[0]?.date || new Date().toISOString().split('T')[0]) + 'T00:00:00');
    const needed = 364 - grid.length;
    for (let i = needed; i > 0; i--) {
      const d = new Date(firstDate);
      d.setDate(d.getDate() - i);
      padded.push({ date: d.toISOString().split('T')[0], count: 0 });
    }
    return [...padded, ...grid];
  }, [grid]);

  // Dynamic theme-matched palette with high opacity & contrast
  const getColorStyle = (count) => {
    if (count <= 0) {
      return {
        background: '#1d1d22',
        border: '1px solid rgba(255, 255, 255, 0.08)',
      };
    }
    if (count <= 2) {
      return {
        background: `color-mix(in srgb, ${accent} 45%, #18181d)`,
        border: `1px solid color-mix(in srgb, ${accent} 60%, transparent)`,
      };
    }
    if (count <= 5) {
      return {
        background: `color-mix(in srgb, ${accent} 70%, #18181d)`,
        border: `1px solid color-mix(in srgb, ${accent} 80%, transparent)`,
      };
    }
    if (count <= 9) {
      return {
        background: `color-mix(in srgb, ${accent} 90%, #18181d)`,
        border: `1px solid ${accent}`,
      };
    }
    return {
      background: accent,
      border: '1px solid #ffffff',
      boxShadow: `0 0 12px color-mix(in srgb, ${accent} 70%, transparent)`,
    };
  };

  // Calculate analytics & trends from commit grid
  const stats = useMemo(() => {
    if (!fullGrid || fullGrid.length === 0) {
      return {
        currentStreak: 0,
        longestStreak: 0,
        weeklyAvg: '0.0',
        busiestDay: '—',
        weeklyTrend: [],
      };
    }

    const nonNegative = fullGrid.filter((d) => d && d.count >= 0);

    // 1. Calculate streaks
    let currentStreak = 0;
    let tempStreak = 0;
    let longestStreak = 0;

    for (let i = 0; i < nonNegative.length; i++) {
      if (nonNegative[i].count > 0) {
        tempStreak++;
        if (tempStreak > longestStreak) longestStreak = tempStreak;
      } else {
        tempStreak = 0;
      }
    }

    for (let i = nonNegative.length - 1; i >= 0; i--) {
      if (nonNegative[i].count > 0) {
        currentStreak++;
      } else if (i === nonNegative.length - 1) {
        continue;
      } else {
        break;
      }
    }

    // 2. Day of week distribution (Mon=0 ... Sun=6)
    const dayCounts = [0, 0, 0, 0, 0, 0, 0];
    nonNegative.forEach((d) => {
      if (d.date && d.count > 0) {
        const dow = (new Date(d.date + 'T00:00:00').getDay() + 6) % 7;
        dayCounts[dow] += d.count;
      }
    });
    const maxDayIdx = dayCounts.indexOf(Math.max(...dayCounts));
    const busiestDay = Math.max(...dayCounts) > 0 ? DAY_LABELS[maxDayIdx] : '—';

    // 3. Weekly trend for last 12 weeks
    const totalCommits = nonNegative.reduce((s, d) => s + (d.count > 0 ? d.count : 0), 0);
    const totalWeeks = Math.max(Math.ceil(nonNegative.length / 7), 1);
    const weeklyAvg = (totalCommits / totalWeeks).toFixed(1);

    const weeklyTrend = [];
    for (let i = 0; i < nonNegative.length; i += 7) {
      const chunk = nonNegative.slice(i, i + 7);
      const sum = chunk.reduce((s, d) => s + (d.count > 0 ? d.count : 0), 0);
      const firstDate = chunk[0]?.date ? new Date(chunk[0].date + 'T00:00:00') : null;
      const label = firstDate ? `${MONTH_NAMES[firstDate.getMonth()]} ${firstDate.getDate()}` : `W${weeklyTrend.length + 1}`;
      weeklyTrend.push({ label, sum });
    }

    return {
      currentStreak,
      longestStreak,
      weeklyAvg,
      busiestDay,
      weeklyTrend: weeklyTrend.slice(-12),
    };
  }, [fullGrid]);

  if (!fullGrid || fullGrid.length === 0) {
    return (
      <div className="overflow-x-auto custom-scrollbar pb-2">
        <div className="flex gap-1">
          {Array.from({ length: 52 }).map((_, wi) => (
            <div key={wi} className="flex flex-col gap-1">
              {Array.from({ length: 7 }).map((_, di) => (
                <div key={di} className="rounded-[2px] animate-pulse"
                  style={{ width: CELL, height: CELL, background: '#18181b' }} />
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Pad grid so it starts on a Monday
  const firstDate = new Date(fullGrid[0].date + 'T00:00:00');
  const firstDow = (firstDate.getDay() + 6) % 7; // 0=Mon ... 6=Sun
  const padded = [
    ...Array.from({ length: firstDow }, () => ({ date: '', count: -1 })),
    ...fullGrid,
  ];

  // Split into weeks
  const weeks = [];
  for (let i = 0; i < padded.length; i += 7) {
    weeks.push(padded.slice(i, i + 7));
  }

  const totalCommits = fullGrid.reduce((s, d) => s + (d.count > 0 ? d.count : 0), 0);

  // Build month labels with collision prevention
  const monthLabels = [];
  let lastMonth = -1;
  let lastLabelWeek = -4;

  weeks.forEach((week, wi) => {
    const realDay = week.find((d) => d.date);
    if (!realDay) return;
    const m = new Date(realDay.date + 'T00:00:00').getMonth();
    if (m !== lastMonth && wi - lastLabelWeek >= 3) {
      monthLabels.push({ wi, label: MONTH_NAMES[m] });
      lastMonth = m;
      lastLabelWeek = wi;
    }
  });

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr + 'T00:00:00');
      return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  const gridWidth = weeks.length * (CELL + GAP);
  const maxWeeklySum = Math.max(...stats.weeklyTrend.map((w) => w.sum), 1);

  return (
    <div className="relative select-none space-y-4">
      {/* Top Header: Total Commits + Quick Stats Matrix */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1 border-b border-white/[0.04]">
        <div>
          <h3 className="text-sm font-semibold text-white tracking-tight">
            {totalCommits.toLocaleString()} {totalCommits === 1 ? 'commit' : 'commits'} in the last year
          </h3>
        </div>

        {/* Quick Streak & Velocity Pills */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.03] border border-[#27272B] text-xs">
            <Flame size={12} className="text-[#FFAB40]" />
            <span className="text-[#94a3b8]">Streak:</span>
            <span className="font-semibold text-white">{stats.currentStreak}d</span>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.03] border border-[#27272B] text-xs">
            <Zap size={12} style={{ color: accent }} />
            <span className="text-[#94a3b8]">Best:</span>
            <span className="font-semibold text-white">{stats.longestStreak}d</span>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.03] border border-[#27272B] text-xs">
            <BarChart2 size={12} style={{ color: 'var(--color-cyan)' }} />
            <span className="text-[#94a3b8]">Avg:</span>
            <span className="font-semibold text-white">{stats.weeklyAvg}/w</span>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.03] border border-[#27272B] text-xs">
            <Clock size={12} style={{ color: 'var(--color-accent-purple)' }} />
            <span className="text-[#94a3b8]">Peak:</span>
            <span className="font-semibold text-white">{stats.busiestDay}</span>
          </div>
        </div>
      </div>

      {/* Main 52-Week Heatmap Container */}
      <div className="overflow-x-auto pb-1 custom-scrollbar">
        <div style={{ minWidth: gridWidth + 36 }}>
          {/* Month labels row */}
          <div style={{ display: 'flex', marginLeft: 28, marginBottom: 6, position: 'relative', height: 14 }}>
            {monthLabels.map(({ wi, label }) => (
              <span
                key={`${wi}-${label}`}
                style={{
                  position: 'absolute',
                  left: wi * (CELL + GAP),
                  fontSize: 10,
                  fontWeight: 500,
                  color: '#64748b',
                  lineHeight: '14px',
                  whiteSpace: 'nowrap',
                }}
              >
                {label}
              </span>
            ))}
          </div>

          {/* Grid with day-of-week labels */}
          <div className="flex items-start">
            {/* Day-of-week labels: Mon, Wed, Fri */}
            <div className="flex flex-col pr-2" style={{ gap: GAP }}>
              {DAY_LABELS.map((label, i) => (
                <div key={label} style={{ height: CELL, display: 'flex', alignItems: 'center' }}>
                  <span style={{
                    fontSize: 9,
                    fontWeight: 500,
                    color: i === 0 || i === 2 || i === 4 ? '#64748b' : 'transparent',
                    lineHeight: `${CELL}px`,
                    width: 20,
                    textAlign: 'right',
                  }}>
                    {i === 0 ? 'Mon' : i === 2 ? 'Wed' : i === 4 ? 'Fri' : ''}
                  </span>
                </div>
              ))}
            </div>

            {/* Week columns */}
            <div className="flex" style={{ gap: GAP }}>
              {weeks.map((week, wi) => (
                <div key={wi} className="flex flex-col" style={{ gap: GAP }}>
                  {Array.from({ length: 7 }).map((_, di) => {
                    const day = week[di];
                    const isEmpty = !day || day.count === -1;
                    const count = day?.count || 0;
                    const style = isEmpty ? { background: 'transparent' } : getColorStyle(count);

                    return (
                      <div
                        key={di}
                        style={{
                          width: CELL,
                          height: CELL,
                          borderRadius: 2,
                          ...style,
                          transition: 'transform 0.12s ease, filter 0.12s ease',
                          cursor: isEmpty ? 'default' : 'pointer',
                        }}
                        onMouseEnter={(e) => {
                          if (!isEmpty) {
                            e.currentTarget.style.transform = 'scale(1.35)';
                            e.currentTarget.style.zIndex = '10';
                            const rect = e.currentTarget.getBoundingClientRect();
                            setHoveredCell({
                              date: day.date,
                              count: day.count,
                              x: rect.left + rect.width / 2,
                              y: rect.top - 8,
                            });
                          }
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.transform = 'scale(1)';
                          e.currentTarget.style.zIndex = '1';
                          setHoveredCell(null);
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Footer & Legend */}
          <div className="flex items-center justify-between mt-3 pl-7 pr-1">
            <span className="text-[11px] text-[#64748b] hover:text-[#94a3b8] transition-colors">
              Learn how we count contributions
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-[#64748b]">Less</span>
              {[0, 2, 5, 8, 12].map((lvl, idx) => (
                <div
                  key={idx}
                  style={{
                    width: CELL,
                    height: CELL,
                    borderRadius: 2,
                    ...getColorStyle(lvl),
                  }}
                />
              ))}
              <span className="text-[10px] text-[#64748b]">More</span>
            </div>
          </div>
        </div>
      </div>

      {/* Integrated Weekly Velocity Breakdown Bar Chart */}
      <div className="pt-3 border-t border-white/[0.04]">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold text-white flex items-center gap-1.5">
            <TrendingUp size={13} style={{ color: accent }} /> Weekly Commit Velocity
          </span>
          <span className="text-[10px] text-[#64748b]">Past 12 Weeks</span>
        </div>

        <div className="p-3 rounded-xl bg-white/[0.02] border border-[#27272B]">
          <div className="h-14 flex items-end justify-between gap-2 px-1 pt-1">
            {stats.weeklyTrend.map((w, idx) => {
              const pct = Math.max(Math.round((w.sum / maxWeeklySum) * 100), 8);
              const isHovered = hoveredBar?.idx === idx;
              return (
                <div
                  key={idx}
                  className="flex-1 flex flex-col items-center h-full justify-end group cursor-pointer relative"
                  onMouseEnter={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setHoveredBar({
                      idx,
                      label: w.label,
                      sum: w.sum,
                      x: rect.left + rect.width / 2,
                      y: rect.top - 6,
                    });
                  }}
                  onMouseLeave={() => setHoveredBar(null)}
                >
                  <div
                    className="w-full rounded-t-[3px] transition-all duration-200"
                    style={{
                      height: `${pct}%`,
                      background: isHovered
                        ? accent
                        : `color-mix(in srgb, ${accent} ${w.sum > 0 ? '55%' : '18%'}, #161619)`,
                      border: isHovered ? `1px solid ${accent}` : '1px solid rgba(255,255,255,0.06)',
                      boxShadow: isHovered ? `0 0 10px color-mix(in srgb, ${accent} 50%, transparent)` : 'none',
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-between items-center mt-2 px-1 text-[9px] text-[#64748b] font-medium">
            <span>{stats.weeklyTrend[0]?.label || ''}</span>
            <span>{stats.weeklyTrend[Math.floor(stats.weeklyTrend.length / 2)]?.label || ''}</span>
            <span>{stats.weeklyTrend[stats.weeklyTrend.length - 1]?.label || ''}</span>
          </div>
        </div>
      </div>

      {/* Floating Hover Tooltip for Heatmap */}
      {hoveredCell && (
        <div
          className="fixed z-50 pointer-events-none px-2.5 py-1.5 rounded-md text-xs font-medium text-white shadow-xl -translate-x-1/2 -translate-y-full"
          style={{
            left: hoveredCell.x,
            top: hoveredCell.y,
            background: '#161619',
            border: '1px solid #27272B',
            boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
            whiteSpace: 'nowrap',
          }}
        >
          <span className="font-semibold" style={{ color: accent }}>
            {hoveredCell.count === 0 ? 'No' : hoveredCell.count} {hoveredCell.count === 1 ? 'contribution' : 'contributions'}
          </span>
          <span className="text-[#94a3b8] ml-1.5">on {formatDate(hoveredCell.date)}</span>
        </div>
      )}

      {/* Floating Hover Tooltip for Weekly Velocity Bar */}
      {hoveredBar && (
        <div
          className="fixed z-50 pointer-events-none px-2.5 py-1.5 rounded-md text-xs font-medium text-white shadow-xl -translate-x-1/2 -translate-y-full"
          style={{
            left: hoveredBar.x,
            top: hoveredBar.y,
            background: '#161619',
            border: '1px solid #27272B',
            boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
            whiteSpace: 'nowrap',
          }}
        >
          <span className="font-semibold" style={{ color: accent }}>
            {hoveredBar.sum} {hoveredBar.sum === 1 ? 'commit' : 'commits'}
          </span>
          <span className="text-[#94a3b8] ml-1.5">week of {hoveredBar.label}</span>
        </div>
      )}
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
                <div className="card relative overflow-hidden p-4 sm:p-5 rounded-2xl"
                  style={{
                    background: 'linear-gradient(135deg, rgba(206,147,216,0.03) 0%, #161619 100%)',
                    boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, var(--color-accent-purple) 25%, transparent)'
                  }}>
                  <div className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, var(--color-accent-purple), transparent)' }} />
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg flex items-center justify-center"
                        style={{ background: 'color-mix(in srgb, var(--color-accent-purple) 15%, transparent)', border: '1px solid color-mix(in srgb, var(--color-accent-purple) 25%, transparent)' }}>
                        <Sparkles size={14} style={{ color: 'var(--color-accent-purple)' }} />
                      </div>
                      <h3 className="text-sm font-semibold text-white tracking-tight">Daily AI Insight</h3>
                    </div>
                    <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full"
                      style={{ background: 'color-mix(in srgb, var(--color-accent-purple) 10%, transparent)', color: 'var(--color-accent-purple)', border: '1px solid color-mix(in srgb, var(--color-accent-purple) 20%, transparent)' }}>
                      Summary
                    </span>
                  </div>
                  <p className="text-[13.5px] leading-relaxed text-[#f1f5f9] font-normal">
                    {aiSummary ? aiSummary : 'No insights generated yet. Head over to the AI Summary page to generate your daily breakdown.'}
                  </p>
                </div>

                {/* Commit Heatmap — real data, GitHub-style Emerald Theme */}
                <div className="card relative overflow-hidden p-4 sm:p-5 rounded-2xl"
                  style={{
                    background: '#161619',
                    boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(255,255,255,0.04)'
                  }}>
                  <div className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.15), transparent)' }} />
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-[#64748b]">Contribution Activity</span>
                    {updating && <RefreshCw size={11} className="text-[#94a3b8] animate-spin" />}
                  </div>
                  <CommitHeatmap grid={heatmapGrid} />
                </div>
              </div>

              {/* Right Col: Tasks + Habits */}
              <div className="col-span-1 space-y-4">
                {/* Today's Checklist */}
                <div className="card relative overflow-hidden"
                  style={{ boxShadow: `0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, ${accent} 20%, transparent)` }}>
                  <div className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />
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
                              <span className="w-1.5 h-1.5 rounded-full" style={{ background: accent }} />
                              <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: accent }}>
                                In Progress
                              </span>
                            </div>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold border" style={{ background: `color-mix(in srgb, ${accent} 15%, transparent)`, color: accent, borderColor: `color-mix(in srgb, ${accent} 30%, transparent)` }}>
                              {inProgressTasks.length}
                            </span>
                          </div>
                          {inProgressTasks.map((t) => (
                            <button key={t.id} onClick={() => toggleTask(t.id)}
                              className="flex items-center gap-2.5 w-full text-left p-1.5 rounded-lg hover:bg-white/[0.04] transition-all group">
                              <Circle size={14} style={{ color: accent }} className="group-hover:scale-110 transition-transform flex-shrink-0" />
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
                              <span className="w-1.5 h-1.5 rounded-full" style={{ background: accent }} />
                              <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: accent }}>
                                To Do
                              </span>
                            </div>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold border" style={{ background: `color-mix(in srgb, ${accent} 15%, transparent)`, color: accent, borderColor: `color-mix(in srgb, ${accent} 30%, transparent)` }}>
                              {todoTasks.length}
                            </span>
                          </div>
                          {todoTasks.map((t) => (
                            <button key={t.id} onClick={() => toggleTask(t.id)}
                              className="flex items-center gap-2.5 w-full text-left p-1.5 rounded-lg hover:bg-white/[0.04] transition-all group">
                              <Circle size={14} style={{ color: '#64748b' }} className="group-hover:text-white transition-colors flex-shrink-0" />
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
                        style={{ width: `${activeTaskCount > 0 ? (completedTodayCount / activeTaskCount) * 100 : 0}%`, background: accent }} />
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
