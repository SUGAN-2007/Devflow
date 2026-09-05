import { useState, useEffect, useRef } from "react";
import { store } from '../store';
import { supabase } from '../supabase';
import TopBar from '../components/TopBar';
import {
  Moon,
  Droplets,
  Footprints,
  Dumbbell,
  BookOpen,
  PenTool,
  Laptop,
  Activity,
  Apple,
  Pill,
  Ban,
  Star,
  Zap,
  Calendar,
  CalendarDays,
  BarChart3,
  Brain,
  Flame,
  ClipboardList
} from "lucide-react";

const emojiIconMap = {
  "😴": Moon,
  "💤": Moon,
  "💧": Droplets,
  "🚶": Footprints,
  "💪": Dumbbell,
  "📖": BookOpen,
  "✍️": PenTool,
  "💻": Laptop,
  "🧘": Brain,
  "🏃": Flame,
  "🍏": Apple,
  "💊": Pill,
  "🚭": Ban,
  "⭐": Star,
};

function HabitIcon({ emoji, size = 14, style = {} }) {
  const Icon = emojiIconMap[emoji];
  if (Icon) {
    return <Icon size={size} style={{ display: "inline-block", verticalAlign: "middle", ...style }} />;
  }
  return <span style={{ fontSize: size, ...style }}>{emoji}</span>;
}

// ── THEME TOKENS ──────────────────────────────────────────────────────────────
const T = {
  bg: "#000000", sf: "#000000", cd: "#09090b", cd2: "#0f0f11",
  br: "#1e1e22", bs: "#09090b", tx: "#E8E8EB", su: "#888892",
  dm: "#3F3F46",
  cy: "var(--color-accent-cyan)",
  pu: "var(--color-accent-purple)",
  gn: "var(--color-accent-green)",
  or: "var(--color-accent-orange)",
  pk: "var(--color-accent-pink)",
  yw: "var(--color-accent-cyan)",
  tl: "var(--color-accent-purple)",
  rd: "var(--color-accent-pink)",
};

const HABIT_COLORS = [T.cy, T.gn, T.or, T.pu, T.pk, T.yw, T.tl, "#F9A8D4", "#6EE7B7", "#FCA5A5"];
const WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const FULL_MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];



const DEFAULT_HABITS = [
  { id: "h1", name: "Sleep 7 hrs", emoji: "😴", color: T.cy, target: "7h | 7" },
  { id: "h2", name: "3L Water", emoji: "💧", color: T.gn, target: "3L | 7" },
  { id: "h3", name: "10,000 Steps", emoji: "🚶", color: T.or, target: "10k | 7" },
  { id: "h4", name: "Workout 30 mins", emoji: "💪", color: T.pu, target: "30m | 4" },
];

// ── HELPERS ───────────────────────────────────────────────────────────────────
function getDateKey(date) { return date.toISOString().split("T")[0]; }
function getTodayKey() { return getDateKey(new Date()); }
function getDowIdx(date) { const d = date.getDay(); return d === 0 ? 6 : d - 1; }
function addDays(date, n) { const d = new Date(date); d.setDate(d.getDate() + n); return d; }

function getWeekDates(anchor = new Date()) {
  const dow = getDowIdx(anchor);
  const mon = addDays(anchor, -dow);
  return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
}

function getMonthDates(year, month) {
  const days = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: days }, (_, i) => new Date(year, month, i + 1));
}

function calcStreak(logs, habits) {
  let streak = 0;
  const today = new Date(); today.setHours(0,0,0,0);
  for (let i = 0; i < 365; i++) {
    const d = addDays(today, -i);
    const key = getDateKey(d);
    const dayLog = logs[key] || {};
    const allDone = habits.length > 0 && habits.every(h => dayLog[h.id]);
    if (allDone) streak++;
    else if (i > 0) break;
  }
  return streak;
}

function calcDayProgress(logs, habits, key) {
  if (!habits.length) return 0;
  const dayLog = logs[key] || {};
  return Math.round(habits.filter(h => dayLog[h.id]).length / habits.length * 100);
}

function calcDayScore(logs, habits, key) {
  if (!habits.length) return { done: 0, total: 0, pct: 0 };
  const dayLog = logs[key] || {};
  const done = habits.filter(h => dayLog[h.id]).length;
  return { done, total: habits.length, pct: Math.round(done / habits.length * 100) };
}

// ── SUB COMPONENTS ────────────────────────────────────────────────────────────
function ProgressBar({ pct, color = T.cy, height = 4 }) {
  return (
    <div style={{ height, background: T.br, borderRadius: 99, overflow: "hidden", flex: 1 }}>
      <div style={{
        height: "100%", width: `${pct}%`, borderRadius: 99,
        background: pct === 100 ? `linear-gradient(90deg, ${color}, color-mix(in srgb, ${color} 80%, transparent))` : color,
        transition: "width .4s ease",
        boxShadow: pct > 0 ? `0 0 6px color-mix(in srgb, ${color} 38%, transparent)` : "none",
      }} />
    </div>
  );
}

