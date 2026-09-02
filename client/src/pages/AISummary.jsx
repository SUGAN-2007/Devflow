import { useState, useEffect, useCallback } from 'react';
import { Sparkles, TrendingUp, TrendingDown, Minus, Zap, Target, Clock, RefreshCw, KeyRound } from 'lucide-react';
import TopBar from '../components/TopBar';
import axios from 'axios';
import { supabase } from '../supabase';
import { store } from '../store';
import OpenRouterKeyModal from '../components/OpenRouterKeyModal';
import { API_BASE_URL } from '../config';

function TrendIcon({ trend }) {
  if (trend === 'up') return <TrendingUp size={13} style={{ color: 'var(--color-accent-green)' }} />;
  if (trend === 'down') return <TrendingDown size={13} style={{ color: 'var(--color-accent-orange)' }} />;
  return <Minus size={13} style={{ color: '#64748b' }} />;
}

function sanitizeSummary(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let clean = raw.trim();
  clean = clean.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  clean = clean.replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '').trim();
  if (clean.startsWith('```')) clean = clean.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, '').trim();

  // If starts with reasoning dump like "We need to output..."
  const heyMatch = clean.match(/(?:(?:Potential (?:output|answer):|Here is (?:the insight|your summary):?)\s*)?["']?(Hey [A-Za-z0-9_ -]+,[\s\S]+?)(?:["']\s*(?:\.|$)|(?:\n\n|\n[A-Z]|$))/i);
  if (heyMatch && heyMatch[1]) {
    clean = heyMatch[1].trim();
  } else if (/^we need to output/i.test(clean) || /^(thinking|thought):/i.test(clean) || /the instruction says/i.test(clean)) {
    const quotedStrings = [...clean.matchAll(/"([^"]{30,})"/g)];
    if (quotedStrings.length > 0) {
      clean = quotedStrings[quotedStrings.length - 1][1].trim();
    } else {
      const paragraphs = clean.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
      if (paragraphs.length > 1) {
        clean = paragraphs[paragraphs.length - 1];
      }
    }
  }
  return clean.replace(/^["']|["']$/g, '').trim();
}

export default function AISummary() {
  const [generating, setGenerating] = useState(false);
  const [statsLoading, setStatsLoading] = useState(false);
  const [dbData, setDbData] = useState(null);
  const [heatmapGrid, setHeatmapGrid] = useState([]);
  const [tokenMissing, setTokenMissing] = useState(false);
  const [openrouterKeyMissing, setOpenrouterKeyMissing] = useState(false);
  const [showKeyModal, setShowKeyModal] = useState(false);

  // Load AI summary from local storage if available
  const [aiSummary, setAiSummary] = useState(() => sanitizeSummary(store.getAiSummary()));

  // Load tasks and habits dynamically
  const [tasks, setTasks] = useState(() => store.getTasks());
  const [habits, setHabits] = useState(() => store.getHabits());

  const todayIdx = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1;

  // Listen for real-time task and habit updates across pages/tabs
  useEffect(() => {
    const onStorage = (e) => {
      setTasks(store.getTasks());
      setHabits(store.getHabits());
      if (!e || e.key === 'devflow_ai_summary') {
        setAiSummary(sanitizeSummary(store.getAiSummary()));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // ---- Auth token helper ----
  const getProviderToken = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.provider_token || localStorage.getItem('provider_token') || '';
  }, []);

  // ---- Fetch workspace details ----
  const fetchAllData = useCallback(async () => {
    try {
      setStatsLoading(true);
      setTokenMissing(false);
      const token = await getProviderToken();
      if (!token) {
        setTokenMissing(true);
        setStatsLoading(false);
        return;
      }

      // Fetch stats
      const statsRes = await axios.get(`${API_BASE_URL}/api/github/dashboard`, {
        headers: { 'x-provider-token': token }
      });
      setDbData(statsRes.data);

      // Fetch heatmap
      const heatmapRes = await axios.get(`${API_BASE_URL}/api/github/heatmap`, {
        headers: { 'x-provider-token': token }
      });
      setHeatmapGrid(heatmapRes.data.grid || []);

      // Fetch synced tasks and habits
      try {
        const fetchedTasks = await store.apiGet('/api/tasks', () => store.getTasks());
        if (Array.isArray(fetchedTasks)) setTasks(fetchedTasks);
        
        const fetchedHabits = await store.apiGet('/api/habits', () => store.getHabits());
        if (Array.isArray(fetchedHabits)) setHabits(fetchedHabits);
      } catch (syncErr) {
        console.warn('Task/habit sync fallback in AISummary:', syncErr.message);
      }

      // Fetch settings to retrieve persisted summary only if not in local storage
      try {
        const settingsRes = await store.apiGet('/api/settings', () => ({}));
        if (settingsRes && settingsRes.ai_summary && !store.getAiSummary()) {
          const sanitized = sanitizeSummary(settingsRes.ai_summary);
          setAiSummary(sanitized);
          store.setAiSummary(sanitized);
        }
      } catch (settingsErr) {
        console.warn('Failed to load settings in AISummary:', settingsErr.message);
      }

    } catch (err) {
      console.error('AI summary page fetch error:', err);
    } finally {
      setStatsLoading(false);
    }
  }, [getProviderToken]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  // ---- Generate AI Summary (Only on Regenerate button click) ----
  const handleRegenerate = async () => {
    try {
      setGenerating(true);
      setOpenrouterKeyMissing(false);

      const token = await getProviderToken();
      if (!token) {
        setTokenMissing(true);
        setLoading(false);
        return;
      }

      // Always fetch fresh GitHub live data & heatmap
      const [statsRes, heatmapRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/api/github/dashboard`, {
          headers: { 'x-provider-token': token }
        }).catch(() => ({ data: dbData || {} })),
        axios.get(`${API_BASE_URL}/api/github/heatmap`, {
          headers: { 'x-provider-token': token }
        }).catch(() => ({ data: { grid: heatmapGrid } }))
      ]);

      const currentDb = statsRes.data || {};
      const currentGrid = heatmapRes.data.grid || [];
      setDbData(currentDb);
      setHeatmapGrid(currentGrid);

      const res = await store.apiPost('/api/ai/summary', {
        activity: currentDb?.activity || [],
        stats: currentDb?.stats || {},
        heatmapGrid: currentGrid || [],
        username: currentDb?.profile?.name || 'Developer'
      });

      const text = sanitizeSummary(res.summary || '');
      setAiSummary(text);
      store.setAiSummary(text); // Replaces the stored report in localStorage and triggers storage event
    } catch (err) {
      console.error('Failed to regenerate AI summary:', err);
      if (err.response?.data?.error === 'OPENROUTER_KEY_REQUIRED' || !store.getOpenRouterKey()) {
        setOpenrouterKeyMissing(true);
        setShowKeyModal(true);
      } else {
        setAiSummary('Failed to generate real-time AI summary. Please check backend connection.');
      }
    } finally {
      setGenerating(false);
    }
  };

  // ---- Dynamic Calculations ----
  const commitsToday = dbData?.stats?.commitsToday || 0;
  const tasksDoneToday = tasks.filter(t => t.colId === 'done').length;

  // Calculate habits completed today (current week 4 is index 3*7, plus todayIdx)
  const habitsDoneToday = habits.filter(h => h.completions?.[3 * 7 + todayIdx]).length;

  // Productivity Score: commits (up to 45), tasks (up to 45), habits (up to 10)
  const commitsScore = Math.min(commitsToday * 15, 45);
  const tasksScore = Math.min(tasksDoneToday * 15, 45);
  const habitsScore = Math.min(habitsDoneToday * 5, 10);
  const todayScore = commitsScore + tasksScore + habitsScore;

  // Calculate average commits per day from heatmap grid (last 14 days)
  const last14Days = heatmapGrid.slice(-14);
  const totalCommits14 = last14Days.reduce((sum, day) => sum + day.count, 0);
  const avgCommits = last14Days.length > 0 ? (totalCommits14 / last14Days.length).toFixed(1) : '0';

  // Calculate dynamic focus time: 45m per task done, 30m per commit
  const focusTimeMinutes = (tasksDoneToday * 45) + (commitsToday * 30);
  const focusTimeHours = (focusTimeMinutes / 60).toFixed(1);

  // Weekly Trend Chart Data mapping (last 7 days of heatmap commits)
  const weeklyTrendData = Array.from({ length: 7 }).map((_, index) => {
    const dayOffset = 6 - index;
    const targetDate = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() - dayOffset));
    const dayLabel = targetDate.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
    const formattedDate = targetDate.toISOString().split('T')[0];

    // Find commits for this date
    const dayData = heatmapGrid.find(d => d.date === formattedDate);
    const commitsCount = dayData ? dayData.count : 0;

    // Estimate daily score: (commits * 25) capped at 100
    const estimatedScore = Math.min(commitsCount * 25 + 20, 100);

    return {
      day: dayLabel,
      score: estimatedScore,
      commits: commitsCount
    };
  });

  const chartHeight = 120;

  // Static/dynamic insights matching user activities
  const dynamicInsights = [
    {
      title: 'Current Productivity Wave',
      body: commitsToday > 0
        ? `You completed ${commitsToday} commit(s) today. Your code contribution rate is currently above your 14-day average of ${avgCommits}/day.`
        : 'No code commits recorded today. Tackle a quick task or sync updates to maintain development momentum.',
      color: 'var(--color-accent-cyan)',
      trend: commitsToday > 0 ? 'up' : 'down'
    },
    {
      title: 'Task Execution Rate',
      body: tasksDoneToday > 0
        ? `Completed ${tasksDoneToday} task(s) today. Continuing this pace keeps you highly productive and close to your milestone target.`
        : 'No tasks completed today. Review your checklist to see what high-impact work you can resolve next.',
      color: 'var(--color-accent-green)',
      trend: tasksDoneToday > 0 ? 'up' : 'neutral'
    },
    {
      title: 'Daily Streak Tracker',
      body: habitsDoneToday > 0
        ? `Completed ${habitsDoneToday} habit(s) today. Great job keeping up with health and work routines for code-life balance.`
        : 'Ensure you take a moment to track your daily health habits, like hydration and exercise, to prevent burnout.',
      color: 'var(--color-accent-purple)',
      trend: habitsDoneToday > 0 ? 'up' : 'neutral'
    }
  ];

  return (
    <div className="flex flex-col h-full bg-[#000000] text-[#e2e8f0]">
      <TopBar title="AI Summary" subtitle="Intelligent insights powered by your activity data"
        actions={
          <button
            className="btn-primary flex items-center gap-2"
            onClick={handleRegenerate}
            disabled={generating || tokenMissing}
          >
            {generating ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {generating ? 'Analyzing...' : 'Regenerate'}
          </button>
        }
      />

      <div className="flex-1 overflow-y-auto p-8 space-y-6">
        {openrouterKeyMissing && (
          <div className="card flex items-center justify-between p-4 border border-[#4FC3F7]/30 bg-[#4FC3F7]/5 rounded-xl text-xs text-[#e2e8f0]">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#4FC3F7]/20 flex items-center justify-center text-[#4FC3F7]">
                <KeyRound size={16} />
              </div>
              <div>
                <p className="font-semibold text-white">OpenRouter API Key Required</p>
                <p className="text-[#94a3b8]">Configure your OpenRouter API key to activate AI analysis and automatic insight summaries.</p>
              </div>
            </div>
            <button
              onClick={() => setShowKeyModal(true)}
              className="px-3 py-2 rounded-lg bg-[#4FC3F7] text-black font-semibold hover:opacity-95 transition-all text-xs cursor-pointer flex-shrink-0"
            >
              Configure API Key
            </button>
          </div>
        )}

        {tokenMissing && (
          <div className="card text-center py-10 border border-[#FFAB40]/20 bg-[#FFAB40]/5 rounded-xl">
            <p className="text-sm font-semibold text-white mb-2">GitHub integration token missing</p>
            <p className="text-xs text-[#64748b] mb-4">Please log in again through GitHub to sync activities.</p>
          </div>
        )}

        <div className="grid grid-cols-3 gap-4">
          {/* Productivity Gauge */}
          <div className="card col-span-1 flex flex-col items-center justify-center text-center relative overflow-hidden py-8"
            style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, var(--color-accent-cyan) 20%, transparent)' }}>
            <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, var(--color-accent-cyan), transparent)' }} />
            <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--color-accent-cyan) 6%, transparent) 0%, transparent 70%)' }} />

            <div className="relative">
              <div className="relative w-28 h-28 mx-auto mb-4">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r="52" fill="none" stroke="#27272B" strokeWidth="8" />
                  <circle cx="60" cy="60" r="52" fill="none" stroke="var(--color-accent-cyan)" strokeWidth="8" strokeLinecap="round"
                    strokeDasharray={`${(todayScore / 100) * (2 * Math.PI * 52)} ${2 * Math.PI * 52}`}
                    style={{ filter: 'drop-shadow(0 0 8px var(--shadow-glow-color, rgba(79,195,247,0.5)))', transition: 'stroke-dasharray 0.5s ease' }} />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-4xl font-bold text-white">{todayScore}</span>
                  <span className="text-xs" style={{ color: '#64748b' }}>/ 100</span>
                </div>
              </div>
              <p className="text-sm font-semibold text-white">Productivity Score</p>
              <p className="text-xs" style={{ color: '#64748b' }}>Dynamic daily performance</p>
              <div className="mt-3 flex items-center gap-1.5 justify-center px-3 py-1.5 rounded-full"
                style={{
                  background: todayScore > 40 ? 'color-mix(in srgb, var(--color-accent-green) 10%, transparent)' : 'color-mix(in srgb, var(--color-accent-orange) 10%, transparent)',
                  border: todayScore > 40 ? '1px solid color-mix(in srgb, var(--color-accent-green) 20%, transparent)' : '1px solid color-mix(in srgb, var(--color-accent-orange) 20%, transparent)'
                }}>
                <TrendIcon trend={todayScore > 40 ? 'up' : 'neutral'} />
                <span className="text-xs font-medium" style={{ color: todayScore > 40 ? 'var(--color-accent-green)' : 'var(--color-accent-orange)' }}>
                  {todayScore > 75 ? 'Outstanding' : todayScore > 40 ? 'Active' : 'Get Started'}
                </span>
              </div>
            </div>
          </div>

          {/* Today's AI Summary Card */}
          <div className="card col-span-2 relative overflow-hidden" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, var(--color-accent-purple) 20%, transparent)' }}>
            <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, var(--color-accent-purple), transparent)' }} />
            <div className="absolute -bottom-8 -right-8 w-40 h-40 rounded-full pointer-events-none" style={{ background: 'radial-gradient(circle, color-mix(in srgb, var(--color-accent-purple) 8%, transparent) 0%, transparent 70%)' }} />

            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'color-mix(in srgb, var(--color-accent-purple) 15%, transparent)', border: '1px solid color-mix(in srgb, var(--color-accent-purple) 25%, transparent)' }}>
                <Sparkles size={15} style={{ color: 'var(--color-accent-purple)' }} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">AI Summary Report</h3>
                <p className="text-xs" style={{ color: '#64748b' }}>Generated from your live workspace activity</p>
              </div>
              <span className="badge ml-auto" style={{ background: 'color-mix(in srgb, var(--color-accent-green) 10%, transparent)', color: 'var(--color-accent-green)', border: '1px solid color-mix(in srgb, var(--color-accent-green) 20%, transparent)' }}>
                {todayScore > 60 ? 'Optimal Performance' : 'Work Mode Active'}
              </span>
            </div>

            {generating ? (
              <div className="space-y-3 py-2">
                <div className="h-4 bg-[#27272B] rounded animate-pulse w-full" />
                <div className="h-4 bg-[#27272B] rounded animate-pulse w-11/12" />
                <div className="h-4 bg-[#27272B] rounded animate-pulse w-4/5" />
              </div>
            ) : (
              <>
                <p className="text-sm leading-relaxed mb-4 text-[#cbd5e1] font-medium italic">
                  {aiSummary ? `"${aiSummary}"` : 'No insights generated yet. Click Regenerate above to compile commits, habits, and tasks into a summary.'}
                </p>
                <p className="text-xs text-[#64748b]">
                  Analysis parameters: {commitsToday} recent commits, {tasksDoneToday} completed tasks, {habitsDoneToday} verified habits.
                </p>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          {/* Weekly Trend Chart */}
          <div className="card col-span-1" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, var(--color-accent-cyan) 10%, transparent)' }}>
            <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, var(--color-accent-cyan), transparent)' }} />
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-semibold text-white">Weekly Trend</h3>
              <span className="text-xs text-[#64748b]">Score Progress</span>
            </div>

            {/* Chart */}
            <div className="flex items-end gap-3 pt-4">
              {weeklyTrendData.map((d, i) => {
                const h = (d.score / 100) * chartHeight;
                const isToday = i === 6;
                return (
                  <div key={d.day} className="flex flex-col items-center gap-2 flex-1">
                    <div className="relative group" style={{ height: chartHeight, display: 'flex', alignItems: 'flex-end' }}>
                      <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-2 py-1 rounded text-[10px] text-white opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10 whitespace-nowrap"
                        style={{ background: '#27272B', border: '1px solid #3a3a3f' }}>
                        Commits: {d.commits}
                      </div>
                      <div className="rounded-t-md transition-all duration-300" style={{
                        width: '100%',
                        minWidth: 16,
                        height: Math.max(h, 8),
                        background: isToday ? 'var(--background-image-cyan-gradient)' : `color-mix(in srgb, var(--color-accent-cyan) ${Math.round((0.15 + (d.score / 100) * 0.35) * 100)}%, transparent)`,
                        boxShadow: isToday ? '0 0 12px var(--shadow-glow-color, rgba(79,195,247,0.4))' : undefined,
                      }} />
                    </div>
                    <span className="text-[10px] font-medium" style={{ color: isToday ? 'var(--color-accent-cyan)' : '#64748b' }}>{d.day}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Dynamic Insights list */}
          <div className="col-span-2 space-y-3">
            {dynamicInsights.map((ins, i) => (
              <div key={i} className="card" style={{ boxShadow: `0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, ${ins.color} 15%, transparent)`, padding: '14px' }}>
                <div className="absolute top-0 left-0 right-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${ins.color}, transparent)` }} />
                <div className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5" style={{ background: `color-mix(in srgb, ${ins.color} 15%, transparent)` }}>
                    <Zap size={13} style={{ color: ins.color }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-xs font-semibold text-white">{ins.title}</p>
                      <TrendIcon trend={ins.trend} />
                    </div>
                    <p className="text-[11px] leading-relaxed text-[#cbd5e1]">{ins.body}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <OpenRouterKeyModal
        isOpen={showKeyModal}
        onClose={() => setShowKeyModal(false)}
        onSaveSuccess={() => handleRegenerate()}
      />
    </div>
  );
}
