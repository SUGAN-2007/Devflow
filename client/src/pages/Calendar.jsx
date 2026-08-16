import { useState, useEffect, useRef } from 'react';
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Mic, 
  Pause, 
  Sparkles, 
  Plus, 
  Trash2, 
  Clock, 
  CheckSquare, 
  X, 
  AlertCircle, 
  RefreshCw 
} from 'lucide-react';
import TopBar from '../components/TopBar';
import { store } from '../store';

const priorityConfig = {
  high: { color: 'var(--color-accent-pink)', bg: 'color-mix(in srgb, var(--color-accent-pink) 10%, transparent)' },
  medium: { color: 'var(--color-accent-orange)', bg: 'color-mix(in srgb, var(--color-accent-orange) 10%, transparent)' },
  low: { color: 'var(--color-accent-green)', bg: 'color-mix(in srgb, var(--color-accent-green) 10%, transparent)' },
};

const WEEK_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June', 
  'July', 'August', 'September', 'October', 'November', 'December'
];

const EVENT_COLORS = [
  { name: 'Blue', value: '#5E6AD2' },
  { name: 'Cyan', value: '#4FC3F7' },
  { name: 'Green', value: '#A5D6A7' },
  { name: 'Orange', value: '#FFAB40' },
  { name: 'Pink', value: '#EF9A9A' },
  { name: 'Purple', value: '#CE93D8' },
];

