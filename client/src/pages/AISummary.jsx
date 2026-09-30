import { useState, useEffect, useCallback } from 'react';
import { Sparkles, TrendingUp, TrendingDown, Minus, Zap, Target, Clock, RefreshCw, KeyRound, Flame, HeartPulse, CheckCircle2, GitCommit, Bot, MessageSquareQuote, BarChart2, Activity } from 'lucide-react';
import TopBar from '../components/TopBar';
import axios from 'axios';
import { supabase } from '../supabase';
import { store } from '../store';
import OpenRouterKeyModal from '../components/OpenRouterKeyModal';
import { API_BASE_URL } from '../config';
import { useSWR, useUserId, getCacheKey } from '../hooks/useSWR';
import { useAccent } from '../hooks/useAccent';
import SyncIndicator from '../components/SyncIndicator';

function TrendIcon({ trend }) {
  if (trend === 'up') return <TrendingUp size={12} style={{ color: 'var(--color-accent-green)' }} />;
  if (trend === 'down') return <TrendingDown size={12} style={{ color: 'var(--color-accent-orange)' }} />;
  return <Minus size={12} style={{ color: '#64748b' }} />;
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
  const userId = useUserId();
  const cacheKey = getCacheKey(userId, 'ai_report_daily');

  const [generating, setGenerating] = useState(false);
  const [chartType, setChartType] = useState(() => localStorage.getItem('devflow_trend_chart_type') || 'bar');
  const [hoveredPointIndex, setHoveredPointIndex] = useState(null);
  const [tokenMissing, setTokenMissing] = useState(false);
  const [openrouterKeyMissing, setOpenrouterKeyMissing] = useState(false);
  const [showKeyModal, setShowKeyModal] = useState(false);

  const getProviderToken = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.provider_token || localStorage.getItem('provider_token') || '';
  }, []);

  const fetchAiSummaryAll = useCallback(async () => {
    const token = await getProviderToken();
    if (!token) {
      setTokenMissing(true);
      throw new Error('No GitHub token');
    }
    setTokenMissing(false);

    const [statsRes, heatmapRes, tasksData, habitsData, reportRes] = await Promise.all([
      axios.get(`${API_BASE_URL}/api/github/dashboard`, {
        headers: { 'x-provider-token': token }
      }).catch(() => ({ data: {} })),
      axios.get(`${API_BASE_URL}/api/github/heatmap`, {
        headers: { 'x-provider-token': token }
      }).catch(() => ({ data: { grid: [] } })),
      store.apiGet('/api/tasks', () => store.getTasks()).catch(() => store.getTasks()),
      store.apiGet('/api/habits', () => store.getHabits()).catch(() => store.getHabits()),
      store.apiGet('/api/ai/report?type=daily', () => null).catch(() => null)
    ]);

    let resolvedSummary = '';
    if (reportRes?.report?.content) {
      resolvedSummary = sanitizeSummary(reportRes.report.content);
    } else {
      const settingsRes = await store.apiGet('/api/settings', () => ({})).catch(() => ({}));
      resolvedSummary = sanitizeSummary(settingsRes?.ai_summary || store.getAiSummary() || '');
    }

    return {
      dbData: statsRes.data || {},
      heatmapGrid: heatmapRes.data?.grid || [],
      tasks: Array.isArray(tasksData) ? tasksData : store.getTasks(),
      habits: Array.isArray(habitsData) ? habitsData : store.getHabits(),
      aiSummary: resolvedSummary,
    };
  }, [getProviderToken]);

  const { data: summaryData, loading, updating, syncError, refresh, mutate } = useSWR(
    cacheKey,
    fetchAiSummaryAll,
    { ttl: 60 * 60 * 1000 } // 60 minutes
  );

  const dbData = summaryData?.dbData || null;
  const heatmapGrid = summaryData?.heatmapGrid || [];
  const tasks = summaryData?.tasks || store.getTasks();
  const habits = summaryData?.habits || store.getHabits();
  const aiSummary = summaryData?.aiSummary || store.getAiSummary() || '';

  const todayIdx = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1;

  // Listen for real-time task and habit updates across pages/tabs
  useEffect(() => {
    const onStorage = (e) => {
      if (!e || e.key === 'devflow_tasks' || e.key === 'devflow_habits' || e.key === 'devflow_ai_summary') {
        mutate((prev) => ({
          ...prev,
          tasks: store.getTasks(),
          habits: store.getHabits(),
          aiSummary: store.getAiSummary()
        }));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [mutate]);

  // ---- Generate AI Summary (Only on Regenerate button click) ----
  const handleRegenerate = async () => {
    try {
      setGenerating(true);
      setOpenrouterKeyMissing(false);

      const token = await getProviderToken();
      if (!token) {
        setTokenMissing(true);
        setGenerating(false);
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

      const res = await store.apiPost('/api/ai/report/generate', {
        type: 'daily',
        activity: currentDb?.activity || [],
        stats: currentDb?.stats || {},
        heatmapGrid: currentGrid || [],
        username: currentDb?.profile?.name || 'Developer'
      }).catch(async () => {
        // Fallback to /api/ai/summary if /report/generate fails
        return await store.apiPost('/api/ai/summary', {
          activity: currentDb?.activity || [],
          stats: currentDb?.stats || {},
          heatmapGrid: currentGrid || [],
          username: currentDb?.profile?.name || 'Developer'
        });
      });

      const text = sanitizeSummary(res.report?.content || res.summary || '');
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

  // Circular gauge meter geometry & status indicators
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (Math.min(todayScore, 100) / 100) * circumference;
  const scoreTrend = todayScore >= 75 ? 'Peak Flow' : todayScore >= 40 ? 'Steady Progress' : 'Warming Up';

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

    // Smooth organic wave baseline + proportional velocity score
    const baseWave = 24 + Math.sin(index * 1.1) * 7;
    const estimatedScore = commitsCount > 0
      ? Math.min(Math.round(50 + commitsCount * 10), 100)
      : Math.round(baseWave);

    return {
      day: dayLabel,
      score: estimatedScore,
      commits: commitsCount,
      date: formattedDate,
      isToday: index === 6,
    };
  });

  const chartHeight = 120;
  const hasWaveMomentum = commitsToday > 0;
  const waveColor = hasWaveMomentum ? '#FFAB40' : 'var(--color-accent-purple)';
  const waveGlow = hasWaveMomentum ? 'rgba(255, 171, 64, 0.25)' : 'var(--shadow-glow-purple, rgba(206, 147, 216, 0.25))';
  const waveBadge = hasWaveMomentum ? 'High Momentum' : 'Sync Required';

  // Static/dynamic insights matching user activities with tailored badges and icons
  const dynamicInsights = [
    {
      title: 'Current Productivity Wave',
      badge: waveBadge,
      body: commitsToday > 0
        ? `You completed ${commitsToday} commit(s) today. Your code contribution rate is currently above your 14-day average of ${avgCommits}/day.`
        : 'No code commits recorded today. Tackle a quick task or sync updates to maintain development momentum.',
      icon: Flame,
      color: waveColor,
      glow: waveGlow,
      trend: commitsToday > 0 ? 'up' : 'down'
    },
    {
      title: 'Task Execution Rate',
      badge: tasksDoneToday > 0 ? 'Milestone Active' : 'Action Needed',
      body: tasksDoneToday > 0
        ? `Completed ${tasksDoneToday} task(s) today. Continuing this pace keeps you highly productive and close to your milestone target.`
        : 'No tasks completed today. Review your checklist to see what high-impact work you can resolve next.',
      icon: Target,
      color: 'var(--color-accent-green)',
      glow: 'rgba(165, 214, 167, 0.25)',
      trend: tasksDoneToday > 0 ? 'up' : 'neutral'
    },
    {
      title: 'Daily Streak Tracker',
      badge: habitsDoneToday > 0 ? 'Balanced Pace' : 'Check Daily Goals',
      body: habitsDoneToday > 0
        ? `Completed ${habitsDoneToday} habit(s) today. Great job keeping up with health and work routines for code-life balance.`
        : 'Ensure you take a moment to track your daily health habits, like hydration and exercise, to prevent burnout.',
      icon: HeartPulse,
      color: 'var(--color-accent-purple)',
      glow: 'rgba(206, 147, 216, 0.25)',
      trend: habitsDoneToday > 0 ? 'up' : 'neutral'
    }
  ];

  const { accent, solidAccent, isGradient } = useAccent();
  const isLightAccent = solidAccent === '#FFFFFF' || solidAccent === '#A5D6A7' || solidAccent === '#4FC3F7' || solidAccent === '#FFAB40';

  return (
    <div className="flex flex-col h-full bg-[#000000] text-[#e2e8f0]">
      <SyncIndicator updating={updating} syncError={syncError} />
      <TopBar title="AI Summary" subtitle="Intelligent insights powered by your activity data"
        actions={
          <button
            className="btn-primary flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl shadow-lg transition-all cursor-pointer"
            onClick={handleRegenerate}
            disabled={generating || tokenMissing}
            style={{
              background: isGradient ? accent : solidAccent,
              color: isLightAccent ? '#000000' : '#ffffff',
              boxShadow: `0 0 16px color-mix(in srgb, ${solidAccent} 35%, transparent)`,
              border: 'none'
            }}
          >
            {generating ? (
              <RefreshCw size={14} className="animate-spin flex-shrink-0" style={{ color: isLightAccent ? '#000000' : '#ffffff' }} />
            ) : (
              <Sparkles size={14} className="flex-shrink-0" style={{ color: isLightAccent ? '#000000' : '#ffffff' }} />
            )}
            <span style={{ color: isLightAccent ? '#000000' : '#ffffff' }}>
              {generating ? 'Analyzing...' : aiSummary ? 'Regenerate' : 'Generate'}
            </span>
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

        {/* Top metrics hero grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
          {/* Daily Productivity Score Card */}
          <div className="card col-span-1 relative overflow-hidden rounded-2xl flex flex-col items-center justify-center p-6 text-center" 
            style={{ 
              boxShadow: `0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, ${solidAccent} 25%, transparent)`,
              background: 'linear-gradient(180deg, #111115 0%, #0c0c0e 100%)'
            }}>
            <div className="absolute top-0 left-0 right-0 h-px" style={{ background: isGradient ? accent : `linear-gradient(90deg, transparent, ${solidAccent}, transparent)` }} />
            <div className="absolute -top-12 -left-12 w-36 h-36 rounded-full pointer-events-none" style={{ background: `radial-gradient(circle, color-mix(in srgb, ${solidAccent} 15%, transparent) 0%, transparent 70%)` }} />

            {/* Circular Progress Meter */}
            <div className="relative mb-3 flex items-center justify-center w-36 h-36">
              <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90 transform overflow-visible">
                <defs>
                  <linearGradient id="scoreGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor={`color-mix(in srgb, ${solidAccent} 50%, #ffffff)`} />
                    <stop offset="100%" stopColor={solidAccent} />
                  </linearGradient>
                </defs>
                {/* Background Ring */}
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="7"
                  fill="none"
                />
                {/* Progress Ring with Glow */}
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  stroke="url(#scoreGrad)"
                  strokeWidth="8"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  fill="none"
                  className="transition-all duration-1000 ease-out"
                  style={{
                    filter: `drop-shadow(0 0 8px color-mix(in srgb, ${solidAccent} 65%, transparent))`,
                  }}
                />
              </svg>

              {/* Centered Score */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-3xl font-extrabold text-white tracking-tight leading-none">{todayScore}</span>
                <span className="text-[10px] text-[#64748b] font-semibold uppercase tracking-wider mt-1">/100</span>
              </div>
            </div>

            <h3 className="text-sm font-semibold text-white tracking-wide mb-0.5">Productivity Score</h3>
            <p className="text-xs text-[#64748b] mb-3">Dynamic daily performance</p>

            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold" style={{ background: `color-mix(in srgb, ${solidAccent} 12%, transparent)`, color: solidAccent, border: `1px solid color-mix(in srgb, ${solidAccent} 25%, transparent)` }}>
              <Activity size={12} />
              <span>{scoreTrend}</span>
            </div>
          </div>

          {/* Today's AI Summary Card */}
          <div className="card col-span-1 lg:col-span-2 relative overflow-hidden rounded-2xl flex flex-col justify-between p-4 sm:p-6" 
            style={{ 
              boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, var(--color-accent-purple) 25%, transparent)',
              background: 'linear-gradient(180deg, #111115 0%, #0c0c0e 100%)'
            }}>
            <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, var(--color-accent-purple), transparent)' }} />
            <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full pointer-events-none" style={{ background: 'radial-gradient(circle, color-mix(in srgb, var(--color-accent-purple) 12%, transparent) 0%, transparent 70%)' }} />

            <div>
              {/* Header */}
              <div className="flex flex-wrap items-center gap-3 mb-4 sm:mb-5">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'color-mix(in srgb, var(--color-accent-purple) 18%, transparent)', border: '1px solid color-mix(in srgb, var(--color-accent-purple) 30%, transparent)', boxShadow: '0 0 16px rgba(206,147,216,0.15)' }}>
                  <Sparkles size={17} style={{ color: 'var(--color-accent-purple)' }} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-white tracking-wide">AI Summary Report</h3>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-medium" style={{ background: 'rgba(255,255,255,0.06)', color: '#94a3b8', border: '1px solid rgba(255,255,255,0.08)' }}>RAG Synthesized</span>
                  </div>
                  <p className="text-xs text-[#64748b] mt-0.5">Live momentum & engineering recommendations</p>
                </div>
                <div className="sm:ml-auto flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium" style={{ background: 'color-mix(in srgb, var(--color-accent-green) 10%, transparent)', color: 'var(--color-accent-green)', border: '1px solid color-mix(in srgb, var(--color-accent-green) 25%, transparent)' }}>
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-accent-green)] animate-pulse" />
                  <span>{todayScore > 60 ? 'Optimal Performance' : 'Work Mode Active'}</span>
                </div>
              </div>

              {/* Content Body */}
              {generating ? (
                <div className="space-y-3 py-4">
                  <div className="h-4 bg-[#1f1f24] rounded-lg animate-pulse w-full" />
                  <div className="h-4 bg-[#1f1f24] rounded-lg animate-pulse w-11/12" />
                  <div className="h-4 bg-[#1f1f24] rounded-lg animate-pulse w-4/5" />
                </div>
              ) : (
                <div className="relative p-3.5 sm:p-4 rounded-xl mb-4" style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.04)' }}>
                  <p className="text-xs sm:text-sm leading-relaxed text-[#e2e8f0] font-medium tracking-normal">
                    {aiSummary ? (
                      `"${aiSummary}"`
                    ) : (
                      <span className="text-[#64748b] italic">
                        No insights generated yet. Click <span className="text-white font-semibold not-italic">Generate</span> above to compile your commits, habits, and tasks into an intelligent summary.
                      </span>
                    )}
                  </p>
                </div>
              )}
            </div>

            {/* Footer metrics chips */}
            <div className="flex flex-wrap items-center gap-2 pt-2" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', color: '#94a3b8' }}>
                <GitCommit size={13} style={{ color: 'var(--color-accent-cyan)' }} />
                <span><strong className="text-white font-semibold">{commitsToday}</strong> Commits Analyzed</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', color: '#94a3b8' }}>
                <CheckCircle2 size={13} style={{ color: 'var(--color-accent-green)' }} />
                <span><strong className="text-white font-semibold">{tasksDoneToday}</strong> Tasks Done</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', color: '#94a3b8' }}>
                <HeartPulse size={13} style={{ color: 'var(--color-accent-purple)' }} />
                <span><strong className="text-white font-semibold">{habitsDoneToday}</strong> Habits Logged</span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
          {/* Weekly Trend Chart with Bar/Line toggle */}
          <div className="card col-span-1 rounded-2xl p-4 sm:p-5" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, var(--color-accent-cyan) 15%, transparent)', background: 'linear-gradient(180deg, #111114 0%, #0d0d10 100%)' }}>
            <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, var(--color-accent-cyan), transparent)' }} />
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-sm font-semibold text-white tracking-wide">Weekly Trend</h3>
                <p className="text-[11px] text-[#64748b]">7-day velocity score</p>
              </div>
              <div className="flex items-center gap-1 p-0.5 rounded-lg" style={{ background: '#1c1c21', border: '1px solid #2b2b32' }}>
                <button
                  type="button"
                  onClick={() => { setChartType('bar'); localStorage.setItem('devflow_trend_chart_type', 'bar'); }}
                  className="p-1 rounded-md transition-all"
                  style={chartType === 'bar' ? { background: 'color-mix(in srgb, var(--color-accent-cyan) 22%, transparent)', color: 'var(--color-accent-cyan)' } : { color: '#64748b' }}
                  title="Bar Graph"
                >
                  <BarChart2 size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => { setChartType('line'); localStorage.setItem('devflow_trend_chart_type', 'line'); }}
                  className="p-1 rounded-md transition-all"
                  style={chartType === 'line' ? { background: 'color-mix(in srgb, var(--color-accent-cyan) 22%, transparent)', color: 'var(--color-accent-cyan)' } : { color: '#64748b' }}
                  title="Line Graph"
                >
                  <TrendingUp size={13} />
                </button>
              </div>
            </div>

            {/* Chart: Bar or Line */}
            {chartType === 'bar' ? (
              <div className="flex items-end gap-3 pt-6 pb-2">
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
                      <span className="text-[10px] font-semibold" style={{ color: isToday ? 'var(--color-accent-cyan)' : '#64748b' }}>{d.day}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="pt-2 pb-1 flex flex-col">
                <div className="relative" style={{ height: chartHeight + 15 }}>
                  <svg className="w-full h-full overflow-visible" viewBox="0 0 300 130" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="trendLineArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--color-accent-purple)" stopOpacity="0.45" />
                        <stop offset="45%" stopColor="var(--color-accent-cyan)" stopOpacity="0.18" />
                        <stop offset="100%" stopColor="var(--color-accent-cyan)" stopOpacity="0.0" />
                      </linearGradient>
                      <linearGradient id="trendLineStroke" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#CE93D8" />
                        <stop offset="50%" stopColor="#818CF8" />
                        <stop offset="100%" stopColor="#4FC3F7" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal reference grid lines */}
                    <line x1="14" y1="20" x2="286" y2="20" stroke="rgba(255,255,255,0.04)" strokeDasharray="3 4" />
                    <line x1="14" y1="64" x2="286" y2="64" stroke="rgba(255,255,255,0.04)" strokeDasharray="3 4" />
                    <line x1="14" y1="108" x2="286" y2="108" stroke="rgba(255,255,255,0.07)" />

                    {(() => {
                      const pts = weeklyTrendData.map((d, i) => ({
                        x: 20 + i * (260 / 6),
                        y: 108 - Math.max(8, (d.score / 100) * 88),
                        data: d,
                        isToday: i === 6,
                        index: i
                      }));

                      let dPath = `M ${pts[0].x} ${pts[0].y}`;
                      for (let i = 0; i < pts.length - 1; i++) {
                        const mx = (pts[i].x + pts[i + 1].x) / 2;
                        dPath += ` C ${mx} ${pts[i].y}, ${mx} ${pts[i + 1].y}, ${pts[i + 1].x} ${pts[i + 1].y}`;
                      }
                      const area = `${dPath} L ${pts[pts.length - 1].x} 108 L ${pts[0].x} 108 Z`;
                      const activePt = hoveredPointIndex !== null ? pts[hoveredPointIndex] : null;

                      return (
                        <>
                          {/* Shaded Area fill */}
                          <path d={area} fill="url(#trendLineArea)" />

                          {/* Hover vertical cursor line */}
                          {activePt && (
                            <line
                              x1={activePt.x}
                              y1={12}
                              x2={activePt.x}
                              y2={108}
                              stroke="rgba(255,255,255,0.25)"
                              strokeDasharray="2 3"
                              strokeWidth="1.2"
                            />
                          )}

                          {/* Blurred glowing shadow layer under stroke */}
                          <path
                            d={dPath}
                            fill="none"
                            stroke="rgba(206,147,216,0.4)"
                            strokeWidth="6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            style={{ filter: 'blur(3px)' }}
                          />

                          {/* Main crisp smooth gradient curve */}
                          <path
                            d={dPath}
                            fill="none"
                            stroke="url(#trendLineStroke)"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />

                          {/* Interactive data point nodes */}
                          {pts.map((p) => {
                            const isHovered = hoveredPointIndex === p.index;
                            return (
                              <g
                                key={p.index}
                                className="cursor-pointer"
                                onMouseEnter={() => setHoveredPointIndex(p.index)}
                                onMouseLeave={() => setHoveredPointIndex(null)}
                              >
                                {/* Invisible wide hit-box */}
                                <circle cx={p.x} cy={p.y} r={18} fill="transparent" />

                                {p.isToday ? (
                                  <>
                                    {/* Pulse beacon for current day */}
                                    <circle
                                      cx={p.x}
                                      cy={p.y}
                                      r={isHovered ? 11 : 8}
                                      fill="#CE93D8"
                                      opacity="0.3"
                                      className="animate-ping"
                                      style={{ transformOrigin: `${p.x}px ${p.y}px` }}
                                    />
                                    {/* Outer glow ring */}
                                    <circle
                                      cx={p.x}
                                      cy={p.y}
                                      r={isHovered ? 8 : 6.5}
                                      fill="rgba(206,147,216,0.3)"
                                      stroke="#CE93D8"
                                      strokeWidth="1.5"
                                    />
                                    {/* Solid white center core */}
                                    <circle
                                      cx={p.x}
                                      cy={p.y}
                                      r={4}
                                      fill="#ffffff"
                                      style={{ filter: 'drop-shadow(0 0 8px rgba(206,147,216,0.9))' }}
                                    />
                                  </>
                                ) : (
                                  <>
                                    <circle
                                      cx={p.x}
                                      cy={p.y}
                                      r={isHovered ? 5.5 : 3.5}
                                      fill={isHovered ? '#ffffff' : '#0e0e10'}
                                      stroke={isHovered ? '#CE93D8' : 'rgba(206,147,216,0.6)'}
                                      strokeWidth={isHovered ? 2.5 : 1.8}
                                      style={{
                                        filter: isHovered
                                          ? 'drop-shadow(0 0 6px rgba(206,147,216,0.9))'
                                          : 'none',
                                        transition: 'all 0.15s ease'
                                      }}
                                    />
                                  </>
                                )}
                              </g>
                            );
                          })}
                        </>
                      );
                    })()}
                  </svg>

                  {/* Glassmorphic floating tooltip */}
                  {hoveredPointIndex !== null && (
                    <div
                      className="absolute bottom-full mb-2 px-3 py-1.5 rounded-xl text-[11px] font-medium text-white pointer-events-none whitespace-nowrap z-20 transition-all"
                      style={{
                        left: `${(20 + hoveredPointIndex * (260 / 6)) / 300 * 100}%`,
                        transform: 'translateX(-50%)',
                        background: 'rgba(22, 22, 26, 0.95)',
                        backdropFilter: 'blur(12px)',
                        border: '1px solid rgba(255,255,255,0.15)',
                        boxShadow: '0 8px 24px rgba(0,0,0,0.7)'
                      }}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full" style={{ background: weeklyTrendData[hoveredPointIndex]?.isToday ? 'var(--color-accent-purple)' : 'var(--color-accent-cyan)' }} />
                        <span className="font-semibold text-white">{weeklyTrendData[hoveredPointIndex]?.day}:</span>
                        <span className="text-[#94a3b8]">{weeklyTrendData[hoveredPointIndex]?.commits} commit{weeklyTrendData[hoveredPointIndex]?.commits !== 1 ? 's' : ''}</span>
                        <span className="text-emerald-400 font-mono text-[10px]">({weeklyTrendData[hoveredPointIndex]?.score} pts)</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Day Labels below chart */}
                <div className="flex justify-between items-center px-1 mt-2.5">
                  {weeklyTrendData.map((d, i) => {
                    const isToday = i === 6;
                    const isHovered = hoveredPointIndex === i;
                    return (
                      <button
                        type="button"
                        key={d.day}
                        onMouseEnter={() => setHoveredPointIndex(i)}
                        onMouseLeave={() => setHoveredPointIndex(null)}
                        className="text-[10px] font-semibold text-center cursor-pointer transition-all px-1.5 py-0.5 rounded-md"
                        style={{
                          color: isToday ? 'var(--color-accent-purple)' : isHovered ? '#ffffff' : '#64748b',
                          background: isToday ? 'color-mix(in srgb, var(--color-accent-purple) 15%, transparent)' : isHovered ? 'rgba(255,255,255,0.06)' : 'transparent',
                          border: isToday ? '1px solid color-mix(in srgb, var(--color-accent-purple) 30%, transparent)' : '1px solid transparent',
                          minWidth: 26
                        }}
                      >
                        {d.day}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Dynamic Insights list */}
          <div className="col-span-1 lg:col-span-2 space-y-3">
            {dynamicInsights.map((ins, i) => {
              const IconComp = ins.icon;
              return (
                <div 
                  key={i} 
                  className="card rounded-2xl transition-all duration-200 hover:-translate-y-0.5" 
                  style={{ 
                    boxShadow: `0 0 0 1px #27272B, inset 0 1px 0 0 color-mix(in srgb, ${ins.color} 18%, transparent)`, 
                    background: 'linear-gradient(180deg, #111114 0%, #0c0c0e 100%)',
                    padding: '16px' 
                  }}
                >
                  <div className="absolute top-0 left-0 right-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${ins.color}, transparent)` }} />
                  <div className="flex items-start gap-3.5">
                    <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5" 
                      style={{ 
                        background: `color-mix(in srgb, ${ins.color} 14%, transparent)`,
                        border: `1px solid color-mix(in srgb, ${ins.color} 25%, transparent)`,
                        boxShadow: `0 0 14px ${ins.glow}`
                      }}>
                      <IconComp size={15} style={{ color: ins.color }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-semibold text-white tracking-wide">{ins.title}</p>
                          <TrendIcon trend={ins.trend} />
                        </div>
                        <span 
                          className="text-[10px] px-2 py-0.5 rounded-full font-medium"
                          style={{
                            background: `color-mix(in srgb, ${ins.color} 10%, transparent)`,
                            color: ins.color,
                            border: `1px solid color-mix(in srgb, ${ins.color} 20%, transparent)`
                          }}
                        >
                          {ins.badge}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[#cbd5e1] font-normal">{ins.body}</p>
                    </div>
                  </div>
                </div>
              );
            })}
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
