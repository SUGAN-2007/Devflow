import { useState, useRef } from 'react';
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
  RefreshCw,
  Edit3,
  Sun,
  FileText
} from 'lucide-react';
import TopBar from '../components/TopBar';
import { store } from '../store';
import { useSWR, useUserId, getCacheKey, invalidateCache } from '../hooks/useSWR';
import SyncIndicator from '../components/SyncIndicator';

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
  const userId = useUserId();
  const [currentDate, setCurrentDate] = useState(new Date());

  const fetchCalendarData = async () => {
    const [fetchedEvents, fetchedTasks] = await Promise.all([
      store.apiGet('/api/calendar', () => []),
      store.apiGet('/api/tasks', () => [])
    ]);
    return {
      events: fetchedEvents || [],
      tasks: fetchedTasks || []
    };
  };

  const {
    data: calendarData,
    loading,
    updating,
    error: syncError,
    mutate,
    refresh
  } = useSWR(
    getCacheKey(userId, 'calendar'),
    fetchCalendarData,
    { ttl: 5 * 60 * 1000 }
  );

  const events = calendarData?.events || [];
  const tasks = calendarData?.tasks || [];

  
  // AI Architect states
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [isListeningPrompt, setIsListeningPrompt] = useState(false);
  const recognitionRef = useRef(null);

  // Manual Add Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedDateStr, setSelectedDateStr] = useState('');
  const [isAllDay, setIsAllDay] = useState(false);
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

  // AI Review & Confirmation Modal states
  const [showAiReviewModal, setShowAiReviewModal] = useState(false);
  const [aiReviewEvents, setAiReviewEvents] = useState([]);
  const [aiReviewTasks, setAiReviewTasks] = useState([]);

  const startEditing = (event, e) => {
    if (e) e.stopPropagation();
    setEditingEvent(event);
    
    let st = event.start_time || '';
    let isAllDayEv = false;
    if (st.toLowerCase() === 'all day' || (!st && !event.end_time)) {
      isAllDayEv = true;
      st = '';
    }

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
    setIsAllDay(isAllDayEv);
    setStartTimeAmPm(stAmPm);
    setEndTimeAmPm(etAmPm);
    setSelectedColor(eventColor);
    setSelectedDateStr(event.event_date);
    setModalMode('edit');
    setShowAddModal(true);
  };

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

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

  // Toast state
  const [toastMsg, setToastMsg] = useState(null);

  const showToast = (text, type = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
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
      const res = await store.apiPost('/api/ai/generate-events', {
        prompt: aiPrompt,
        currentDate: todayStr
      });

      const parsedEvents = (res.events || []).map((ev, idx) => {
        const isAllDayEv = !ev.start_time || ev.start_time.toLowerCase() === 'all day';
        let st = ev.start_time && ev.start_time.toLowerCase() !== 'all day' ? ev.start_time : '';
        let stAmPm = 'AM';
        if (/\bpm\b/i.test(st)) stAmPm = 'PM';
        st = st.replace(/\b(am|pm)\b/i, '').trim();

        let et = ev.end_time || '';
        let etAmPm = 'PM';
        if (/\bam\b/i.test(et)) etAmPm = 'AM';
        et = et.replace(/\b(am|pm)\b/i, '').trim();

        return {
          id: `ai-ev-${Date.now()}-${idx}`,
          title: ev.title || 'Event',
          description: ev.description || '',
          event_date: ev.event_date || todayStr,
          isAllDay: isAllDayEv,
          start_time: st,
          startTimeAmPm: stAmPm,
          end_time: et,
          endTimeAmPm: etAmPm,
          color: '#4FC3F7',
        };
      });

      const parsedTasks = (res.tasks || []).map((t, idx) => ({
        id: `ai-task-${Date.now()}-${idx}`,
        title: t.title || 'Task',
        due_date: t.due_date || todayStr,
        priority: t.priority || 'medium',
        tags: t.tags || ['general']
      }));

      if (parsedEvents.length > 0 || parsedTasks.length > 0) {
        setAiReviewEvents(parsedEvents);
        setAiReviewTasks(parsedTasks);
        setShowAiReviewModal(true);
      } else {
        showToast('No events or tasks parsed. Try including details like date or time.', 'error');
      }
    } catch (err) {
      console.error('Failed to generate events via AI:', err);
      showToast('AI scheduler failed. Verify server connection.', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleConfirmAiReview = async () => {
    try {
      setAiLoading(true);
      let addedEventsCount = 0;
      let addedTasksCount = 0;

      for (const ev of aiReviewEvents) {
        let finalStart = '';
        let finalEnd = '';
        if (ev.isAllDay) {
          finalStart = 'All Day';
          finalEnd = '';
        } else {
          finalStart = ev.start_time?.trim() || '';
          if (finalStart && !/\b(am|pm)\b/i.test(finalStart)) {
            finalStart = `${finalStart} ${ev.startTimeAmPm || 'AM'}`;
          }
          finalEnd = ev.end_time?.trim() || '';
          if (finalEnd && !/\b(am|pm)\b/i.test(finalEnd)) {
            finalEnd = `${finalEnd} ${ev.endTimeAmPm || 'PM'}`;
          }
        }

        let desc = ev.description || '';
        if (ev.color) {
          desc = `${desc}\n[color:${ev.color}]`.trim();
        }

        await store.apiPost('/api/calendar', {
          title: ev.title,
          description: desc,
          event_date: ev.event_date,
          start_time: finalStart,
          end_time: finalEnd,
        });
        addedEventsCount++;
      }

      for (const t of aiReviewTasks) {
        await store.apiPost('/api/tasks', t);
        addedTasksCount++;
      }

      setShowAiReviewModal(false);
      setAiPrompt('');
      setAiReviewEvents([]);
      setAiReviewTasks([]);
      invalidateCache('calendar', userId);
      invalidateCache('tasks', userId);
      invalidateCache('dashboard', userId);
      await refresh();
      showToast(`Successfully scheduled ${addedEventsCount} event(s) and ${addedTasksCount} task(s)!`, 'success');
    } catch (err) {
      console.error('Error confirming AI scheduled items:', err);
      showToast('Failed to schedule items. Please try again.', 'error');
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

    let finalStart = '';
    let finalEnd = '';

    if (isAllDay) {
      finalStart = 'All Day';
      finalEnd = '';
    } else {
      finalStart = newEvent.start_time.trim();
      if (finalStart) {
        if (!/\b(am|pm)\b/i.test(finalStart)) {
          finalStart = `${finalStart} ${startTimeAmPm}`;
        }
      }

      finalEnd = newEvent.end_time.trim();
      if (finalEnd) {
        if (!/\b(am|pm)\b/i.test(finalEnd)) {
          finalEnd = `${finalEnd} ${endTimeAmPm}`;
        }
      }
    }

    let finalDesc = newEvent.description.trim();
    if (selectedColor) {
      finalDesc = `${finalDesc}\n[color:${selectedColor}]`.trim();
    }

    try {
      if (editingEvent) {
        await store.apiPut(`/api/calendar/${editingEvent.id}`, {
          ...newEvent,
          description: finalDesc,
          start_time: finalStart,
          end_time: finalEnd,
          event_date: selectedDateStr,
        });
      } else {
        await store.apiPost('/api/calendar', {
          ...newEvent,
          description: finalDesc,
          start_time: finalStart,
          end_time: finalEnd,
          event_date: selectedDateStr,
        });
      }
      setNewEvent({ title: '', description: '', start_time: '', end_time: '' });
      setIsAllDay(false);
      setSelectedColor('#4FC3F7');
      setEditingEvent(null);
      setShowAddModal(false);
      invalidateCache('calendar', userId);
      refresh();
    } catch (err) {
      console.error('Failed to save event:', err);
    }
  };

  const handleDeleteEvent = async (id, e) => {
    e.stopPropagation();
    try {
      await store.apiDelete(`/api/calendar/${id}`);
      invalidateCache('calendar', userId);
      refresh();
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

  // Current month days
  for (let d = 1; d <= daysInMonth; d++) {
    const dateObj = new Date(year, month, d);
    calendarGrid.push({
      date: dateObj,
      isPadding: false,
      dayNum: d,
    });
  }

  // Next month padding days to complete 35 or 42 grid cells
  const totalSlots = calendarGrid.length > 35 ? 42 : 35;
  const remainingSlots = totalSlots - calendarGrid.length;
  for (let d = 1; d <= remainingSlots; d++) {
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
    <div className="flex flex-col h-full overflow-hidden bg-[#000000] relative">
      <SyncIndicator updating={updating} syncError={syncError} onRetry={refresh} />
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

      {/* Notification Toast */}
      {toastMsg && (
        <div className="px-4 sm:px-8 pt-3">
          <div 
            className="px-4 py-2.5 rounded-xl text-xs flex items-center justify-between font-medium transition-all"
            style={{
              background: toastMsg.type === 'success' ? 'rgba(79,195,247,0.15)' : 'rgba(239,154,154,0.15)',
              border: `1px solid ${toastMsg.type === 'success' ? '#4FC3F740' : '#EF9A9A40'}`,
              color: toastMsg.type === 'success' ? '#4FC3F7' : '#EF9A9A',
            }}
          >
            <span>{toastMsg.text}</span>
            <button onClick={() => setToastMsg(null)} className="ml-3 text-xs opacity-70 hover:opacity-100">✕</button>
          </div>
        </div>
      )}

      {/* AI Calendar Scheduler panel */}
      <div className="px-4 sm:px-8 pt-4 sm:pt-6">
        <div className="card relative overflow-hidden p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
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
      <div className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto flex flex-col min-h-0">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <h2 className="text-lg sm:text-xl font-bold text-white">{MONTHS[month]} {year}</h2>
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
        <div className="flex-1 flex flex-col min-h-[460px] p-[1px] rounded-xl overflow-x-auto" style={{ background: 'linear-gradient(135deg, var(--color-accent-cyan), rgba(39, 39, 43, 0.4), var(--color-accent-purple))' }}>
          <div className="flex-1 flex flex-col min-h-0 min-w-[540px] lg:min-w-0 relative rounded-[11px] overflow-hidden bg-[#000000]">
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
                        const isEvAllDay = e.start_time?.toLowerCase() === 'all day' || (!e.start_time && !e.end_time);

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
                            {isEvAllDay ? (
                              <span className="text-[7.5px] font-semibold shrink-0 px-1 py-0.2 rounded border bg-white/5 border-white/10 opacity-90">
                                All Day
                              </span>
                            ) : (e.start_time || e.end_time) && (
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(6px)' }}
          onClick={(e) => { if (e.target === e.currentTarget) { setShowAddModal(false); setEditingEvent(null); } }}>
          <div className="rounded-2xl p-6 w-full max-w-lg" style={{ background: '#0D0D0F', border: '1px solid #27272B', boxShadow: '0 24px 64px rgba(0,0,0,0.85)' }}>
            
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-white/5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[var(--color-accent-cyan)]/10 border border-[var(--color-accent-cyan)]/20 flex items-center justify-center text-[var(--color-accent-cyan)]">
                  {modalMode === 'list' ? <CalendarIcon size={18} /> : modalMode === 'edit' ? <Edit3 size={18} /> : <Plus size={18} />}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white tracking-wide">
                    {modalMode === 'list' && 'Daily Schedule'}
                    {modalMode === 'add' && 'Schedule New Event'}
                    {modalMode === 'edit' && 'Edit Event'}
                  </h3>
                  <p className="text-[11px] text-[#94a3b8] mt-0.5">
                    {selectedDateStr ? new Date(selectedDateStr + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' }) : ''}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => { setShowAddModal(false); setEditingEvent(null); }} 
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#64748b] hover:text-white transition-all cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* List View */}
            {modalMode === 'list' && (
              <div className="space-y-4">
                {(() => {
                  const { dayEvents, dayTasks } = getDayDetails(new Date(selectedDateStr + 'T00:00:00'));
                  const totalItems = dayEvents.length + dayTasks.length;

                  if (totalItems === 0) {
                    return (
                      <div className="p-8 rounded-xl bg-[#141418] border border-white/5 flex flex-col items-center justify-center text-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-white/[0.03] border border-white/5 flex items-center justify-center text-[#64748b]">
                          <CalendarIcon size={22} />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-white">No items scheduled</p>
                          <p className="text-[11px] text-[#64748b] mt-0.5">No events or tasks are planned for this day.</p>
                        </div>
                        <button
                          onClick={() => {
                            setIsAllDay(false);
                            setNewEvent({ title: '', description: '', start_time: '', end_time: '' });
                            setModalMode('add');
                          }}
                          className="btn-primary text-xs px-3.5 py-1.5 mt-1 flex items-center gap-1.5"
                        >
                          <Plus size={13} /> Schedule an Event
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                      {dayEvents.map(e => {
                        const matchColor = e.description?.match(/\[color:([^\]]+)\]/);
                        const eventColor = matchColor ? matchColor[1] : '#4FC3F7';
                        const isEvAllDay = e.start_time?.toLowerCase() === 'all day' || (!e.start_time && !e.end_time);
                        let cleanDesc = e.description || '';
                        if (matchColor) cleanDesc = cleanDesc.replace(/\[color:([^\]]+)\]/, '').trim();

                        return (
                          <div 
                            key={e.id} 
                            className="p-3.5 rounded-xl bg-[#141418] border border-white/5 hover:border-white/10 transition-all flex items-start justify-between gap-3 group relative overflow-hidden"
                            style={{ borderLeftWidth: 4, borderLeftColor: eventColor }}
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-white tracking-wide">{e.title}</span>
                                {isEvAllDay ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--color-accent-cyan)]/15 text-[var(--color-accent-cyan)] border border-[var(--color-accent-cyan)]/30">
                                    <Sun size={10} /> All Day
                                  </span>
                                ) : (e.start_time || e.end_time) && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/5 text-[#cbd5e1] border border-white/10">
                                    <Clock size={10} style={{ color: eventColor }} />
                                    {e.start_time && e.end_time ? `${e.start_time} – ${e.end_time}` : (e.start_time || e.end_time)}
                                  </span>
                                )}
                              </div>
                              {cleanDesc && (
                                <p className="text-[11px] text-[#94a3b8] mt-1.5 line-clamp-2 leading-relaxed flex items-start gap-1">
                                  <FileText size={11} className="shrink-0 mt-0.5 text-[#64748b]" />
                                  <span>{cleanDesc}</span>
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0 opacity-80 group-hover:opacity-100 transition-opacity">
                              <button 
                                onClick={(ev) => startEditing(e, ev)}
                                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#94a3b8] hover:text-white transition-all cursor-pointer"
                                title="Edit Event"
                              >
                                <Edit3 size={13} />
                              </button>
                              <button 
                                onClick={(ev) => handleDeleteEvent(e.id, ev)}
                                className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 transition-all cursor-pointer"
                                title="Delete Event"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {dayTasks.map(t => {
                        const pc = priorityConfig[t.priority] || priorityConfig.medium;
                        return (
                          <div 
                            key={t.id} 
                            className="p-3 rounded-xl bg-[#141418] border border-white/5 flex items-center justify-between gap-2"
                            style={{ borderLeftWidth: 4, borderLeftColor: pc.color }}
                          >
                            <div className="flex items-center gap-2">
                              <CheckSquare size={13} style={{ color: pc.color }} />
                              <span className="text-xs font-semibold text-white">{t.title}</span>
                            </div>
                            <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded" style={{ background: pc.bg, color: pc.color }}>
                              {t.priority}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                <div className="flex items-center justify-between pt-3 border-t border-white/5">
                  <button 
                    onClick={() => { setShowAddModal(false); }} 
                    className="btn-secondary text-xs px-4 py-2"
                  >
                    Close
                  </button>
                  <button 
                    onClick={() => {
                      setIsAllDay(false);
                      setNewEvent({ title: '', description: '', start_time: '', end_time: '' });
                      setModalMode('add');
                    }} 
                    className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5"
                  >
                    <Plus size={13} /> Add New Event
                  </button>
                </div>
              </div>
            )}

            {/* Form View (Add / Edit) */}
            {(modalMode === 'add' || modalMode === 'edit') && (
              <form onSubmit={handleAddEventSubmit} className="space-y-4">
                <div>
                  <label className="text-[10px] uppercase font-bold tracking-wider text-[#64748b] block mb-1.5">
                    Event Title <span className="text-red-400">*</span>
                  </label>
                  <input 
                    type="text" 
                    className="input text-xs w-full" 
                    placeholder="e.g. Sprint Architecture & Roadmap Sync" 
                    value={newEvent.title}
                    onChange={e => setNewEvent({...newEvent, title: e.target.value})}
                    required
                    autoFocus
                  />
                </div>

                <div>
                  <label className="text-[10px] uppercase font-bold tracking-wider text-[#64748b] block mb-1.5">
                    Description &amp; Agenda (Optional)
                  </label>
                  <textarea 
                    className="input text-xs w-full py-2.5 h-20 resize-none" 
                    placeholder="Add meeting notes, agenda items, Google Meet link..." 
                    value={newEvent.description}
                    onChange={e => setNewEvent({...newEvent, description: e.target.value})}
                  />
                </div>

                {/* Event Timing Selector (Time Range vs All Day) */}
                <div>
                  <label className="text-[10px] uppercase font-bold tracking-wider text-[#64748b] block mb-1.5">
                    Event Schedule Timing
                  </label>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-[#141418] rounded-xl border border-white/5">
                    <button
                      type="button"
                      onClick={() => setIsAllDay(false)}
                      className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        !isAllDay 
                          ? 'bg-[var(--color-accent-cyan)] text-[#0D0D0F] shadow-sm font-bold' 
                          : 'text-[#888892] hover:text-white'
                      }`}
                    >
                      <Clock size={13} /> Time Range (From - To)
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsAllDay(true)}
                      className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        isAllDay 
                          ? 'bg-[var(--color-accent-cyan)] text-[#0D0D0F] shadow-sm font-bold' 
                          : 'text-[#888892] hover:text-white'
                      }`}
                    >
                      <Sun size={13} /> All Day
                    </button>
                  </div>
                </div>

                {!isAllDay ? (
                  <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#141418] border border-white/5">
                    <div>
                      <label className="text-[9px] uppercase font-bold tracking-wider text-[#64748b] block mb-1">
                        From (Start Time)
                      </label>
                      <div className="flex gap-1.5">
                        <input 
                          type="text" 
                          className="input text-xs w-full" 
                          placeholder="09:00" 
                          value={newEvent.start_time}
                          onChange={e => setNewEvent({...newEvent, start_time: e.target.value})}
                        />
                        <div className="flex flex-col gap-0.5 justify-center">
                          <button
                            type="button"
                            onClick={() => setStartTimeAmPm('AM')}
                            className={`px-1.5 py-0.5 text-[8.5px] rounded font-bold transition-all cursor-pointer ${startTimeAmPm === 'AM' ? 'bg-[var(--color-accent-cyan)] text-[#0D0D0F]' : 'bg-white/5 text-[#888892] hover:text-white'}`}
                          >
                            AM
                          </button>
                          <button
                            type="button"
                            onClick={() => setStartTimeAmPm('PM')}
                            className={`px-1.5 py-0.5 text-[8.5px] rounded font-bold transition-all cursor-pointer ${startTimeAmPm === 'PM' ? 'bg-[var(--color-accent-cyan)] text-[#0D0D0F]' : 'bg-white/5 text-[#888892] hover:text-white'}`}
                          >
                            PM
                          </button>
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="text-[9px] uppercase font-bold tracking-wider text-[#64748b] block mb-1">
                        To (End Time)
                      </label>
                      <div className="flex gap-1.5">
                        <input 
                          type="text" 
                          className="input text-xs w-full" 
                          placeholder="10:00" 
                          value={newEvent.end_time}
                          onChange={e => setNewEvent({...newEvent, end_time: e.target.value})}
                        />
                        <div className="flex flex-col gap-0.5 justify-center">
                          <button
                            type="button"
                            onClick={() => setEndTimeAmPm('AM')}
                            className={`px-1.5 py-0.5 text-[8.5px] rounded font-bold transition-all cursor-pointer ${endTimeAmPm === 'AM' ? 'bg-[var(--color-accent-cyan)] text-[#0D0D0F]' : 'bg-white/5 text-[#888892] hover:text-white'}`}
                          >
                            AM
                          </button>
                          <button
                            type="button"
                            onClick={() => setEndTimeAmPm('PM')}
                            className={`px-1.5 py-0.5 text-[8.5px] rounded font-bold transition-all cursor-pointer ${endTimeAmPm === 'PM' ? 'bg-[var(--color-accent-cyan)] text-[#0D0D0F]' : 'bg-white/5 text-[#888892] hover:text-white'}`}
                          >
                            PM
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-[#141418] border border-white/5 flex items-center gap-3 text-xs text-[#94a3b8]">
                    <div className="w-7 h-7 rounded-lg bg-[var(--color-accent-cyan)]/15 flex items-center justify-center text-[var(--color-accent-cyan)] shrink-0">
                      <Sun size={15} />
                    </div>
                    <span>This event will be scheduled for the <strong>entire day (All Day)</strong> without fixed hours.</span>
                  </div>
                )}

                <div>
                  <label className="text-[10px] uppercase font-bold tracking-wider text-[#64748b] block mb-2">
                    Event Color Marker
                  </label>
                  <div className="flex gap-2.5">
                    {EVENT_COLORS.map(c => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => setSelectedColor(c.value)}
                        className={`w-7 h-7 rounded-full border-2 transition-all relative cursor-pointer ${selectedColor === c.value ? 'border-white scale-110 shadow-lg' : 'border-transparent opacity-60 hover:opacity-100 hover:scale-105'}`}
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

                <div className="flex items-center justify-between pt-3 border-t border-white/5">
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
                          className="btn-secondary text-xs px-4 py-2"
                        >
                          Back to List
                        </button>
                      );
                    }
                    return <div />;
                  })()}
                  <div className="flex gap-2">
                    <button type="button" onClick={() => { setShowAddModal(false); setEditingEvent(null); }} className="btn-secondary text-xs px-4 py-2">
                      Cancel
                    </button>
                    <button type="submit" className="btn-primary text-xs px-4 py-2 font-bold">
                      {editingEvent ? 'Save Changes' : '+ Add Event'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* AI Review & Scheduling Confirmation Modal */}
      {showAiReviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(6px)' }}>
          <div className="rounded-2xl p-6 w-full max-w-lg max-h-[85vh] flex flex-col" style={{ background: '#0D0D0F', border: '1px solid #27272B', boxShadow: '0 24px 64px rgba(0,0,0,0.85)' }}>
            <div className="flex items-center justify-between pb-3 border-b border-white/5">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-[var(--color-accent-cyan)]/10 border border-[var(--color-accent-cyan)]/20 flex items-center justify-center text-[var(--color-accent-cyan)]">
                  <Sparkles size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white tracking-wide">AI Schedule Review</h3>
                  <p className="text-[10px] text-[#94a3b8]">Review time ranges or All Day settings before saving to your calendar</p>
                </div>
              </div>
              <button 
                onClick={() => setShowAiReviewModal(false)} 
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#64748b] hover:text-white transition-all cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
              {/* Review Events */}
              {aiReviewEvents.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-[#64748b]">
                      Events to Schedule ({aiReviewEvents.length})
                    </span>
                  </div>

                  {aiReviewEvents.map((ev, idx) => (
                    <div key={ev.id} className="p-4 rounded-xl bg-[#141418] border border-white/5 space-y-3">
                      <div className="grid grid-cols-3 gap-2">
                        <div className="col-span-2">
                          <label className="text-[9px] uppercase font-bold text-[#64748b] block mb-1">Event Title</label>
                          <input 
                            type="text"
                            className="input text-xs w-full"
                            placeholder="e.g. Team Standup"
                            value={ev.title}
                            onChange={(e) => {
                              const updated = [...aiReviewEvents];
                              updated[idx].title = e.target.value;
                              setAiReviewEvents(updated);
                            }}
                          />
                        </div>
                        <div>
                          <label className="text-[9px] uppercase font-bold text-[#64748b] block mb-1">Date</label>
                          <input 
                            type="date"
                            className="input text-xs w-full"
                            value={ev.event_date}
                            onChange={(e) => {
                              const updated = [...aiReviewEvents];
                              updated[idx].event_date = e.target.value;
                              setAiReviewEvents(updated);
                            }}
                          />
                        </div>
                      </div>

                      {/* Time Mode Picker (From-To vs All Day) */}
                      <div>
                        <label className="text-[9px] uppercase font-bold text-[#64748b] block mb-1">Event Timing</label>
                        <div className="grid grid-cols-2 gap-2 p-1 bg-[#0D0D0F] rounded-xl border border-white/5">
                          <button
                            type="button"
                            onClick={() => {
                              const updated = [...aiReviewEvents];
                              updated[idx].isAllDay = false;
                              setAiReviewEvents(updated);
                            }}
                            className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                              !ev.isAllDay 
                                ? 'bg-[var(--color-accent-cyan)] text-[#0D0D0F] shadow-sm font-bold' 
                                : 'text-[#888892] hover:text-white'
                            }`}
                          >
                            <Clock size={12} /> Time Range (From - To)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const updated = [...aiReviewEvents];
                              updated[idx].isAllDay = true;
                              setAiReviewEvents(updated);
                            }}
                            className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                              ev.isAllDay 
                                ? 'bg-[var(--color-accent-cyan)] text-[#0D0D0F] shadow-sm font-bold' 
                                : 'text-[#888892] hover:text-white'
                            }`}
                          >
                            <Sun size={12} /> All Day
                          </button>
                        </div>
                      </div>

                      {/* If Time Range: From and To inputs */}
                      {!ev.isAllDay ? (
                        <div className="grid grid-cols-2 gap-3 p-3 bg-[#0D0D0F] rounded-xl border border-white/5">
                          <div>
                            <label className="text-[9px] uppercase font-bold text-[#64748b] block mb-1">From Time</label>
                            <div className="flex gap-1.5">
                              <input 
                                type="text"
                                className="input text-xs w-full"
                                placeholder="09:00"
                                value={ev.start_time}
                                onChange={(e) => {
                                  const updated = [...aiReviewEvents];
                                  updated[idx].start_time = e.target.value;
                                  setAiReviewEvents(updated);
                                }}
                              />
                              <div className="flex flex-col gap-0.5 justify-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = [...aiReviewEvents];
                                    updated[idx].startTimeAmPm = 'AM';
                                    setAiReviewEvents(updated);
                                  }}
                                  className={`px-1.5 py-0.5 text-[8px] rounded font-bold transition-all cursor-pointer ${ev.startTimeAmPm === 'AM' ? 'bg-[var(--color-accent-cyan)] text-[#0D0D0F]' : 'bg-white/5 text-[#888892]'}`}
                                >
                                  AM
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = [...aiReviewEvents];
                                    updated[idx].startTimeAmPm = 'PM';
                                    setAiReviewEvents(updated);
                                  }}
                                  className={`px-1.5 py-0.5 text-[8px] rounded font-bold transition-all cursor-pointer ${ev.startTimeAmPm === 'PM' ? 'bg-[var(--color-accent-cyan)] text-[#0D0D0F]' : 'bg-white/5 text-[#888892]'}`}
                                >
                                  PM
                                </button>
                              </div>
                            </div>
                          </div>

                          <div>
                            <label className="text-[9px] uppercase font-bold text-[#64748b] block mb-1">To Time</label>
                            <div className="flex gap-1.5">
                              <input 
                                type="text"
                                className="input text-xs w-full"
                                placeholder="10:00"
                                value={ev.end_time}
                                onChange={(e) => {
                                  const updated = [...aiReviewEvents];
                                  updated[idx].end_time = e.target.value;
                                  setAiReviewEvents(updated);
                                }}
                              />
                              <div className="flex flex-col gap-0.5 justify-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = [...aiReviewEvents];
                                    updated[idx].endTimeAmPm = 'AM';
                                    setAiReviewEvents(updated);
                                  }}
                                  className={`px-1.5 py-0.5 text-[8px] rounded font-bold transition-all cursor-pointer ${ev.endTimeAmPm === 'AM' ? 'bg-[var(--color-accent-cyan)] text-[#0D0D0F]' : 'bg-white/5 text-[#888892]'}`}
                                >
                                  AM
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = [...aiReviewEvents];
                                    updated[idx].endTimeAmPm = 'PM';
                                    setAiReviewEvents(updated);
                                  }}
                                  className={`px-1.5 py-0.5 text-[8px] rounded font-bold transition-all cursor-pointer ${ev.endTimeAmPm === 'PM' ? 'bg-[var(--color-accent-cyan)] text-[#0D0D0F]' : 'bg-white/5 text-[#888892]'}`}
                                >
                                  PM
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 rounded-lg bg-[#0D0D0F] border border-white/5 text-[11px] text-[#94a3b8] flex items-center gap-2.5">
                          <Sun size={14} className="text-[var(--color-accent-cyan)] shrink-0" />
                          <span>Event will be scheduled for the <strong>entire day (All Day)</strong> without fixed hours.</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Review Tasks */}
              {aiReviewTasks.length > 0 && (
                <div className="space-y-2 pt-2">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#64748b] block">
                    Tasks to Schedule ({aiReviewTasks.length})
                  </span>
                  {aiReviewTasks.map((t) => (
                    <div key={t.id} className="p-3 rounded-xl bg-[#141418] border border-white/5 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckSquare size={14} className="text-[var(--color-accent-pink)]" />
                        <span className="text-xs font-medium text-white">{t.title}</span>
                      </div>
                      <span className="text-[10px] text-[#64748b]">{t.due_date}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-white/5 flex justify-end gap-2">
              <button 
                type="button" 
                onClick={() => setShowAiReviewModal(false)} 
                className="btn-secondary text-xs px-4 py-2"
              >
                Cancel
              </button>
              <button 
                type="button" 
                onClick={handleConfirmAiReview} 
                className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5 font-bold"
              >
                <Sparkles size={13} /> Confirm & Add to Calendar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