function CheckCell({ done, color, onClick, isToday, disabled }) {
  const isDisabled = disabled !== undefined ? disabled : !isToday;
  const Tag = onClick && !isDisabled ? 'button' : 'div';
  return (
    <Tag 
      onClick={!isDisabled ? onClick : undefined} 
      title={isDisabled ? "Only today's habits can be edited" : undefined}
      style={{
        width: 22, height: 22, borderRadius: 5, flexShrink: 0,
        border: `1.5px solid ${done ? color : isToday ? `color-mix(in srgb, ${color} 38%, transparent)` : T.br}`,
        background: done ? `color-mix(in srgb, ${color} 13%, transparent)` : "transparent",
        cursor: !isDisabled ? "pointer" : "not-allowed",
        opacity: isDisabled ? 0.35 : 1,
        display: "flex", alignItems: "center", justifyContent: "center",
        transition: "all .15s ease",
      }}
    >
      {done && <span style={{ color, fontSize: 12, lineHeight: 1, fontWeight: 700 }}>✓</span>}
    </Tag>
  );
}

function Badge({ children, color }) {
  return (
    <span style={{
      padding: "2px 8px", borderRadius: 99, fontSize: 10, fontWeight: 600,
      background: `${color}18`, color, border: `1px solid ${color}30`,
    }}>{children}</span>
  );
}

function SectionHeader({ icon, title, children }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
      <div className="flex items-center gap-2">
        <span style={{ fontSize: 14 }}>{icon}</span>
        <span style={{ fontSize: 14, fontWeight: 700, color: T.tx }}>{title}</span>
      </div>
      {children && (
        <div className="flex items-center flex-wrap gap-2">
          {children}
        </div>
      )}
    </div>
  );
}

function Card({ children, style = {}, accent }) {
  return (
    <div style={{
      background: T.sf, border: `1px solid ${T.br}`, borderRadius: 14,
      padding: 20, position: "relative", overflow: "hidden",
      boxShadow: accent ? `inset 0 1px 0 0 ${accent}25` : undefined,
      ...style,
    }}>
      {accent && <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />}
      {children}
    </div>
  );
}

