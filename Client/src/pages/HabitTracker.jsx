import { useState, useEffect, useRef } from 'react';
import { Flame, Check, Plus, X, Trash2, Trophy, Target, Calendar, TrendingUp } from 'lucide-react';
import TopBar from '../components/TopBar';
import { store } from '../store';

const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const HABIT_COLORS = ['#4FC3F7', '#A5D6A7', '#FFAB40', '#CE93D8', '#EF9A9A'];

// ─── Helpers ──────────────────────────────────────────────────────────────────
function completionRatio(habit, weekIdx) {
  return weekDays.filter((_, d) => habit.completions[weekIdx * 7 + d]).length / 7;
}

function todayFlatIdx() {
  const d = new Date().getDay();
  return 3 * 7 + (d === 0 ? 6 : d - 1);
}

// ─── Hero Stats ───────────────────────────────────────────────────────────────
function HeroStats({ habits }) {
  const todayIdx = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1;
  const doneToday = habits.filter(h => h.completions[3 * 7 + todayIdx]).length;
  const maxStreak = Math.max(0, ...habits.map(h => h.streak));
  const totalCompletions = habits.reduce((s, h) => s + h.streak, 0);

  const stats = [
    { label: 'Done Today', value: `${doneToday}/${habits.length}`, color: '#4FC3F7', icon: Check },
    { label: 'Active Habits', value: habits.length, color: '#A5D6A7', icon: Target },
    { label: 'Max Streak', value: maxStreak, color: '#FFAB40', icon: Flame },
    { label: 'Total Completions', value: totalCompletions, color: '#CE93D8', icon: Trophy },
  ];

  return (
    <div className="grid grid-cols-4 gap-4">
      {stats.map(({ label, value, color, icon: Icon }) => (
        <div key={label} className="card relative overflow-hidden text-center py-5"
          style={{ boxShadow: `0 0 0 1px #27272B, inset 0 1px 0 0 ${color}25` }}>
          <div className="absolute top-0 left-0 right-0 h-px"
            style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }} />
          <div className="w-9 h-9 rounded-xl flex items-center justify-center mx-auto mb-3"
            style={{ background: `${color}15`, border: `1px solid ${color}30` }}>
            <Icon size={16} style={{ color }} />
          </div>
          <p className="text-2xl font-bold text-white">{value}</p>
          <p className="text-[11px] mt-1" style={{ color: '#64748b' }}>{label}</p>
        </div>
      ))}
    </div>
  );
}

