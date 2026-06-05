import { useState, useEffect, useCallback } from 'react';
import { Sparkles, TrendingUp, TrendingDown, Minus, Zap, Target, Clock, RefreshCw } from 'lucide-react';
import TopBar from '../components/TopBar';
import axios from 'axios';
import { supabase } from '../supabase';
import { store } from '../store';

function TrendIcon({ trend }) {
  if (trend === 'up') return <TrendingUp size={13} style={{ color: '#A5D6A7' }} />;
  if (trend === 'down') return <TrendingDown size={13} style={{ color: '#FFAB40' }} />;
  return <Minus size={13} style={{ color: '#64748b' }} />;
}

export default function AISummary() {
  const [loading, setLoading] = useState(false);
  const [dbData, setDbData] = useState(null);
  const [heatmapGrid, setHeatmapGrid] = useState([]);
  const [tokenMissing, setTokenMissing] = useState(false);

  // Load AI summary from local storage if available
  const [aiSummary, setAiSummary] = useState(() => localStorage.getItem('devflow_ai_summary') || '');

  // Load tasks and habits
  const [tasks] = useState(() => store.getTasks());
  const [habits] = useState(() => store.getHabits());

  const todayIdx = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1;

  // ---- Auth token helper ----
  const getProviderToken = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.provider_token || localStorage.getItem('provider_token') || '';
  }, []);

  // ---- Fetch workspace details ----
  const fetchAllData = useCallback(async () => {
    try {
      setLoading(true);
      setTokenMissing(false);
      const token = await getProviderToken();
      if (!token) {
        setTokenMissing(true);
        setLoading(false);
        return;
      }

      // Fetch stats
      const statsRes = await axios.get('http://localhost:5000/api/github/dashboard', {
        headers: { 'x-provider-token': token }
      });
      setDbData(statsRes.data);

      // Fetch heatmap
      const heatmapRes = await axios.get('http://localhost:5000/api/github/heatmap', {
        headers: { 'x-provider-token': token }
      });
      setHeatmapGrid(heatmapRes.data.grid || []);

    } catch (err) {
      console.error('AI summary page fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [getProviderToken]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  // ---- Generate AI Summary ----
  const handleRegenerate = async () => {
    try {
      setLoading(true);
      const token = await getProviderToken();
      if (!token) {
        setTokenMissing(true);
        setLoading(false);
        return;
      }

      // Ensure we have current data
      let currentDb = dbData;
      let currentGrid = heatmapGrid;

      if (!currentDb) {
        const statsRes = await axios.get('http://localhost:5000/api/github/dashboard', {
          headers: { 'x-provider-token': token }
        });
        currentDb = statsRes.data;
        setDbData(currentDb);
      }

      if (currentGrid.length === 0) {
        const heatmapRes = await axios.get('http://localhost:5000/api/github/heatmap', {
          headers: { 'x-provider-token': token }
        });
        currentGrid = heatmapRes.data.grid || [];
        setHeatmapGrid(currentGrid);
      }

      const res = await axios.post('http://localhost:5000/api/ai/summary', {
        activity: currentDb?.activity || [],
        stats: currentDb?.stats || {},
        heatmapGrid: currentGrid || [],
        username: currentDb?.profile?.name || 'Developer'
      });

      const text = res.data.summary || '';
      setAiSummary(text);
      localStorage.setItem('devflow_ai_summary', text);
    } catch (err) {
      console.error('Failed to regenerate AI summary:', err);
      setAiSummary('Failed to generate real-time AI summary. Please check backend connection.');
    } finally {
      setLoading(false);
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
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() - dayOffset);
    const dayLabel = targetDate.toLocaleDateString('en-US', { weekday: 'short' });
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
      color: '#4FC3F7',
      trend: commitsToday > 0 ? 'up' : 'down'
    },
    {
      title: 'Task Execution Rate',
      body: tasksDoneToday > 0 
        ? `Completed ${tasksDoneToday} task(s) today. Continuing this pace keeps you highly productive and close to your milestone target.`
        : 'No tasks completed today. Review your checklist to see what high-impact work you can resolve next.',
      color: '#A5D6A7',
      trend: tasksDoneToday > 0 ? 'up' : 'neutral'
    },
    {
      title: 'Daily Streak Tracker',
      body: habitsDoneToday > 0 
        ? `Completed ${habitsDoneToday} habit(s) today. Great job keeping up with health and work routines for code-life balance.`
        : 'Ensure you take a moment to track your daily health habits, like hydration and exercise, to prevent burnout.',
      color: '#CE93D8',
      trend: habitsDoneToday > 0 ? 'up' : 'neutral'
    }
  ];

  return (
    <div className="flex flex-col h-full bg-[#0D0D0F] text-[#e2e8f0]">
      <TopBar title="AI Summary" subtitle="Intelligent insights powered by your activity data"
        actions={
          <button 
            className="btn-primary flex items-center gap-2" 
            onClick={handleRegenerate} 
            disabled={loading || tokenMissing}
          >
            {loading ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {loading ? 'Analyzing...' : 'Regenerate'}
          </button>
        }
      />

      <div className="flex-1 overflow-y-auto p-8 space-y-6">
        {tokenMissing && (
          <div className="card text-center py-10 border border-[#FFAB40]/20 bg-[#FFAB40]/5 rounded-xl">
            <p className="text-sm font-semibold text-white mb-2">GitHub integration token missing</p>
            <p className="text-xs text-[#64748b] mb-4">Please log in again through GitHub to sync activities.</p>
          </div>
        )}

        <div className="grid grid-cols-3 gap-4">
          {/* Productivity Gauge */}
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
                    style={{ filter: 'drop-shadow(0 0 8px rgba(79,195,247,0.5))', transition: 'stroke-dasharray 0.5s ease' }} />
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
                  background: todayScore > 40 ? 'rgba(165,214,167,0.1)' : 'rgba(255,171,64,0.1)', 
                  border: todayScore > 40 ? '1px solid rgba(165,214,167,0.2)' : '1px solid rgba(255,171,64,0.2)' 
                }}>
                <TrendIcon trend={todayScore > 40 ? 'up' : 'neutral'} />
                <span className="text-xs font-medium" style={{ color: todayScore > 40 ? '#A5D6A7' : '#FFAB40' }}>
                  {todayScore > 75 ? 'Outstanding' : todayScore > 40 ? 'Active' : 'Get Started'}
                </span>
              </div>
            </div>
          </div>

          {/* Today's AI Summary Card */}
          <div className="card col-span-2 relative overflow-hidden" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(206,147,216,0.2)' }}>
            <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, #CE93D8, transparent)' }} />
            <div className="absolute -bottom-8 -right-8 w-40 h-40 rounded-full pointer-events-none" style={{ background: 'radial-gradient(circle, rgba(206,147,216,0.08) 0%, transparent 70%)' }} />
            
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'rgba(206,147,216,0.15)', border: '1px solid rgba(206,147,216,0.25)' }}>
                <Sparkles size={15} style={{ color: '#CE93D8' }} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Today's Summary</h3>
                <p className="text-xs" style={{ color: '#64748b' }}>Generated from your live workspace activity</p>
              </div>
              <span className="badge ml-auto" style={{ background: 'rgba(165,214,167,0.1)', color: '#A5D6A7', border: '1px solid rgba(165,214,167,0.2)' }}>
                {todayScore > 60 ? 'Optimal Performance' : 'Work Mode Active'}
              </span>
            </div>

            {loading ? (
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
                  Analysis parameters: {commitsToday} commits, {tasksDoneToday} completed tasks, {habitsDoneToday} verified habits.
                </p>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          {/* Weekly Trend Chart */}
          <div className="card col-span-1" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(79,195,247,0.1)' }}>
            <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, #4FC3F7, transparent)' }} />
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
                        background: isToday ? 'linear-gradient(180deg, #4FC3F7, #29B6F6)' : `rgba(79,195,247,${0.15 + (d.score / 100) * 0.35})`,
                        boxShadow: isToday ? '0 0 12px rgba(79,195,247,0.4)' : undefined,
                      }} />
                    </div>
                    <span className="text-[10px] font-medium" style={{ color: isToday ? '#4FC3F7' : '#64748b' }}>{d.day}</span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 mt-4 pt-4" style={{ borderTop: '1px solid #27272B' }}>
              {[{ icon: Zap, label: 'Avg commits', value: `${avgCommits}/day`, color: '#4FC3F7' },
                { icon: Target, label: 'Tasks done', value: `${tasksDoneToday} today`, color: '#A5D6A7' },
                { icon: Clock, label: 'Focus time', value: `${focusTimeHours}h today`, color: '#FFAB40' }].map(({ icon: Icon, label, value, color }) => (
                <div key={label} className="flex items-center gap-2">
                  <Icon size={12} style={{ color }} />
                  <div>
                    <p className="text-[9px]" style={{ color: '#64748b' }}>{label}</p>
                    <p className="text-xs font-semibold" style={{ color }}>{value}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Dynamic Insights list */}
          <div className="col-span-2 space-y-3">
            {dynamicInsights.map((ins, i) => (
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
                    <p className="text-[11px] leading-relaxed text-[#cbd5e1]">{ins.body}</p>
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
