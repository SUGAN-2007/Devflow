import { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, Flame, Check, Plus, X, Trash2 } from 'lucide-react';
import TopBar from '../components/TopBar';

const POMODORO_MINS = 25;
const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const HABIT_COLORS = ['#4FC3F7', '#A5D6A7', '#FFAB40', '#CE93D8', '#EF9A9A'];

function PomodoroTimer() {
  const [seconds, setSeconds] = useState(POMODORO_MINS * 60);
  const [running, setRunning] = useState(false);
  const [sessions, setSessions] = useState(0);
  const intervalRef = useRef(null);

  useEffect(() => {
    if (running) {
      intervalRef.current = window.setInterval(() => {
        setSeconds((s) => {
          if (s <= 1) {
            clearInterval(intervalRef.current);
            setRunning(false);
            setSessions((c) => c + 1);
            return POMODORO_MINS * 60;
          }
          return s - 1;
        });
      }, 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [running]);

  const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
  const secs = (seconds % 60).toString().padStart(2, '0');
  const progress = ((POMODORO_MINS * 60 - seconds) / (POMODORO_MINS * 60)) * 100;

  return (
    <div className="card relative overflow-hidden flex flex-col items-center p-6"
      style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(79,195,247,0.2)' }}>
      <div className="absolute top-0 left-0 right-0 h-px"
        style={{ background: 'linear-gradient(90deg, transparent, #4FC3F7, transparent)' }} />
      <h3 className="text-sm font-semibold text-white mb-5">Pomodoro Timer</h3>

      <div className="relative w-28 h-28 mb-4">
        <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="52" fill="none" stroke="#27272B" strokeWidth="6" />
          <circle cx="60" cy="60" r="52" fill="none" stroke="#4FC3F7" strokeWidth="6" strokeLinecap="round"
            strokeDasharray={`${(progress / 100) * (2 * Math.PI * 52)} ${2 * Math.PI * 52}`}
            style={{ filter: 'drop-shadow(0 0 6px rgba(79,195,247,0.5))', transition: 'stroke-dasharray 1s linear' }} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold text-white tabular-nums">{mins}:{secs}</span>
          <span className="text-[10px]" style={{ color: '#64748b' }}>{running ? 'focus' : 'paused'}</span>
        </div>
      </div>

      <p className="text-xs mb-4 text-center" style={{ color: '#64748b' }}>
        {sessions > 0 ? `${sessions} session${sessions > 1 ? 's' : ''} completed` : 'Focus for 25 min, then take a 5 min break'}
      </p>
      <div className="flex items-center gap-3">
        <button onClick={() => setRunning((r) => !r)}
          className="w-11 h-11 rounded-full flex items-center justify-center transition-all"
          style={{ background: running ? '#4FC3F7' : 'linear-gradient(135deg, #4FC3F7, #29B6F6)', color: '#0D0D0F', boxShadow: '0 0 16px rgba(79,195,247,0.4)' }}>
          {running ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <button onClick={() => { setRunning(false); setSeconds(POMODORO_MINS * 60); }}
          className="w-9 h-9 flex items-center justify-center rounded-lg transition-all"
          style={{ border: '1px solid #27272B', color: '#64748b' }}>
          <RotateCcw size={14} />
        </button>
      </div>
    </div>
  );
}

function HabitHeatmap({ habits }) {
  const today = new Date().getDay();
  const weeks = 4;
  return (
    <div className="card relative overflow-hidden" style={{ boxShadow: '0 0 0 1px #27272B, inset 0 1px 0 0 rgba(76,175,80,0.15)' }}>
      <div className="absolute top-0 left-0 right-0 h-px"
        style={{ background: 'linear-gradient(90deg, transparent, #4CAF50, transparent)' }} />
      <h3 className="text-sm font-semibold text-white mb-4">30-Day Habit Streak</h3>
      <div className="space-y-1">
        {Array.from({ length: weeks }).map((_, week) => (
          <div key={week} className="flex gap-1">
            {Array.from({ length: 7 }).map((_, day) => {
              const totalHabits = habits.length;
              const completedOnDay = habits.filter((h) => h.completions[week * 7 + day]).length;
              const ratio = totalHabits > 0 ? completedOnDay / totalHabits : 0;
              const color = ratio === 0 ? '#27272B'
                : ratio < 0.4 ? 'rgba(76,175,80,0.3)'
                : ratio < 0.7 ? 'rgba(76,175,80,0.55)'
                : '#4CAF50';
              return <div key={day} className="w-4 h-4 rounded-sm transition-all" style={{ background: color }} />;
            })}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 mt-3">
        <span className="text-xs" style={{ color: '#475569' }}>Less</span>
        {['#27272B', 'rgba(76,175,80,0.3)', 'rgba(76,175,80,0.55)', '#4CAF50'].map((c, i) => (
          <div key={i} className="w-2.5 h-2.5 rounded-sm" style={{ background: c }} />
        ))}
        <span className="text-xs" style={{ color: '#475569' }}>More</span>
      </div>
    </div>
  );
}

export default function HabitTracker() {
  const todayIdx = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1;
  const [habits, setHabits] = useState([]);
  const [showAddHabit, setShowAddHabit] = useState(false);
  const [newHabitName, setNewHabitName] = useState('');
  const [newHabitTarget, setNewHabitTarget] = useState('');

  const toggleCompletion = (habitId, weekIdx, dayIdx) => {
    setHabits((prev) => prev.map((h) => {
      if (h.id !== habitId) return h;
      const newComp = [...h.completions];
      const idx = weekIdx * 7 + dayIdx;
      newComp[idx] = !newComp[idx];
      const streak = newComp.filter(Boolean).length;
      return { ...h, completions: newComp, streak };
    }));
  };

  const addHabit = () => {
    if (!newHabitName.trim()) return;
    const colorIdx = habits.length % HABIT_COLORS.length;
    setHabits((prev) => [...prev, {
      id: String(Date.now()),
      name: newHabitName.trim(),
      target: newHabitTarget || '1 session',
      color: HABIT_COLORS[colorIdx],
      streak: 0,
      completions: Array(28).fill(false),
    }]);
    setNewHabitName('');
    setNewHabitTarget('');
    setShowAddHabit(false);
  };

  const deleteHabit = (id) => setHabits((prev) => prev.filter((h) => h.id !== id));

  const totalStreak = habits.reduce((s, h) => s + h.streak, 0);

  return (
    <div className="flex flex-col h-full">
      <TopBar title="Habit Tracker" subtitle={`${totalStreak} total completions tracked`}
        actions={<button className="btn-primary flex items-center gap-2" onClick={() => setShowAddHabit(true)}><Plus size={14} />Add Habit</button>}
      />

      {/* Add Habit Modal */}
      {showAddHabit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.6)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowAddHabit(false); }}>
          <div className="rounded-2xl p-6 w-full max-w-sm" style={{ background: '#161619', border: '1px solid #27272B', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-base font-semibold text-white">New Habit</h3>
              <button onClick={() => setShowAddHabit(false)} style={{ color: '#64748b' }}><X size={16} /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="label">Habit Name</label>
                <input className="input w-full" placeholder="e.g. Morning Exercise" autoFocus
                  value={newHabitName} onChange={(e) => setNewHabitName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') addHabit(); }} />
              </div>
              <div>
                <label className="label">Target (optional)</label>
                <input className="input w-full" placeholder="e.g. 30 min, 8 glasses"
                  value={newHabitTarget} onChange={(e) => setNewHabitTarget(e.target.value)} />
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
        <div className="grid grid-cols-3 gap-6">
          <div className="col-span-2 space-y-4">
            {/* Weekly Habits Table */}
            <div className="card relative overflow-hidden" style={{ boxShadow: '0 0 0 1px #27272B' }}>
              <div className="absolute top-0 left-0 right-0 h-px"
                style={{ background: 'linear-gradient(90deg, transparent, #4FC3F7, transparent)' }} />
              <h3 className="text-sm font-semibold text-white mb-6">Weekly Habits</h3>

              {habits.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: 'rgba(79,195,247,0.1)' }}>
                    <Plus size={20} style={{ color: '#4FC3F7' }} />
                  </div>
                  <p className="text-sm" style={{ color: '#475569' }}>No habits yet. Add your first habit!</p>
                  <button className="btn-primary flex items-center gap-2" onClick={() => setShowAddHabit(true)}>
                    <Plus size={14} />Add Habit
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr>
                        <th className="text-left pb-4 pr-4 text-xs font-medium" style={{ color: '#64748b' }}>Habit</th>
                        {weekDays.map((day, i) => (
                          <th key={day} className="text-center pb-4 px-1 text-xs font-medium"
                            style={{ color: i === todayIdx ? '#4FC3F7' : '#64748b' }}>{day}</th>
                        ))}
                        <th className="text-right pb-4 pl-4 text-xs font-medium" style={{ color: '#64748b' }}>Streak</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {habits.map((h) => {
                        const thisWeekOffset = 3 * 7; // last week in the 4-week grid
                        return (
                          <tr key={h.id} style={{ borderTop: '1px solid #1e293b' }}>
                            <td className="py-4 pr-4">
                              <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: h.color }} />
                                <span className="text-sm" style={{ color: '#cbd5e1' }}>{h.name}</span>
                                <span className="text-[10px]" style={{ color: '#475569' }}>{h.target}</span>
                              </div>
                            </td>
                            {weekDays.map((_, dayIdx) => {
                              const flatIdx = thisWeekOffset + dayIdx;
                              const done = h.completions[flatIdx];
                              const isToday = dayIdx === todayIdx;
                              return (
                                <td key={dayIdx} className="text-center py-4 px-1">
                                  <button
                                    onClick={() => toggleCompletion(h.id, 3, dayIdx)}
                                    className="w-6 h-6 rounded border transition-all mx-auto flex items-center justify-center"
                                    style={{
                                      background: done ? h.color : 'transparent',
                                      borderColor: done ? h.color : isToday ? h.color + '60' : '#27272B',
                                      boxShadow: isToday && !done ? `0 0 0 1px ${h.color}40` : undefined,
                                    }}>
                                    {done && <Check size={12} color="#0D0D0F" strokeWidth={3} />}
                                  </button>
                                </td>
                              );
                            })}
                            <td className="text-right py-4 pl-4">
                              <div className="flex items-center gap-1 justify-end">
                                <Flame size={12} style={{ color: h.color }} />
                                <span className="text-xs font-semibold" style={{ color: h.color }}>{h.streak}</span>
                              </div>
                            </td>
                            <td className="py-4 pl-2">
                              <button onClick={() => deleteHabit(h.id)} className="opacity-50 hover:opacity-100 transition-opacity"
                                style={{ color: '#EF9A9A' }}>
                                <Trash2 size={12} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="col-span-1 space-y-4">
            <PomodoroTimer />
            <HabitHeatmap habits={habits} />
          </div>
        </div>

        {/* Habit summary cards */}
        {habits.length > 0 && (
          <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${Math.min(habits.length, 5)}, 1fr)` }}>
            {habits.map((h) => {
              const thisWeekCompletions = weekDays.filter((_, i) => h.completions[3 * 7 + i]).length;
              return (
                <div key={h.id} className="card p-6 text-center relative overflow-hidden" style={{ boxShadow: '0 0 0 1px #27272B' }}>
                  <div className="absolute top-0 left-0 right-0 h-px"
                    style={{ background: `linear-gradient(90deg, transparent, ${h.color}, transparent)` }} />
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center mx-auto mb-3"
                    style={{ background: `${h.color}20`, border: `1px solid ${h.color}40` }}>
                    <Flame size={18} style={{ color: h.color }} />
                  </div>
                  <p className="text-2xl font-bold text-white">{h.streak}</p>
                  <p className="text-xs mt-2" style={{ color: '#64748b' }}>{h.name}</p>
                  <p className="text-xs mt-1" style={{ color: '#475569' }}>{thisWeekCompletions}/7 this week</p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