// ── WEEK OVERVIEW ─────────────────────────────────────────────────────────────
function WeekOverview({ habits, logs, toggleLog, anchor, setAnchor }) {
  const [subTab, setSubTab] = useState("log");
  const weekDates = getWeekDates(anchor);
  const todayKey = getTodayKey();

  return (
    <Card accent={T.cy}>
      <SectionHeader icon={<Calendar size={14} />} title="Week Overview">
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <div className="hidden sm:flex items-center gap-1.5">
            {["log", "chart"].map(t => (
              <button key={t} onClick={() => setSubTab(t)} style={{
                padding: "4px 12px", borderRadius: 8, fontSize: 11, fontWeight: 600, border: "none", cursor: "pointer",
                background: subTab === t ? T.cy : T.cd, color: subTab === t ? T.bg : T.su, transition: "all .15s",
              }}>{t === "log" ? "Log Habits" : "Weekly Progress Chart"}</button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 4 }}>
            <button onClick={() => setAnchor(a => addDays(a, -7))} style={{ width: 24, height: 24, borderRadius: 6, border: `1px solid ${T.br}`, background: T.cd, color: T.su, cursor: "pointer", fontSize: 11 }}>‹</button>
            <button onClick={() => setAnchor(new Date())} style={{ padding: "0 8px", height: 24, borderRadius: 6, border: `1px solid ${T.br}`, background: T.cd, color: T.su, cursor: "pointer", fontSize: 10 }}>Week {Math.ceil(anchor.getDate() / 7)}</button>
            <button onClick={() => setAnchor(a => addDays(a, 7))} style={{ width: 24, height: 24, borderRadius: 6, border: `1px solid ${T.br}`, background: T.cd, color: T.su, cursor: "pointer", fontSize: 11 }}>›</button>
          </div>
        </div>
      </SectionHeader>

      {/* Desktop Log Habits Table (hidden on mobile) */}
      {subTab === "log" && (
        <div className="hidden sm:block" style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 720 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${T.bs}` }}>
                <th style={{ textAlign: "left", padding: "6px 12px", fontSize: 10, color: T.su, fontWeight: 600, minWidth: 100 }}>DATE</th>
                <th style={{ textAlign: "left", padding: "6px 12px", fontSize: 10, color: T.su, fontWeight: 600, minWidth: 140 }}>PROGRESS BAR</th>
                {habits.map(h => {
                  const parts = (h.target || "").split(" | ");
                  const tVal = parts[0]?.trim();
                  const fVal = parts[1]?.trim() || "7";
                  const freqLabel = fVal === "7" ? "Daily" : `${fVal}d/wk`;
                  const hoverText = `${h.name}${tVal ? ` (Target: ${tVal})` : ""} - ${freqLabel}`;
                  return (
                    <th key={h.id} style={{ textAlign: "center", padding: "4px 3px", width: 28 }} title={hoverText}>
                      <HabitIcon emoji={h.emoji} size={14} style={{ color: h.color }} />
                    </th>
                  );
                })}
                <th style={{ textAlign: "left", padding: "6px 12px", fontSize: 10, color: T.su, fontWeight: 600, minWidth: 100 }}>DAILY STATUS</th>
                <th style={{ textAlign: "left", padding: "6px 8px", fontSize: 10, color: T.su, fontWeight: 600, minWidth: 80 }}>NOTES</th>
              </tr>
            </thead>
            <tbody>
              {weekDates.map((date, di) => {
                const key = getDateKey(date);
                const isToday = key === todayKey;
                const { done, total, pct } = calcDayScore(logs, habits, key);
                const dayLog = logs[key] || {};
                return (
                  <tr key={key} style={{
                    borderBottom: `1px solid ${T.bs}`,
                    background: isToday ? `${T.cy}06` : "transparent",
                    transition: "background .1s",
                  }}>
                    <td style={{ padding: "8px 12px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        {isToday && <span style={{ width: 6, height: 6, borderRadius: 99, background: T.cy, flexShrink: 0 }} />}
                        <span style={{ fontSize: 12, color: isToday ? T.cy : T.tx, fontWeight: isToday ? 600 : 400 }}>
                          {date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                        </span>
                      </div>
                    </td>
                    <td style={{ padding: "8px 12px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <ProgressBar pct={pct} color={pct === 100 ? T.gn : T.cy} height={5} />
                        <span style={{ fontSize: 10, color: pct === 100 ? T.gn : T.su, fontWeight: 600, minWidth: 28 }}>{pct}%</span>
                      </div>
                    </td>
                    {habits.map(h => {
                      const parts = (h.target || "").split(" | ");
                      const tVal = parts[0]?.trim();
                      const fVal = parts[1]?.trim() || "7";
                      const freqLabel = fVal === "7" ? "Daily" : `${fVal}d/wk`;
                      const hoverText = `${h.name}${tVal ? ` (Target: ${tVal})` : ""} - ${freqLabel}`;
                      return (
                        <td key={h.id} style={{ textAlign: "center", padding: "8px 3px" }} title={hoverText}>
                          <CheckCell done={!!dayLog[h.id]} color={h.color} isToday={isToday} disabled={!isToday}
                            onClick={() => toggleLog(key, h.id)} />
                        </td>
                      );
                    })}
                    <td style={{ padding: "8px 12px" }}>
                      {pct === 100
                        ? <Badge color={T.gn}>✦ Perfect day!</Badge>
                        : done > 0
                        ? <Badge color={T.cy}>{done}/{total} done</Badge>
                        : <span style={{ fontSize: 10, color: T.dm }}>✎ Start logging</span>
                      }
                    </td>
                    <td style={{ padding: "8px 8px" }}>
                      <span style={{ fontSize: 10, color: T.dm }}>—</span>
                    </td>
                  </tr>
                );
              })}
              {/* Average row */}
              <tr style={{ borderTop: `1px solid ${T.br}`, background: T.cd }}>
                <td style={{ padding: "8px 12px" }}>
                  <span style={{ fontSize: 10, color: T.dm, fontWeight: 600, letterSpacing: "0.05em" }}>AVERAGE</span>
                </td>
                <td />
                {habits.map(h => {
                  const avg = Math.round(weekDates.filter(d => (logs[getDateKey(d)] || {})[h.id]).length / 7 * 100);
                  return (
                    <td key={h.id} style={{ textAlign: "center", padding: "8px 3px" }}>
                      <span style={{ fontSize: 10, color: avg > 60 ? h.color : T.dm, fontWeight: 600 }}>{avg}%</span>
                    </td>
                  );
                })}
                <td /><td />
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* Weekly progress chart (Always shown on mobile; shown on desktop when subTab === 'chart') */}
      <div className={subTab === "chart" ? "block" : "block sm:hidden"} style={{ padding: "8px 0" }}>
        {weekDates.map(date => {
          const key = getDateKey(date);
          const isToday = key === todayKey;
          const pct = calcDayProgress(logs, habits, key);
          return (
            <div key={key} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
              <span style={{ fontSize: 11, color: isToday ? T.cy : T.su, width: 28, textAlign: "right", fontWeight: isToday ? 700 : 400 }}>
                {WEEK_DAYS[getDowIdx(date)]}
              </span>
              <span style={{ fontSize: 10, color: isToday ? T.cy : T.dm, width: 80 }}>
                {date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </span>
              <ProgressBar pct={pct} color={isToday ? T.cy : pct === 100 ? T.gn : T.pu} height={8} />
              <span style={{ fontSize: 11, color: pct === 100 ? T.gn : T.su, width: 32, textAlign: "right", fontWeight: 600 }}>{pct}%</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

// ── HABIT LIST ────────────────────────────────────────────────────────────────
function HabitList({ habits, onAdd, onDelete }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("😴");
  const [targetVal, setTargetVal] = useState("");
  const [frequency, setFrequency] = useState("7");
  const inputRef = useRef(null);

  const EMOJI_OPTIONS = ["😴", "💧", "🚶", "💪", "📖", "✍️", "💻", "🧘", "🏃", "🍏", "💊", "🚭", "⭐"];

  const assignedColor = HABIT_COLORS[habits.length % HABIT_COLORS.length] || T.cy;

  const submit = () => {
    if (!name.trim()) return;
    const combinedTarget = targetVal.trim() ? `${targetVal.trim()} | ${frequency}` : `| ${frequency}`;
    onAdd({
      id: `h${Date.now()}`,
      name: name.trim(),
      emoji,
      color: assignedColor,
      target: combinedTarget
    });
    setName("");
    setEmoji("😴");
    setTargetVal("");
    setFrequency("7");
    setAdding(false);
  };

  return (
    <Card accent={T.pu} style={{ marginBottom: 20 }}>
      <SectionHeader icon={<ClipboardList size={14} />} title="Habit List">
        <button onClick={() => { setAdding(true); setTimeout(() => inputRef.current?.focus(), 50); }} style={{
          padding: "4px 12px", borderRadius: 8, fontSize: 11, fontWeight: 600,
          border: "none", cursor: "pointer", background: T.cy, color: T.bg,
        }}>+ Add Habit</button>
      </SectionHeader>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {habits.map(h => {
          const parts = (h.target || "").split(" | ");
          const tVal = parts[0]?.trim();
          const fVal = parts[1]?.trim() || "7";
          const freqLabel = fVal === "7" ? "Daily" : `${fVal}d/wk`;
          const displayLabel = tVal ? `${tVal} (${freqLabel})` : freqLabel;
          const hoverText = `${h.name}${tVal ? ` - Target: ${tVal}` : ""} (${freqLabel})`;

          return (
            <div key={h.id} title={hoverText} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", borderRadius: 8, background: T.cd, border: `1px solid ${T.bs}` }}>
              <HabitIcon emoji={h.emoji} size={14} style={{ color: h.color }} />
              <span style={{ fontSize: 12, color: h.color, fontWeight: 500, flex: 1 }}>{h.name}</span>
              <span style={{ fontSize: 10, color: T.dm, background: T.br, borderRadius: 4, padding: "1px 5px" }}>
                {displayLabel}
              </span>
              <button onClick={() => onDelete(h.id)} style={{ background: "none", border: "none", color: T.dm, cursor: "pointer", fontSize: 12, padding: "0 2px", lineHeight: 1 }} title="Remove">×</button>
            </div>
          );
        })}
      </div>
      {adding && (
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10, padding: 16, borderRadius: 10, background: T.cd, border: `1px solid ${T.cy}40` }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <div style={{ width: 36, height: 36, background: T.br, border: `1px solid ${T.br}`, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <HabitIcon emoji={emoji} size={16} style={{ color: assignedColor }} />
            </div>
            <input ref={inputRef} value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === "Enter") submit(); if (e.key === "Escape") setAdding(false); }}
              placeholder="Habit name..." style={{ flex: 1, background: T.br, border: `1px solid ${T.br}`, borderRadius: 6, color: T.tx, fontSize: 12, padding: "8px 12px", outline: "none" }} />
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {EMOJI_OPTIONS.map(em => (
              <button key={em} onClick={() => setEmoji(em)} style={{ background: emoji === em ? `${T.cy}30` : "transparent", border: emoji === em ? `1px solid ${T.cy}` : `1px solid ${T.br}`, borderRadius: 6, width: 28, height: 28, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: emoji === em ? T.cy : T.su }}>
                <HabitIcon emoji={em} size={14} />
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input value={targetVal} onChange={e => setTargetVal(e.target.value)}
              placeholder="Target (e.g. 3L, 30m, 10k)..." style={{ flex: 1, background: T.br, border: `1px solid ${T.br}`, borderRadius: 6, color: T.tx, fontSize: 11, padding: "6px 10px", outline: "none" }} />
            
            <select value={frequency} onChange={e => setFrequency(e.target.value)} style={{ background: T.br, border: `1px solid ${T.br}`, borderRadius: 6, color: T.tx, fontSize: 11, padding: "6px 10px", outline: "none", cursor: "pointer" }}>
              <option value="7">Daily</option>
              <option value="6">6 days / week</option>
              <option value="5">5 days / week</option>
              <option value="4">4 days / week</option>
              <option value="3">3 days / week</option>
              <option value="2">2 days / week</option>
              <option value="1">1 day / week</option>
            </select>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", marginTop: 4 }}>
            <div style={{ display: "flex", gap: 6 }}>
              <button onClick={submit} style={{ padding: "6px 16px", borderRadius: 6, background: T.cy, color: T.bg, border: "none", cursor: "pointer", fontSize: 11, fontWeight: 700 }}>Add</button>
              <button onClick={() => setAdding(false)} style={{ padding: "6px 12px", borderRadius: 6, background: T.cd2, color: T.su, border: `1px solid ${T.br}`, cursor: "pointer", fontSize: 11 }}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

// ── FULL MONTH OVERVIEW ───────────────────────────────────────────────────────
function FullMonthOverview({ habits, logs, toggleLog, monthYear }) {
  const [my, setMy] = useState(monthYear || { year: new Date().getFullYear(), month: new Date().getMonth() });
  const monthDates = getMonthDates(my.year, my.month);
  const todayKey = getTodayKey();

  return (
    <Card accent={T.gn} style={{ marginBottom: 20 }}>
      <SectionHeader icon={<Calendar size={14} />} title="Full Month Overview">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, color: T.su }}>{FULL_MONTHS[my.month]} {my.year}</span>
          <button onClick={() => setMy(m => { const d = new Date(m.year, m.month - 1); return { year: d.getFullYear(), month: d.getMonth() }; })} style={{ width: 24, height: 24, borderRadius: 6, border: `1px solid ${T.br}`, background: T.cd, color: T.su, cursor: "pointer", fontSize: 11 }}>‹</button>
          <button onClick={() => setMy({ year: new Date().getFullYear(), month: new Date().getMonth() })} style={{ padding: "0 8px", height: 24, borderRadius: 6, border: `1px solid ${T.br}`, background: T.cd, color: T.su, cursor: "pointer", fontSize: 10 }}>This Month</button>
          <button onClick={() => setMy(m => { const d = new Date(m.year, m.month + 1); return { year: d.getFullYear(), month: d.getMonth() }; })} style={{ width: 24, height: 24, borderRadius: 6, border: `1px solid ${T.br}`, background: T.cd, color: T.su, cursor: "pointer", fontSize: 11 }}>›</button>
        </div>
      </SectionHeader>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 800 }}>
          <thead>
            <tr style={{ borderBottom: `1px solid ${T.bs}` }}>
              <th style={{ textAlign: "left", padding: "6px 12px", fontSize: 10, color: T.su, fontWeight: 600, minWidth: 110 }}>DATE</th>
              <th style={{ textAlign: "left", padding: "6px 12px", fontSize: 10, color: T.su, fontWeight: 600, minWidth: 120 }}>PROGRESS BAR</th>
              {habits.map(h => {
                const parts = (h.target || "").split(" | ");
                const tVal = parts[0]?.trim();
                const fVal = parts[1]?.trim() || "7";
                const freqLabel = fVal === "7" ? "Daily" : `${fVal}d/wk`;
                const hoverText = `${h.name}${tVal ? ` (Target: ${tVal})` : ""} - ${freqLabel}`;
                return (
                  <th key={h.id} style={{ textAlign: "center", padding: "4px 3px", width: 26 }} title={hoverText}>
                    <HabitIcon emoji={h.emoji} size={13} style={{ color: h.color }} />
                  </th>
                );
              })}
              <th style={{ padding: "6px 12px", fontSize: 10, color: T.su, fontWeight: 600, minWidth: 90 }}>DAILY STATUS</th>
              <th style={{ padding: "6px 8px", fontSize: 10, color: T.su, fontWeight: 600, minWidth: 70 }}>MONTH</th>
            </tr>
          </thead>
          <tbody>
            {monthDates.map(date => {
              const key = getDateKey(date);
              const isToday = key === todayKey;
              const { done, total, pct } = calcDayScore(logs, habits, key);
              const dayLog = logs[key] || {};
              return (
                <tr key={key} style={{ borderBottom: `1px solid ${T.bs}`, background: isToday ? `${T.cy}06` : "transparent" }}>
                  <td style={{ padding: "6px 12px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      {isToday && <span style={{ width: 5, height: 5, borderRadius: 99, background: T.cy, flexShrink: 0 }} />}
                      <span style={{ fontSize: 11, color: isToday ? T.cy : T.tx, fontWeight: isToday ? 600 : 400 }}>
                        {date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </span>
                    </div>
                  </td>
                  <td style={{ padding: "6px 12px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <ProgressBar pct={pct} color={pct === 100 ? T.gn : T.cy} height={4} />
                      <span style={{ fontSize: 10, color: pct === 100 ? T.gn : T.dm, fontWeight: 600, minWidth: 26 }}>{pct}%</span>
                    </div>
                  </td>
                  {habits.map(h => {
                    const parts = (h.target || "").split(" | ");
                    const tVal = parts[0]?.trim();
                    const fVal = parts[1]?.trim() || "7";
                    const freqLabel = fVal === "7" ? "Daily" : `${fVal}d/wk`;
                    const hoverText = `${h.name}${tVal ? ` (Target: ${tVal})` : ""} - ${freqLabel}`;
                    return (
                      <td key={h.id} style={{ textAlign: "center", padding: "6px 3px" }} title={hoverText}>
                        <CheckCell done={!!dayLog[h.id]} color={h.color} isToday={isToday} disabled={!isToday} onClick={() => toggleLog(key, h.id)} />
                      </td>
                    );
                  })}
                  <td style={{ padding: "6px 12px" }}>
                    {pct === 100
                      ? <Badge color={T.gn}>✦ Perfect</Badge>
                      : done > 0
                      ? <span style={{ fontSize: 10, color: T.cy }}>✎ {done}/{total}</span>
                      : <span style={{ fontSize: 10, color: T.dm }}>✎ Start logging</span>
                    }
                  </td>
                  <td style={{ padding: "6px 8px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <Calendar size={12} style={{ color: T.dm }} />
                      <span style={{ fontSize: 10, color: T.dm }}>{MONTHS[my.month]} | {String(my.year).slice(2)}</span>
                    </div>
                  </td>
                </tr>
              );
            })}
            {/* Average */}
            <tr style={{ borderTop: `1px solid ${T.br}`, background: T.cd }}>
              <td style={{ padding: "8px 12px" }}><span style={{ fontSize: 10, color: T.dm, fontWeight: 600, letterSpacing: "0.05em" }}>AVERAGE</span></td>
              <td />
              {habits.map(h => {
                const avg = Math.round(monthDates.filter(d => (logs[getDateKey(d)] || {})[h.id]).length / monthDates.length * 100);
                return <td key={h.id} style={{ textAlign: "center", padding: "8px 3px" }}><span style={{ fontSize: 10, color: avg > 50 ? h.color : T.dm, fontWeight: 600 }}>{avg}%</span></td>;
              })}
              <td /><td />
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ── MONTHLY PERFORMANCE ───────────────────────────────────────────────────────
function MonthlyPerformance({ logs, habits }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());

  return (
    <Card accent={T.or} style={{ marginBottom: 20 }}>
      <SectionHeader icon={<BarChart3 size={14} />} title="Monthly Performance Overview">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button onClick={() => setYear(y => y - 1)} style={{ width: 24, height: 24, borderRadius: 6, border: `1px solid ${T.br}`, background: T.cd, color: T.su, cursor: "pointer", fontSize: 11 }}>‹</button>
          <span style={{ fontSize: 12, color: T.su, minWidth: 36, textAlign: "center" }}>{year}</span>
          <button onClick={() => setYear(y => y + 1)} style={{ width: 24, height: 24, borderRadius: 6, border: `1px solid ${T.br}`, background: T.cd, color: T.su, cursor: "pointer", fontSize: 11 }}>›</button>
        </div>
      </SectionHeader>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
        {FULL_MONTHS.map((mName, mi) => {
          const isCurrent = mi === now.getMonth() && year === now.getFullYear();
          const isPast = new Date(year, mi, 1) < new Date(now.getFullYear(), now.getMonth(), 1);
          const monthDays = getMonthDates(year, mi);
          const pct = habits.length === 0 ? 0 : Math.round(
            monthDays.reduce((s, d) => s + calcDayProgress(logs, habits, getDateKey(d)), 0) / monthDays.length
          );
          const monthStr = `${MONTHS[mi]} | ${String(year).slice(2)}`;

          return (
            <div key={mi} style={{
              borderRadius: 10, padding: "14px 14px 12px",
              border: `1px solid ${isCurrent ? T.or + "60" : T.bs}`,
              background: isCurrent ? `${T.or}08` : T.cd,
              transition: "all .15s",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
                <Calendar size={12} style={{ color: isCurrent ? T.or : isPast ? T.su : T.dm }} />
                <span style={{ fontSize: 11, color: isCurrent ? T.or : isPast ? T.su : T.dm, fontWeight: isCurrent ? 700 : 500 }}>{monthStr}</span>
              </div>
              <div style={{ marginBottom: 6 }}>
                <ProgressBar pct={isPast || isCurrent ? pct : 0} color={pct > 75 ? T.gn : pct > 50 ? T.cy : pct > 25 ? T.or : T.pk} height={5} />
              </div>
              {(isPast || isCurrent) ? (
                <span style={{ fontSize: 11, fontWeight: 700, color: pct > 75 ? T.gn : pct > 50 ? T.cy : pct > 25 ? T.or : T.pk }}>{pct}%</span>
              ) : (
                <span style={{ fontSize: 10, color: T.dm }}>—</span>
              )}
              {isCurrent && <span style={{ marginLeft: 6, fontSize: 9, color: T.or }}>current</span>}
            </div>
          );
        })}
      </div>
    </Card>
  );
}



// ── STAT CARDS ────────────────────────────────────────────────────────────────
function StatCards({ logs, habits }) {
  const streak = calcStreak(logs, habits);
  const todayKey = getTodayKey();
  const { done, total, pct } = calcDayScore(logs, habits, todayKey);
  const perfectDays = Object.values(logs).filter(dayLog =>
    dayLog && typeof dayLog === 'object' && habits.length > 0 && habits.every(h => dayLog[h.id])
  ).length;
  const totalLogs = Object.values(logs).reduce((s, d) => s + (d && typeof d === 'object' ? Object.values(d).filter(Boolean).length : 0), 0);

  const cards = [
    { v: `${done}/${total}`, l: "Today", s: `${pct}% complete`, c: T.cy },
    { v: `${streak}d`, l: "Streak", s: "consecutive days", c: T.or },
    { v: perfectDays, l: "Perfect Days", s: "100% completed", c: T.gn },
    { v: totalLogs, l: "Total Logs", s: "habit completions", c: T.pu },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-5">
      {cards.map((c, i) => (
        <div key={i} style={{ background: T.sf, border: `1px solid ${T.br}`, borderRadius: 12, padding: "14px 14px 12px", position: "relative", overflow: "hidden" }}>
          <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, transparent, ${c.c}, transparent)` }} />
          <div style={{ fontSize: 24, fontWeight: 800, color: c.c, lineHeight: 1, marginBottom: 4 }}>{c.v}</div>
          <div style={{ fontSize: 11, fontWeight: 600, color: T.su }}>{c.l}</div>
          <div style={{ fontSize: 10, color: T.dm }}>{c.s}</div>
        </div>
      ))}
    </div>
  );
}