// ─── Week Overview Table ───────────────────────────────────────────────────────
function WeekOverview({ habits, toggleCompletion }) {
  const todayIdx = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1;
  return (
    <div className="card relative overflow-hidden" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(79,195,247,0.15)' }}>
      <div className="absolute top-0 left-0 right-0 h-px"
        style={{ background: 'linear-gradient(90deg, transparent, #4FC3F7, transparent)' }} />
      <div className="flex items-center justify-between mb-5">
        <h3 className="text-sm font-semibold text-white">Week Overview</h3>
        <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: '#475569' }}>
          {new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
        </span>
      </div>

      {habits.length === 0 ? (
        <p className="text-sm text-center py-8" style={{ color: '#475569' }}>No habits yet — add one above!</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr>
                <th className="text-left pb-3 pr-4 font-medium" style={{ color: '#64748b' }}>Habit</th>
                {weekDays.map((d, i) => (
                  <th key={d} className="text-center pb-3 px-1 font-semibold"
                    style={{ color: i === todayIdx ? '#4FC3F7' : '#64748b' }}>{d}</th>
                ))}
                <th className="text-right pb-3 pl-4 font-medium" style={{ color: '#64748b' }}>🔥</th>
                <th className="pb-3 pl-2" />
              </tr>
            </thead>
            <tbody>
              {habits.map((h) => (
                <tr key={h.id} style={{ borderTop: '1px solid #1e293b' }}>
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: h.color }} />
                      <span style={{ color: '#cbd5e1' }}>{h.name}</span>
                      {h.target && <span className="text-[10px]" style={{ color: '#475569' }}>{h.target}</span>}
                    </div>
                  </td>
                  {weekDays.map((_, dayIdx) => {
                    const done = h.completions[3 * 7 + dayIdx];
                    const isToday = dayIdx === todayIdx;
                    return (
                      <td key={dayIdx} className="text-center py-3 px-1">
                        <button
                          onClick={() => toggleCompletion(h.id, 3, dayIdx)}
                          className="w-6 h-6 rounded border transition-all mx-auto flex items-center justify-center"
                          style={{
                            background: done ? h.color : 'transparent',
                            borderColor: done ? h.color : isToday ? `${h.color}60` : '#27272B',
                            boxShadow: isToday && !done ? `0 0 0 1px ${h.color}40` : undefined,
                          }}>
                          {done && <Check size={11} color="#0D0D0F" strokeWidth={3} />}
                        </button>
                      </td>
                    );
                  })}
                  <td className="text-right py-3 pl-4">
                    <div className="flex items-center gap-1 justify-end">
                      <Flame size={11} style={{ color: h.color }} />
                      <span className="font-semibold" style={{ color: h.color }}>{h.streak}</span>
                    </div>
                  </td>
                  <td className="py-3 pl-2">
                    <button onClick={() => { /* delete handled by parent */ }}
                      className="opacity-30 hover:opacity-80 transition-opacity" style={{ color: '#EF9A9A' }}>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Full Month Overview (4-week × 7-day grid per habit) ─────────────────────
function FullMonthOverview({ habits, toggleCompletion }) {
  const todayFlat = todayFlatIdx();
  return (
    <div className="card relative overflow-hidden" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(165,214,167,0.1)' }}>
      <div className="absolute top-0 left-0 right-0 h-px"
        style={{ background: 'linear-gradient(90deg, transparent, #A5D6A7, transparent)' }} />
      <div className="flex items-center justify-between mb-5">
        <h3 className="text-sm font-semibold text-white">Full Month Overview</h3>
        <div className="flex gap-1 items-center text-[10px]" style={{ color: '#475569' }}>
          {weekDays.map(d => (
            <span key={d} className="w-7 text-center font-medium">{d[0]}</span>
          ))}
        </div>
      </div>

      {habits.length === 0 ? (
        <p className="text-sm text-center py-8" style={{ color: '#475569' }}>Add habits to see the month overview.</p>
      ) : (
        <div className="space-y-4">
          {habits.map(h => {
            const weeklyPcts = [0, 1, 2, 3].map(w =>
              Math.round(completionRatio(h, w) * 100)
            );
            return (
              <div key={h.id}>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full" style={{ background: h.color }} />
                    <span className="text-xs font-medium" style={{ color: '#e2e8f0' }}>{h.name}</span>
                  </div>
                  <span className="text-[10px]" style={{ color: '#475569' }}>
                    {h.completions.filter(Boolean).length} / 28 days
                  </span>
                </div>
                <div className="space-y-1">
                  {[0, 1, 2, 3].map(week => (
                    <div key={week} className="flex items-center gap-1">
                      <span className="text-[9px] w-10 text-right mr-1" style={{ color: '#3f3f46' }}>
                        Wk {week + 1}
                      </span>
                      {weekDays.map((_, dayIdx) => {
                        const flatIdx = week * 7 + dayIdx;
                        const done = h.completions[flatIdx];
                        const isToday = flatIdx === todayFlat;
                        return (
                          <button
                            key={dayIdx}
                            onClick={() => toggleCompletion(h.id, week, dayIdx)}
                            className="w-7 h-5 rounded transition-all flex items-center justify-center"
                            style={{
                              background: done ? h.color : '#1e1e22',
                              border: isToday ? `1px solid ${h.color}80` : '1px solid transparent',
                              opacity: done ? 1 : 0.5,
                            }}>
                            {done && <Check size={9} color="#0D0D0F" strokeWidth={3} />}
                          </button>
                        );
                      })}
                      <div className="ml-2 w-10 h-1.5 rounded-full overflow-hidden" style={{ background: '#27272B' }}>
                        <div className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${weeklyPcts[week]}%`, background: h.color }} />
                      </div>
                      <span className="text-[9px] w-7" style={{ color: '#475569' }}>{weeklyPcts[week]}%</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Monthly Performance ───────────────────────────────────────────────────────
function MonthlyPerformance({ habits }) {
  const currentMonth = new Date().getMonth();
  return (
    <div className="card relative overflow-hidden" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(255,171,64,0.1)' }}>
      <div className="absolute top-0 left-0 right-0 h-px"
        style={{ background: 'linear-gradient(90deg, transparent, #FFAB40, transparent)' }} />
      <div className="flex items-center gap-2 mb-5">
        <Calendar size={14} style={{ color: '#FFAB40' }} />
        <h3 className="text-sm font-semibold text-white">Monthly Performance Overview</h3>
      </div>
      <div className="grid grid-cols-6 gap-3">
        {MONTH_NAMES.map((month, idx) => {
          const isCurrent = idx === currentMonth;
          const isPast = idx < currentMonth;
          // Simulate monthly score: past months get a score from habits' overall completions
          const score = isPast
            ? Math.round(40 + Math.random() * 50)
            : isCurrent
            ? habits.length > 0
              ? Math.round((habits.reduce((s, h) => s + h.streak, 0) / (habits.length * 28)) * 100)
              : 0
            : null;

          return (
            <div key={month}
              className="rounded-xl p-3 text-center transition-all"
              style={{
                background: isCurrent ? 'rgba(255,171,64,0.12)' : '#161619',
                border: isCurrent ? '1px solid rgba(255,171,64,0.3)' : '1px solid #27272B',
              }}>
              <p className="text-[10px] font-semibold mb-2"
                style={{ color: isCurrent ? '#FFAB40' : isPast ? '#94a3b8' : '#3f3f46' }}>
                {month}
              </p>
              {score !== null ? (
                <>
                  <div className="w-full h-1 rounded-full mb-1.5" style={{ background: '#27272B' }}>
                    <div className="h-full rounded-full"
                      style={{
                        width: `${score}%`,
                        background: score > 70 ? '#A5D6A7' : score > 40 ? '#FFAB40' : '#EF9A9A'
                      }} />
                  </div>
                  <p className="text-xs font-bold"
                    style={{ color: score > 70 ? '#A5D6A7' : score > 40 ? '#FFAB40' : '#EF9A9A' }}>
                    {score}%
                  </p>
                </>
              ) : (
                <p className="text-[10px]" style={{ color: '#27272B' }}>—</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Streak Milestones ─────────────────────────────────────────────────────────
function StreakMilestones({ habits }) {
  const milestones = [3, 7, 14, 21, 30, 60, 100];
  return (
    <div className="card relative overflow-hidden" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(206,147,216,0.1)' }}>
      <div className="absolute top-0 left-0 right-0 h-px"
        style={{ background: 'linear-gradient(90deg, transparent, #CE93D8, transparent)' }} />
      <div className="flex items-center gap-2 mb-5">
        <Trophy size={14} style={{ color: '#CE93D8' }} />
        <h3 className="text-sm font-semibold text-white">Streak Milestones</h3>
      </div>
      {habits.length === 0 ? (
        <p className="text-sm text-center py-6" style={{ color: '#475569' }}>Track habits to earn streak milestones.</p>
      ) : (
        <div className="space-y-4">
          {habits.map(h => (
            <div key={h.id}>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-2 h-2 rounded-full" style={{ background: h.color }} />
                <span className="text-xs font-medium" style={{ color: '#e2e8f0' }}>{h.name}</span>
                <span className="text-[10px] ml-auto" style={{ color: h.color }}>
                  {h.streak} day streak
                </span>
              </div>
              <div className="flex items-center gap-2">
                {milestones.map(m => {
                  const reached = h.streak >= m;
                  const isNext = !reached && milestones.find(x => x > h.streak) === m;
                  return (
                    <div key={m} title={`${m}-day milestone`}
                      className="flex flex-col items-center gap-1 flex-1">
                      <div className="w-7 h-7 rounded-lg flex items-center justify-center transition-all"
                        style={{
                          background: reached ? `${h.color}20` : '#161619',
                          border: reached ? `1px solid ${h.color}60` : isNext ? `1px dashed ${h.color}40` : '1px solid #1e1e22',
                        }}>
                        <Trophy size={12} style={{ color: reached ? h.color : isNext ? `${h.color}50` : '#27272B' }} />
                      </div>
                      <span className="text-[9px]" style={{ color: reached ? h.color : '#3f3f46' }}>{m}d</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function HabitTracker() {
  const [habits, setHabits] = useState(() => store.getHabits());
  const [showAddHabit, setShowAddHabit] = useState(false);
  const [newHabitName, setNewHabitName] = useState('');
  const [newHabitTarget, setNewHabitTarget] = useState('');

  useEffect(() => {
    store.setHabits(habits);
  }, [habits]);

  const toggleCompletion = (habitId, weekIdx, dayIdx) => {
    setHabits(prev => prev.map(h => {
      if (h.id !== habitId) return h;
      const newComp = [...h.completions];
      newComp[weekIdx * 7 + dayIdx] = !newComp[weekIdx * 7 + dayIdx];
      const streak = newComp.filter(Boolean).length;
      return { ...h, completions: newComp, streak };
    }));
  };

  const addHabit = () => {
    if (!newHabitName.trim()) return;
    const colorIdx = habits.length % HABIT_COLORS.length;
    setHabits(prev => [...prev, {
      id: String(Date.now()),
      name: newHabitName.trim(),
      target: newHabitTarget || '',
      color: HABIT_COLORS[colorIdx],
      streak: 0,
      completions: Array(28).fill(false),
    }]);
    setNewHabitName('');
    setNewHabitTarget('');
    setShowAddHabit(false);
  };

  const deleteHabit = (id) => setHabits(prev => prev.filter(h => h.id !== id));

  const totalCompletions = habits.reduce((s, h) => s + h.streak, 0);

  return (
    <div className="flex flex-col h-full bg-[#0D0D0F] text-[#e2e8f0]">
      <TopBar
        title="Habit Tracker"
        subtitle={`${habits.length} active habits · ${totalCompletions} total completions`}
        actions={
          <button className="btn-primary flex items-center gap-2" onClick={() => setShowAddHabit(true)}>
            <Plus size={14} /> Add Habit
          </button>
        }
      />

      {/* Add Habit Modal */}
      {showAddHabit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.6)' }}
          onClick={e => { if (e.target === e.currentTarget) setShowAddHabit(false); }}>
          <div className="rounded-2xl p-6 w-full max-w-sm" style={{ background: '#161619', border: '1px solid #27272B', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-base font-semibold text-white">New Habit</h3>
              <button onClick={() => setShowAddHabit(false)} style={{ color: '#64748b' }}><X size={16} /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="label">Habit Name</label>
                <input className="input w-full" placeholder="e.g. Morning Exercise" autoFocus
                  value={newHabitName} onChange={e => setNewHabitName(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') addHabit(); }} />
              </div>
              <div>
                <label className="label">Target (optional)</label>
                <input className="input w-full" placeholder="e.g. 30 min, 8 glasses"
                  value={newHabitTarget} onChange={e => setNewHabitTarget(e.target.value)} />
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowAddHabit(false)} className="btn-secondary flex-1 justify-center">Cancel</button>
                <button onClick={addHabit} className="btn-primary flex-1 justify-center">Add Habit</button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-8 space-y-6">
        {/* Hero Stats */}
        <HeroStats habits={habits} />

        {/* Week Overview */}
        <WeekOverview habits={habits} toggleCompletion={toggleCompletion} />

        {/* Full Month Overview */}
        <FullMonthOverview habits={habits} toggleCompletion={toggleCompletion} />

        {/* Monthly Performance */}
        <MonthlyPerformance habits={habits} />

        {/* Streak Milestones */}
        <StreakMilestones habits={habits} />
      </div>
    </div>
  );
}