export default function Calendar() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [events, setEvents] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  
  // AI Architect states
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [isListeningPrompt, setIsListeningPrompt] = useState(false);
  const recognitionRef = useRef(null);

  // Manual Add Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedDateStr, setSelectedDateStr] = useState('');
  const [newEvent, setNewEvent] = useState({
    title: '',
    description: '',
    start_time: '',
    end_time: '',
  });
  const [startTimeAmPm, setStartTimeAmPm] = useState('AM');
  const [endTimeAmPm, setEndTimeAmPm] = useState('PM');
  const [editingEvent, setEditingEvent] = useState(null);
  const [selectedColor, setSelectedColor] = useState('#4FC3F7');
  const [modalMode, setModalMode] = useState('add'); // 'list', 'add', 'edit'

  const startEditing = (event, e) => {
    if (e) e.stopPropagation();
    setEditingEvent(event);
    
    let st = event.start_time || '';
    let stAmPm = 'AM';
    if (/\bpm\b/i.test(st)) {
      stAmPm = 'PM';
    }
    st = st.replace(/\b(am|pm)\b/i, '').trim();

    let et = event.end_time || '';
    let etAmPm = 'PM';
    if (/\bam\b/i.test(et)) {
      etAmPm = 'AM';
    }
    et = et.replace(/\b(am|pm)\b/i, '').trim();

    const matchColor = event.description?.match(/\[color:([^\]]+)\]/);
    const eventColor = matchColor ? matchColor[1] : '#4FC3F7';
    let cleanDesc = event.description || '';
    if (matchColor) {
      cleanDesc = cleanDesc.replace(/\[color:([^\]]+)\]/, '').trim();
    }

    setNewEvent({
      title: event.title,
      description: cleanDesc,
      start_time: st,
      end_time: et,
    });
    setStartTimeAmPm(stAmPm);
    setEndTimeAmPm(etAmPm);
    setSelectedColor(eventColor);
    setSelectedDateStr(event.event_date);
    setModalMode('edit');
    setShowAddModal(true);
  };

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const fetchCalendarData = async () => {
    setLoading(true);
    try {
      const fetchedEvents = await store.apiGet('http://localhost:5000/api/calendar', () => []);
      const fetchedTasks = await store.apiGet('http://localhost:5000/api/tasks', () => []);
      setEvents(fetchedEvents);
      setTasks(fetchedTasks);
    } catch (err) {
      console.error('Failed to fetch calendar/task data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCalendarData();
  }, []);

  const handleVoiceType = (setValue, setListening, isListeningState) => {
    if (isListeningState) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setListening(false);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Speech recognition is not supported in this browser. Try Chrome or Edge.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setListening(true);
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };
    recognition.onerror = (e) => {
      console.error(e);
      setListening(false);
      recognitionRef.current = null;
    };
    recognition.onresult = (event) => {
      let newText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          newText += event.results[i][0].transcript + ' ';
        }
      }
      if (newText) {
        setValue(prev => prev ? `${prev} ${newText.trim()}` : newText.trim());
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const handleAiGenerate = async () => {
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    const localDate = new Date();
    const yyyy = localDate.getFullYear();
    const mm = String(localDate.getMonth() + 1).padStart(2, '0');
    const dd = String(localDate.getDate()).padStart(2, '0');
    const todayStr = `${yyyy}-${mm}-${dd}`;
    try {
      const res = await store.apiPost('http://localhost:5000/api/ai/generate-events', {
        prompt: aiPrompt,
        currentDate: todayStr
      });

      // Insert parsed events
      if (res.events && res.events.length > 0) {
        for (const ev of res.events) {
          await store.apiPost('http://localhost:5000/api/calendar', ev);
        }
      }

      // Insert parsed tasks
      if (res.tasks && res.tasks.length > 0) {
        for (const t of res.tasks) {
          await store.apiPost('http://localhost:5000/api/tasks', t);
        }
      }

      setAiPrompt('');
      fetchCalendarData();
    } catch (err) {
      console.error('Failed to generate events via AI:', err);
      alert('AI scheduler failed. Verify your OpenRouter config.');
    } finally {
      setAiLoading(false);
    }
  };

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const handleAddEventSubmit = async (e) => {
    e.preventDefault();
    if (!newEvent.title.trim()) return;

    let finalStart = newEvent.start_time.trim();
    if (finalStart) {
      if (!/\b(am|pm)\b/i.test(finalStart)) {
        finalStart = `${finalStart} ${startTimeAmPm}`;
      }
    }

    let finalEnd = newEvent.end_time.trim();
    if (finalEnd) {
      if (!/\b(am|pm)\b/i.test(finalEnd)) {
        finalEnd = `${finalEnd} ${endTimeAmPm}`;
      }
    }

    let finalDesc = newEvent.description.trim();
    if (selectedColor) {
      finalDesc = `${finalDesc}\n[color:${selectedColor}]`.trim();
    }

    try {
      if (editingEvent) {
        await store.apiPut(`http://localhost:5000/api/calendar/${editingEvent.id}`, {
          ...newEvent,
          description: finalDesc,
          start_time: finalStart,
          end_time: finalEnd,
          event_date: selectedDateStr,
        });
      } else {
        await store.apiPost('http://localhost:5000/api/calendar', {
          ...newEvent,
          description: finalDesc,
          start_time: finalStart,
          end_time: finalEnd,
          event_date: selectedDateStr,
        });
      }
      setNewEvent({ title: '', description: '', start_time: '', end_time: '' });
      setSelectedColor('#4FC3F7');
      setEditingEvent(null);
      setShowAddModal(false);
      fetchCalendarData();
    } catch (err) {
      console.error('Failed to save event:', err);
    }
  };

  const handleDeleteEvent = async (id, e) => {
    e.stopPropagation();
    try {
      await store.apiDelete(`http://localhost:5000/api/calendar/${id}`);
      fetchCalendarData();
    } catch (err) {
      console.error('Failed to delete event:', err);
    }
  };

  // Calendar logic helpers
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayIndex = new Date(year, month, 1).getDay();
  const prevDaysInMonth = new Date(year, month, 0).getDate();

  const calendarGrid = [];

  // Previous month padding days
  for (let i = firstDayIndex - 1; i >= 0; i--) {
    const d = prevDaysInMonth - i;
    const dateObj = new Date(month === 0 ? year - 1 : year, month === 0 ? 11 : month - 1, d);
    calendarGrid.push({
      date: dateObj,
      isPadding: true,
      dayNum: d,
    });
  }

  // Active month days
  for (let d = 1; d <= daysInMonth; d++) {
    const dateObj = new Date(year, month, d);
    calendarGrid.push({
      date: dateObj,
      isPadding: false,
      dayNum: d,
    });
  }

  // Next month padding days to complete grid (multiples of 7)
  const remaining = 42 - calendarGrid.length;
  for (let d = 1; d <= remaining; d++) {
    const dateObj = new Date(month === 11 ? year + 1 : year, month === 11 ? 0 : month + 1, d);
    calendarGrid.push({
      date: dateObj,
      isPadding: true,
      dayNum: d,
    });
  }

  const getDayDetails = (date) => {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const dayEvents = events.filter(e => e.event_date === dateStr);
    const dayTasks = tasks.filter(t => t.due_date === dateStr);
    return { dayEvents, dayTasks, dateStr };
  };

  const isToday = (date) => {
    const today = new Date();
    return date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear();
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-[#000000]">
      <TopBar 
        title="Calendar & Planner" 
        subtitle="Manage daily logs, scheduled events, and custom roadmap tasks."
        actions={
          <button 
            className="btn-primary flex items-center gap-2"
            onClick={() => {
              setSelectedDateStr(new Date().toISOString().split('T')[0]);
              setEditingEvent(null);
              setSelectedColor('#4FC3F7');
              setNewEvent({ title: '', description: '', start_time: '', end_time: '' });
              setModalMode('add');
              setShowAddModal(true);
            }}
          >
            <Plus size={14} /> New Event
          </button>
        }
      />

      {/* AI Scheduler Architect Banner */}
      <div className="px-8 pt-4">
        <div className="card relative overflow-hidden p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
          style={{ boxShadow: '0 0 0 1px #27272B', background: 'rgba(22, 22, 25, 0.4)' }}>
          <div className="absolute top-0 left-0 right-0 h-px"
            style={{ background: 'linear-gradient(90deg, transparent, var(--color-accent-purple), transparent)' }} />
          <div className="flex items-start gap-3 flex-1">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: 'color-mix(in srgb, var(--color-accent-purple) 12%, transparent)', color: 'var(--color-accent-purple)' }}>
              <Sparkles size={16} />
            </div>
            <div>
              <h4 className="text-xs font-semibold text-white">AI Calendar Scheduler</h4>
              <p className="text-[11px] text-[#64748b] mt-0.5 max-w-xl">
                Type or speak to schedule events and tasks (e.g., "Schedule marketing review next Tuesday at 2 PM and add a high priority task prepare slide deck").
              </p>
            </div>
          </div>
          <div className="flex gap-2 items-center w-full md:w-auto">
            <div className="relative w-full md:w-80 flex items-center">
              <input 
                className="input text-xs py-2 w-full pr-8" 
                placeholder={isListeningPrompt ? "Listening... Speak now!" : "Ask AI to schedule events or tasks..."} 
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                disabled={aiLoading}
                onKeyDown={(e) => { if (e.key === 'Enter') handleAiGenerate(); }}
                style={isListeningPrompt ? { borderColor: 'var(--color-accent-pink)', boxShadow: '0 0 8px rgba(239,154,154,0.3)' } : {}}
              />
              <button
                type="button"
                onClick={() => handleVoiceType(setAiPrompt, setIsListeningPrompt, isListeningPrompt)}
                className="absolute right-2.5 text-[#64748b] hover:text-[var(--color-accent-purple)] transition-colors"
                style={{ color: isListeningPrompt ? 'var(--color-accent-pink)' : undefined }}
                title={isListeningPrompt ? "Pause / Stop" : "Voice Typing"}
              >
                {isListeningPrompt ? <Pause size={13} className="animate-pulse" /> : <Mic size={13} />}
              </button>
            </div>
            <button 
              onClick={handleAiGenerate}
              disabled={aiLoading || !aiPrompt.trim()}
              className="btn-primary py-2 px-4 text-xs flex items-center gap-2 flex-shrink-0"
              style={{ background: 'color-mix(in srgb, var(--color-accent-purple) 15%, transparent)', color: 'var(--color-accent-purple)', border: '1px solid color-mix(in srgb, var(--color-accent-purple) 25%, transparent)' }}
            >
              {aiLoading ? <RefreshCw size={13} className="animate-spin" /> : <Sparkles size={13} />}
              <span>Schedule</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Calendar Section */}
      <div className="flex-1 p-8 overflow-hidden flex flex-col min-h-0">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-white">{MONTHS[month]} {year}</h2>
            <div className="flex items-center gap-1 ml-2">
              <button onClick={handlePrevMonth} className="btn-secondary p-1 h-7 w-7 flex items-center justify-center rounded-lg border border-white/[0.05] bg-white/[0.02] hover:bg-white/[0.06] text-[#cbd5e1] cursor-pointer"><ChevronLeft size={14} /></button>
              <button onClick={handleNextMonth} className="btn-secondary p-1 h-7 w-7 flex items-center justify-center rounded-lg border border-white/[0.05] bg-white/[0.02] hover:bg-white/[0.06] text-[#cbd5e1] cursor-pointer"><ChevronRight size={14} /></button>
            </div>
          </div>
          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#64748b]">
              <RefreshCw size={12} className="animate-spin" />
              <span>Syncing calendar...</span>
            </div>
          )}
        </div>

        {/* Days of Week Header + Calendar Grid wrapped with a border gradient */}
        <div className="flex-1 flex flex-col min-h-0 p-[1px] rounded-xl" style={{ background: 'linear-gradient(135deg, var(--color-accent-cyan), rgba(39, 39, 43, 0.4), var(--color-accent-purple))' }}>
          <div className="flex-1 flex flex-col min-h-0 relative rounded-[11px] overflow-hidden bg-[#000000]">
            <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, background: 'linear-gradient(90deg, transparent, var(--color-accent-cyan), transparent)', zIndex: 10 }} />

            {/* Days of Week Header */}
            <div className="grid grid-cols-7 gap-px bg-[#27272B] overflow-hidden border-b border-[#27272B]">
              {WEEK_DAYS.map(d => (
                <div key={d} className="bg-[#000000] py-2.5 text-center text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
                  {d}
                </div>
              ))}
            </div>

            {/* Calendar Grid cells */}
            <div className="grid grid-cols-7 gap-px bg-[#27272B] flex-1 min-h-0 overflow-hidden">
              {calendarGrid.map((cell, idx) => {
                const { dayEvents, dayTasks, dateStr } = getDayDetails(cell.date);
                const isTodayCell = isToday(cell.date);

                return (
                  <div 
                    key={idx}
                    onClick={() => {
                      setSelectedDateStr(dateStr);
                      setEditingEvent(null);
                      setSelectedColor('#4FC3F7');
                      setNewEvent({ title: '', description: '', start_time: '', end_time: '' });
                      
                      const { dayEvents, dayTasks } = getDayDetails(cell.date);
                      if (dayEvents.length > 0 || dayTasks.length > 0) {
                        setModalMode('list');
                      } else {
                        setModalMode('add');
                      }
                      setShowAddModal(true);
                    }}
                    className={`${isTodayCell ? '' : 'bg-[#000000]'} p-2 flex flex-col gap-1 overflow-y-auto hover:bg-[#09090b] transition-all cursor-pointer group relative`}
                    style={{
                      minHeight: 0,
                      opacity: cell.isPadding ? 0.35 : 1,
                      background: isTodayCell ? 'radial-gradient(circle at 0% 0%, color-mix(in srgb, var(--color-accent-pink) 15%, transparent) 0%, #000000 80%)' : undefined,
                    }}
                  >
                    {isTodayCell && (
                      <>
                        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, background: 'linear-gradient(90deg, transparent, var(--color-accent-pink), transparent)', zIndex: 6 }} />
                      </>
                    )}
                  {/* Date number */}
                  <div className="flex justify-between items-center mb-1">
                    <span 
                      className={`text-[10px] font-bold w-5 h-5 flex items-center justify-center rounded-full`}
                      style={{
                        background: isTodayCell ? 'linear-gradient(135deg, var(--color-accent-pink), var(--color-accent-cyan))' : 'transparent',
                        color: isTodayCell ? '#0D0D0F' : '#888892',
                      }}
                    >
                      {cell.dayNum}
                    </span>
                  </div>

                  {/* Day events rendering */}
                  <div className="space-y-1 flex-1 overflow-y-auto">
                    {dayEvents.map(e => {
                      const matchColor = e.description?.match(/\[color:([^\]]+)\]/);
                      const eventColor = matchColor ? matchColor[1] : '#4FC3F7';
                      return (
                        <div 
                          key={e.id}
                          onClick={(ev) => startEditing(e, ev)}
                          className="text-[9px] px-1.5 py-0.5 rounded border flex items-center justify-between group/item"
                          style={{ 
                            background: `color-mix(in srgb, ${eventColor} 8%, transparent)`, 
                            color: eventColor, 
                            borderColor: `color-mix(in srgb, ${eventColor} 18%, transparent)` 
                          }}
                        >
                          <span className="truncate font-medium flex-1">{e.title}</span>
                          {(e.start_time || e.end_time) && (
                            <span className="text-[7.5px] opacity-75 shrink-0 px-1 py-0.2 bg-white/5 rounded border border-white/5">
                              {e.start_time && e.end_time ? `${e.start_time} - ${e.end_time}` : (e.start_time || e.end_time)}
                            </span>
                          )}
                          <button 
                            onClick={(ev) => handleDeleteEvent(e.id, ev)}
                            className="opacity-0 group-hover/item:opacity-100 transition-opacity ml-1 text-red-400 hover:text-red-500"
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}

                    {/* Day tasks rendering */}
                    {dayTasks.map(t => {
                      const pc = priorityConfig[t.priority] || priorityConfig.medium;
                      return (
                        <div 
                          key={t.id}
                          className="text-[9px] px-1.5 py-0.5 rounded border flex items-center gap-1"
                          style={{ 
                            background: pc.bg, 
                            color: pc.color, 
                            borderColor: 'color-mix(in srgb, ' + pc.color + ' 18%, transparent)' 
                          }}
                        >
                          <CheckSquare size={7} className="flex-shrink-0" />
                          <span className="truncate flex-1 font-medium">{t.title}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>

      {/* Manual Add Event / Day Detail Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.6)' }}
          onClick={(e) => { if (e.target === e.currentTarget) { setShowAddModal(false); setEditingEvent(null); } }}>
          <div className="rounded-2xl p-6 w-full max-w-md" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  {modalMode === 'list' && 'Daily Schedule'}
                  {modalMode === 'add' && 'Schedule on Day'}
                  {modalMode === 'edit' && 'Edit Event'}
                </h3>
                <p className="text-[10px] text-[#64748b] mt-0.5">{selectedDateStr}</p>
              </div>
              <button onClick={() => { setShowAddModal(false); setEditingEvent(null); }} style={{ color: '#64748b' }} className="hover:text-white cursor-pointer"><X size={15} /></button>
            </div>

            {/* List View */}
            {modalMode === 'list' && (
              <div className="space-y-4">
                {(() => {
                  const { dayEvents, dayTasks } = getDayDetails(new Date(selectedDateStr + 'T00:00:00'));
                  return (
                    <div className="bg-white/[0.02] border border-white/[0.04] rounded-xl p-4 space-y-3 max-h-60 overflow-y-auto">
                      <span className="text-[9px] uppercase font-bold tracking-wider text-[#475569] block">Scheduled Items</span>
                      
                      {dayEvents.map(e => {
                        const matchColor = e.description?.match(/\[color:([^\]]+)\]/);
                        const eventColor = matchColor ? matchColor[1] : '#4FC3F7';
                        return (
                          <div key={e.id} className="flex items-center justify-between text-xs text-white py-1.5 border-b border-white/[0.02] last:border-0">
                            <div 
                              onClick={(ev) => startEditing(e, ev)}
                              className="flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity"
                            >
                              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: eventColor }} />
                              <span className="hover:underline">{e.title}</span>
                              {(e.start_time || e.end_time) && (
                                <span className="text-[10px] font-medium" style={{ color: eventColor }}>
                                  ({e.start_time && e.end_time ? `${e.start_time} - ${e.end_time}` : (e.start_time || e.end_time)})
                                </span>
                              )}
                            </div>
                            <div className="flex gap-2">
                              <button 
                                onClick={(ev) => startEditing(e, ev)}
                                className="text-white/60 hover:text-white hover:underline text-[10px] font-semibold"
                              >
                                Edit
                              </button>
                              <button 
                                onClick={(ev) => handleDeleteEvent(e.id, ev)}
                                className="text-[#EF9A9A] hover:text-[#ff8a8a] text-[10px] font-semibold"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {dayTasks.map(t => (
                        <div key={t.id} className="flex items-center gap-2 text-xs text-white py-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-accent-pink)]" />
                          <span>[Task] {t.title}</span>
                        </div>
                      ))}
                    </div>
                  );
                })()}

                <div className="flex justify-end gap-2 pt-2">
                  <button 
                    onClick={() => { setShowAddModal(false); }} 
                    className="btn-secondary text-xs px-4 py-2"
                  >
                    Close
                  </button>
                  <button 
                    onClick={() => setModalMode('add')} 
                    className="btn-primary text-xs px-4 py-2"
                  >
                    + Add New Event
                  </button>
                </div>
              </div>
            )}

            {/* Form View (Add / Edit) */}
            {(modalMode === 'add' || modalMode === 'edit') && (
              <form onSubmit={handleAddEventSubmit} className="space-y-4">
                <div>
                  <label className="text-[10px] uppercase font-bold tracking-wider text-[#475569] block mb-1">Event Title</label>
                  <input 
                    type="text" 
                    className="input text-xs w-full" 
                    placeholder="Review roadmap..." 
                    value={newEvent.title}
                    onChange={e => setNewEvent({...newEvent, title: e.target.value})}
                    required
                  />
                </div>

                <div>
                  <label className="text-[10px] uppercase font-bold tracking-wider text-[#475569] block mb-1">Description</label>
                  <textarea 
                    className="input text-xs w-full py-2 h-16" 
                    placeholder="Discuss marketing design updates..." 
                    value={newEvent.description}
                    onChange={e => setNewEvent({...newEvent, description: e.target.value})}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] uppercase font-bold tracking-wider text-[#475569] block mb-1">Start Time</label>
                    <div className="flex gap-2">
                      <input 
                        type="text" 
                        className="input text-xs w-full" 
                        placeholder="e.g. 10:00" 
                        value={newEvent.start_time}
                        onChange={e => setNewEvent({...newEvent, start_time: e.target.value})}
                      />
                      <div className="flex flex-col gap-0.5 justify-center">
                        <button
                          type="button"
                          onClick={() => setStartTimeAmPm('AM')}
                          className={`px-1.5 py-0.5 text-[8px] rounded font-bold transition-all ${startTimeAmPm === 'AM' ? 'bg-[var(--color-accent-cyan)] text-[#0D0D0F]' : 'bg-white/5 text-[#888892]'}`}
                        >
                          AM
                        </button>
                        <button
                          type="button"
                          onClick={() => setStartTimeAmPm('PM')}
                          className={`px-1.5 py-0.5 text-[8px] rounded font-bold transition-all ${startTimeAmPm === 'PM' ? 'bg-[var(--color-accent-cyan)] text-[#0D0D0F]' : 'bg-white/5 text-[#888892]'}`}
                        >
                          PM
                        </button>
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] uppercase font-bold tracking-wider text-[#475569] block mb-1">End Time</label>
                    <div className="flex gap-2">
                      <input 
                        type="text" 
                        className="input text-xs w-full" 
                        placeholder="e.g. 11:00" 
                        value={newEvent.end_time}
                        onChange={e => setNewEvent({...newEvent, end_time: e.target.value})}
                      />
                      <div className="flex flex-col gap-0.5 justify-center">
                        <button
                          type="button"
                          onClick={() => setEndTimeAmPm('AM')}
                          className={`px-1.5 py-0.5 text-[8px] rounded font-bold transition-all ${endTimeAmPm === 'AM' ? 'bg-[var(--color-accent-cyan)] text-[#0D0D0F]' : 'bg-white/5 text-[#888892]'}`}
                        >
                          AM
                        </button>
                        <button
                          type="button"
                          onClick={() => setEndTimeAmPm('PM')}
                          className={`px-1.5 py-0.5 text-[8px] rounded font-bold transition-all ${endTimeAmPm === 'PM' ? 'bg-[var(--color-accent-cyan)] text-[#0D0D0F]' : 'bg-white/5 text-[#888892]'}`}
                        >
                          PM
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] uppercase font-bold tracking-wider text-[#475569] block mb-1.5">Event Color</label>
                  <div className="flex gap-2 mb-2">
                    {EVENT_COLORS.map(c => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => setSelectedColor(c.value)}
                        className={`w-6 h-6 rounded-full border-2 transition-all relative ${selectedColor === c.value ? 'border-white scale-110' : 'border-transparent opacity-60 hover:opacity-100'}`}
                        style={{ backgroundColor: c.value }}
                        title={c.name}
                      >
                        {selectedColor === c.value && (
                          <span className="absolute inset-0 flex items-center justify-center text-[10px] text-white font-bold">✓</span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  {(() => {
                    const { dayEvents, dayTasks } = getDayDetails(new Date(selectedDateStr + 'T00:00:00'));
                    if (dayEvents.length > 0 || dayTasks.length > 0) {
                      return (
                        <button 
                          type="button" 
                          onClick={() => {
                            setEditingEvent(null);
                            setModalMode('list');
                          }} 
                          className="btn-secondary text-xs px-4 py-2 mr-auto"
                        >
                          Back to List
                        </button>
                      );
                    }
                    return null;
                  })()}
                  <button type="button" onClick={() => { setShowAddModal(false); setEditingEvent(null); }} className="btn-secondary text-xs px-4 py-2">
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary text-xs px-4 py-2">
                    {editingEvent ? 'Update Event' : 'Add Event'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