// ── COUNTDOWN WIDGET ──────────────────────────────────────────────────────────
function CountdownWidget() {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);

  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
  const diff = Math.max(0, endOfMonth - now);
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);

  return (
    <div style={{ background: T.sf, border: `1px solid ${T.br}`, borderRadius: 12, padding: 14, marginBottom: 16, position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, transparent, ${T.cy}, transparent)` }} />
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2 mb-2.5">
        {[{ v: days, l: "days" }, { v: hours, l: "hours" }, { v: mins, l: "mins" }, { v: secs, l: "secs" }].map(({ v, l }) => (
          <div key={l} style={{ background: T.cd2, border: `1px solid ${T.br}`, borderRadius: 8, padding: "8px 4px", textAlign: "center", minWidth: 0 }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: T.tx, fontFamily: "monospace", lineHeight: 1.1 }}>{String(v).padStart(2, "0")}</div>
            <div style={{ fontSize: 9, color: T.dm, fontWeight: 600, marginTop: 2 }}>{l}</div>
          </div>
        ))}
      </div>
      <div style={{ textAlign: "center", fontSize: 11, color: T.su, fontWeight: 600 }}>Left in This Month</div>
    </div>
  );
}

// ── MAIN PAGE ─────────────────────────────────────────────────────────────────
export default function HabitTracker2() {
  const [habits, setHabits] = useState([]);
  const [logs, setLogs] = useState({});
  const [anchor, setAnchor] = useState(new Date());
  const [activeSection, setActiveSection] = useState("all");

  // Load initial habits & logs from Supabase with fallbacks
  useEffect(() => {
    const localHabits = localStorage.getItem("gl_habits2");
    const localLogs = localStorage.getItem("gl_logs2");

    Promise.all([
      store.apiGet('/api/habits', () => store.getHabits()),
      store.apiGet('/api/settings', () => ({}))
    ]).then(([habitsData, settingsData]) => {
      const serverLogs = settingsData?.habit_logs || {};
      const isInitialized = serverLogs._initialized || localStorage.getItem("gl_habits_initialized") === "true";

      setLogs(serverLogs);
      if (localLogs) {
        try {
          const parsedLocal = JSON.parse(localLogs);
          setLogs(prev => ({ ...parsedLocal, ...serverLogs }));
        } catch {}
      }

      if (habitsData && habitsData.length > 0) {
        const mapped = habitsData.map((h) => ({
          id: h.id,
          name: h.name,
          color: h.color,
          emoji: h.emoji || '⭐',
          target: h.target || '',
        }));
        setHabits(mapped);
        localStorage.setItem("gl_habits2", JSON.stringify(mapped));
        localStorage.setItem("gl_habits_initialized", "true");
      } else {
        if (isInitialized) {
          setHabits([]);
          localStorage.setItem("gl_habits2", JSON.stringify([]));
          localStorage.setItem("gl_habits_initialized", "true");
        } else {
          setHabits(DEFAULT_HABITS);
          localStorage.setItem("gl_habits2", JSON.stringify(DEFAULT_HABITS));
          localStorage.setItem("gl_habits_initialized", "true");

          store.apiPost('/api/habits/sync', { habits: DEFAULT_HABITS })
            .catch(err => console.warn('Failed to sync initial habits:', err.message));

          const newLogs = { ...serverLogs, _initialized: true };
          setLogs(newLogs);
          localStorage.setItem("gl_logs2", JSON.stringify(newLogs));
          store.apiPost('/api/settings', { habitLogs: newLogs })
            .catch(err => console.warn('Failed to save settings initialization:', err.message));
        }
      }
    });
  }, []);

  // Sync logs back to DB settings
  const saveLogsToDb = async (newLogs) => {
    try {
      localStorage.setItem("gl_logs2", JSON.stringify(newLogs));
      await store.apiPost('/api/settings', { habitLogs: newLogs });
    } catch (err) {
      console.warn('Failed to save habit logs to DB settings:', err.message);
    }
  };

  const toggleLog = (key, habitId) => {
    if (key !== getTodayKey()) return;
    const updatedLogs = { ...logs, [key]: { ...(logs[key] || {}), [habitId]: !(logs[key]?.[habitId]) } };
    setLogs(updatedLogs);
    saveLogsToDb(updatedLogs);
  };

  const addHabit = async (h) => {
    const updated = [...habits, h];
    setHabits(updated);
    try {
      localStorage.setItem("gl_habits2", JSON.stringify(updated));
      await store.apiPost('/api/habits', h);
    } catch (err) {
      console.warn('Failed to save habit to DB:', err.message);
    }
  };

  const deleteHabit = async (id) => {
    const updated = habits.filter(h => h.id !== id);
    setHabits(updated);
    try {
      localStorage.setItem("gl_habits2", JSON.stringify(updated));
      await store.apiDelete(`/api/habits/${id}`);
    } catch (err) {
      console.warn('Failed to delete habit from DB:', err.message);
    }
  };

  const handleReset = async () => {
    const clearedLogs = { _initialized: true };
    setLogs(clearedLogs);
    setHabits([]);
    try {
      localStorage.setItem("gl_logs2", JSON.stringify(clearedLogs));
      localStorage.setItem("gl_habits2", JSON.stringify([]));
      localStorage.setItem("gl_habits_initialized", "true");
      await store.apiPost('/api/settings', { habitLogs: clearedLogs });
      await store.apiPost('/api/habits/sync', { habits: [] });
    } catch (err) {
      console.warn('Failed to reset habits/logs in DB:', err.message);
    }
  };

  const handleLoadTemplates = async () => {
    setHabits(DEFAULT_HABITS);
    try {
      localStorage.setItem("gl_habits2", JSON.stringify(DEFAULT_HABITS));
      localStorage.setItem("gl_habits_initialized", "true");
      await store.apiPost('/api/habits/sync', { habits: DEFAULT_HABITS });
    } catch (err) {
      console.warn('Failed to load default templates in DB:', err.message);
    }
  };

  const handleMarkAllToday = async () => {
    const k = getTodayKey();
    const currentTodayLog = logs[k] || {};
    const updatedTodayLog = {};
    habits.forEach(h => {
      updatedTodayLog[h.id] = true;
    });
    const updatedLogs = { ...logs, [k]: { ...currentTodayLog, ...updatedTodayLog } };
    setLogs(updatedLogs);
    saveLogsToDb(updatedLogs);
  };

  const [sendingHabitReminder, setSendingHabitReminder] = useState(false);
  const [habitToast, setHabitToast] = useState(null);

  const handleSendHabitReminder = async () => {
    setSendingHabitReminder(true);
    try {
      const k = getTodayKey();
      const todayLog = logs[k] || {};
      const habitsStatus = habits.map(h => ({
        name: h.name,
        emoji: h.emoji || '⭐',
        done: !!todayLog[h.id]
      }));
      const completedCount = habitsStatus.filter(h => h.done).length;

      const res = await store.apiPost('/api/email/send-habit-reminder', {
        recipientEmail: 'sugan.nerd@gmail.com',
        habits: habitsStatus,
        completedCount,
        totalCount: habits.length
      });

      if (res.success) {
        setHabitToast('Daily habit reminder email sent to sugan.nerd@gmail.com!');
        setTimeout(() => setHabitToast(null), 4000);
      }
    } catch (err) {
      console.error('Failed to send habit reminder email:', err);
      setHabitToast('Failed to send habit reminder.');
      setTimeout(() => setHabitToast(null), 4000);
    } finally {
      setSendingHabitReminder(false);
    }
  };

  const navItems = [
    { id: "all", label: "All", icon: Zap },
    { id: "week", label: "Week Overview", icon: Calendar },
    { id: "month", label: "Full Month", icon: CalendarDays },
    { id: "performance", label: "Performance", icon: BarChart3 },
  ];

  const show = (id) => activeSection === "all" || activeSection === id;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", background: T.bg, color: T.tx }}>
      <TopBar
        title="Habit Tracker 2.0"
        subtitle={`${habits.length} active habits · Track. Measure. Improve.`}
        actions={
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-0.5">
            <button 
              onClick={handleSendHabitReminder} 
              disabled={sendingHabitReminder}
              className="btn-secondary text-[11px] sm:text-xs px-2.5 sm:px-3 py-1.5 flex items-center gap-1.5 whitespace-nowrap cursor-pointer" 
              style={{ background: 'rgba(79,195,247,0.15)', color: T.cy, border: `1px solid ${T.cy}40` }}
              title="Send daily habit fill reminder to sugan.nerd@gmail.com"
            >
              <Zap size={13} className={sendingHabitReminder ? 'animate-spin' : ''} />
              <span>{sendingHabitReminder ? 'Sending...' : 'Email Reminder'}</span>
            </button>
            <button onClick={handleMarkAllToday} className="btn-primary text-[11px] sm:text-xs px-2.5 sm:px-3 py-1.5 whitespace-nowrap cursor-pointer" style={{ background: T.gn, color: T.bg }}>
              ✓ Mark All Today
            </button>
            <button onClick={handleLoadTemplates} className="btn-secondary text-[11px] sm:text-xs px-2.5 sm:px-3 py-1.5 whitespace-nowrap cursor-pointer" style={{ background: T.cy, color: T.bg }}>
              ★ Load Templates
            </button>
            <button onClick={handleReset} className="btn-secondary text-[11px] sm:text-xs px-2.5 sm:px-3 py-1.5 whitespace-nowrap cursor-pointer">Reset</button>
          </div>
        }
      />

      {habitToast && (
        <div className="px-4 sm:px-8 pt-3">
          <div className="px-4 py-2.5 rounded-xl text-xs flex items-center gap-2 font-medium bg-[#4FC3F7]/15 border border-[#4FC3F7]/30 text-[#4FC3F7]">
            <Zap size={14} />
            <span>{habitToast}</span>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">
        {/* Sub Navigation */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#27272B] pb-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 max-w-full">
            {navItems.map(n => {
              const Icon = n.icon;
              return (
                <button key={n.id} onClick={() => setActiveSection(n.id)} style={{
                  padding: "6px 12px", borderRadius: 8, fontSize: 11, fontWeight: 600, border: "none", cursor: "pointer",
                  background: activeSection === n.id ? `${T.cy}20` : "transparent",
                  color: activeSection === n.id ? T.cy : T.su,
                  transition: "all .15s",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  whiteSpace: "nowrap",
                  flexShrink: 0
                }}>
                  <Icon size={12} />
                  <span>{n.label}</span>
                </button>
              );
            })}
          </div>
          
          <div className="text-[11px] text-[#64748b]">
            {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Left column on desktop / top on mobile */}
          <div className="lg:col-span-4 xl:col-span-3 space-y-4">
            <CountdownWidget />
            {/* Quick today log */}
            <Card accent={T.cy}>
              <div style={{ fontSize: 11, fontWeight: 700, color: T.su, marginBottom: 10, letterSpacing: "0.05em" }}>TODAY'S LOG</div>
              {habits.length === 0 ? (
                <p className="text-xs text-[#64748b] py-2">No habits configured yet.</p>
              ) : (
                habits.map(h => {
                  const done = !!(logs[getTodayKey()] || {})[h.id];
                  return (
                    <button key={h.id} onClick={() => toggleLog(getTodayKey(), h.id)} style={{
                      width: "100%", display: "flex", alignItems: "center", gap: 8, padding: "7px 9px", borderRadius: 8, border: "none", cursor: "pointer", marginBottom: 4,
                      background: done ? `${h.color}15` : "transparent",
                      transition: "background .15s",
                      textAlign: "left"
                    }}>
                      <CheckCell done={done} color={h.color} isToday />
                      <span style={{ fontSize: 11, color: done ? h.color : T.su, fontWeight: done ? 600 : 400 }}>{h.name}</span>
                    </button>
                  );
                })
              )}
            </Card>
          </div>

          {/* Main content column */}
          <div className="lg:col-span-8 xl:col-span-9 space-y-5 sm:space-y-6">
            <StatCards logs={logs} habits={habits} />
            {show("week") && <WeekOverview habits={habits} logs={logs} toggleLog={toggleLog} anchor={anchor} setAnchor={setAnchor} />}
            {show("week") && <HabitList habits={habits} onAdd={addHabit} onDelete={deleteHabit} />}
            {show("month") && <FullMonthOverview habits={habits} logs={logs} toggleLog={toggleLog} />}
            {show("performance") && <MonthlyPerformance logs={logs} habits={habits} />}
          </div>
        </div>
      </div>
    </div>
  );
}
