import { useState, useEffect, useRef, useCallback } from 'react';
import { Plus, GripVertical, X, Check, Sparkles, RefreshCw, Trash2, Mic, Pause, LayoutList, Columns3, CheckCircle2, Circle } from 'lucide-react';
import TopBar from '../components/TopBar';
import { store } from '../store';
import { useSWR, useUserId, getCacheKey, invalidateCache } from '../hooks/useSWR';
import { useCurrentUser } from '../hooks/useCurrentUser';
import { getAvatarColor, getCurrentUserInitials } from '../utils/userInitials';
import SyncIndicator from '../components/SyncIndicator';

const priorityConfig = {
  high: { color: 'var(--color-accent-pink)', bg: 'color-mix(in srgb, var(--color-accent-pink) 10%, transparent)', label: 'High' },
  medium: { color: 'var(--color-accent-orange)', bg: 'color-mix(in srgb, var(--color-accent-orange) 10%, transparent)', label: 'Medium' },
  low: { color: 'var(--color-accent-green)', bg: 'color-mix(in srgb, var(--color-accent-green) 10%, transparent)', label: 'Low' },
};

const tagColors = {
  devops: 'var(--color-accent-orange)', docs: 'var(--color-accent-purple)', testing: 'var(--color-accent-cyan)', security: 'var(--color-accent-pink)',
  backend: 'var(--color-accent-green)', auth: 'var(--color-accent-cyan)', design: 'var(--color-accent-purple)', frontend: 'var(--color-accent-cyan)',
  perf: 'var(--color-accent-orange)', bug: 'var(--color-accent-pink)',
};


const DEFAULT_COLUMNS = [
  { id: 'todo', label: 'To Do', color: '#94a3b8', tasks: [] },
  { id: 'in-progress', label: 'In Progress', color: 'var(--color-accent-cyan)', tasks: [] },
  { id: 'done', label: 'Done', color: 'var(--color-accent-green)', tasks: [] },
];

/** Merge flat stored tasks back into kanban column structure */
function buildColumns(storedTasks) {
  const cols = DEFAULT_COLUMNS.map((c) => ({ ...c, tasks: [] }));
  const seenIds = new Set();
  (storedTasks || []).forEach((t) => {
    if (!t || !t.id || seenIds.has(t.id)) return;
    seenIds.add(t.id);
    const colId = t.colId || t.col_id || 'todo';
    const col = cols.find((c) => c.id === colId);
    if (col) col.tasks.push({ ...t, colId });
  });
  return cols;
}

/** Flatten columns back to a tasks array for storage */
function flattenColumns(columns) {
  return columns.flatMap((c) => c.tasks.map((t) => ({ ...t, colId: c.id })));
}

const FILTERS = ['All', 'High', 'Medium', 'Low'];

function formatDateTime(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
}

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

function formatDateKey(iso) {
  if (!iso) return 'No Date';
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

/** Group all tasks from all columns by their creation date, sorted by time within each group */
function buildDateGroups(columns) {
  const allTasks = columns.flatMap((c) =>
    c.tasks.map((t) => ({ ...t, colId: c.id, colLabel: c.label, colColor: c.color }))
  );
  const groups = {};
  allTasks.forEach((t) => {
    const key = t.createdAt ? new Date(t.createdAt).toDateString() : 'No Date';
    if (!groups[key]) groups[key] = { dateLabel: formatDateKey(t.createdAt), tasks: [] };
    groups[key].tasks.push(t);
  });
  return Object.values(groups);
}

function TaskCard({ task, fromCol, columns, onMove, onDelete, onDragStart, onDragEnd, isDragging, defaultAssignee = 'ME' }) {
  const [showOptionsModal, setShowOptionsModal] = useState(false);
  const p = priorityConfig[task.priority] || priorityConfig.medium;
  const isDone = fromCol === 'done' || task.colId === 'done';

  return (
    <>
      <div
        draggable={true}
        onDragStart={(e) => {
          e.dataTransfer.setData('text/plain', task.id);
          e.dataTransfer.effectAllowed = 'move';
          if (onDragStart) onDragStart(task.id, fromCol);
        }}
        onDragEnd={() => {
          if (onDragEnd) onDragEnd();
        }}
        className={`card p-3 space-y-2 cursor-grab active:cursor-grabbing transition-all rounded-xl border group relative select-none ${
          isDragging ? 'opacity-40 scale-95 border-dashed border-cyan-400 bg-cyan-950/20' : 'border-[#27272B] hover:border-slate-600'
        }`}
        style={{ background: '#0e0e10', boxShadow: '0 4px 12px rgba(0,0,0,0.3)' }}
        onClick={() => setShowOptionsModal(true)}
      >
        <div className="flex items-start gap-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const nextCol = isDone ? (task.previousColId || 'todo') : 'done';
              onMove(task.id, fromCol, nextCol);
            }}
            className="mt-0.5 flex-shrink-0 cursor-pointer text-[#475569] hover:text-emerald-400 transition-colors"
            title={isDone ? 'Mark as to-do' : 'Mark as complete'}
          >
            {isDone ? (
              <CheckCircle2 size={16} style={{ color: 'var(--color-accent-green)' }} />
            ) : (
              <Circle size={16} className="hover:scale-110 transition-transform" />
            )}
          </button>

          <p className={`text-xs leading-relaxed font-medium flex-1 transition-all ${isDone ? 'line-through text-[#64748b]' : 'text-white'}`}>
            {task.title}
          </p>

          <GripVertical size={13} className="text-[#334155] group-hover:text-[#64748b] transition-colors flex-shrink-0 mt-0.5" />
        </div>

        <div className="flex items-center justify-between pt-0.5 pl-6">
          <span className="badge text-[10px]" style={{ background: p.bg, color: p.color }}>
            {p.label}
          </span>
          <div className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold text-black"
            style={{ background: getAvatarColor(task.assignee || defaultAssignee) }}>
            {task.assignee || defaultAssignee}
          </div>
        </div>

        {task.createdAt && (
          <p className="text-[10px] font-mono pl-6" style={{ color: '#475569' }}>
            {formatDateTime(task.createdAt)}
          </p>
        )}
      </div>

      {showOptionsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.7)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowOptionsModal(false); }}>
          <div className="rounded-2xl p-5 w-full max-w-sm mx-4 space-y-4" style={{ background: '#0e0e10', border: '1px solid #27272B', boxShadow: '0 24px 64px rgba(0,0,0,0.6)' }}>
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
              <h3 className="text-sm font-semibold text-white truncate max-w-[240px]">{task.title}</h3>
              <button onClick={() => setShowOptionsModal(false)} style={{ color: '#64748b' }}><X size={15} /></button>
            </div>

            <div className="space-y-3">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#475569] block mb-2">Move Column</span>
                <div className="flex flex-col gap-2">
                  {columns.filter((c) => c.id !== fromCol).map((c) => (
                    <button key={c.id} onClick={() => { onMove(task.id, fromCol, c.id); setShowOptionsModal(false); }}
                      className="w-full text-left px-3.5 py-2.5 text-xs rounded-xl transition-all border border-white/[0.04] bg-white/[0.02] hover:bg-white/[0.06] flex items-center justify-between"
                      style={{ color: '#cbd5e1' }}>
                      <span>Move to status</span>
                      <span className="font-semibold px-2 py-0.5 rounded text-[10px]" style={{ background: `color-mix(in srgb, ${c.color} 15%, transparent)`, color: c.color }}>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-px bg-white/[0.06] my-1" />

              <button onClick={() => { onDelete(task.id, fromCol); setShowOptionsModal(false); }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs rounded-xl transition-all bg-[#EF9A9A]/10 hover:bg-[#EF9A9A]/20 border border-[#EF9A9A]/20 text-[#EF9A9A]">
                <Trash2 size={13} />
                <span>Delete Task</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function AddTaskForm({ colId, onAdd, onCancel, defaultAssignee = 'ME' }) {
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState('medium');
  const [submitting, setSubmitting] = useState(false);

  const submit = (e) => {
    if (e) e.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    const taskId = `t${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    onAdd(colId, { id: taskId, title: title.trim(), priority, tags: [], assignee: defaultAssignee, createdAt: new Date().toISOString() });
    setTitle('');
  };

  return (
    <form onSubmit={submit} className="rounded-lg p-3 space-y-2" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
      <input className="input text-xs w-full" placeholder="Task title..." value={title} autoFocus
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') onCancel(); }} />
      <div className="flex items-center gap-2">
        <select className="input text-xs flex-1 py-1" value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <button type="submit" disabled={submitting} className="w-7 h-7 flex items-center justify-center rounded-lg cursor-pointer"
          style={{ background: 'rgba(165,214,167,0.2)', color: '#A5D6A7' }}>
          <Check size={13} />
        </button>
        <button type="button" onClick={onCancel} className="w-7 h-7 flex items-center justify-center rounded-lg cursor-pointer"
          style={{ color: '#64748b' }}>
          <X size={13} />
        </button>
      </div>
    </form>
  );
}

/** Modal shown after AI generates tasks — lets user set/confirm priority for each before adding */
function AIPriorityModal({ tasks, columns, onConfirm, onCancel }) {
  const [editedTasks, setEditedTasks] = useState(tasks);

  const updateTask = (id, field, value) => {
    setEditedTasks((prev) => prev.map((t) => t.id === id ? { ...t, [field]: value } : t));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.7)' }}
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="rounded-2xl w-full max-w-lg mx-4" style={{ background: '#0e0e10', border: '1px solid #27272B', boxShadow: '0 32px 80px rgba(0,0,0,0.7)', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4 flex-shrink-0" style={{ borderBottom: '1px solid #1e2027' }}>
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ background: 'color-mix(in srgb, var(--color-accent-purple) 12%, transparent)', color: 'var(--color-accent-purple)' }}>
              <Sparkles size={15} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">Review AI Tasks</h3>
              <p className="text-[11px]" style={{ color: '#64748b' }}>
                {editedTasks.length} task{editedTasks.length !== 1 ? 's' : ''} generated — set priority before adding
              </p>
            </div>
          </div>
          <button onClick={onCancel} style={{ color: '#64748b' }}><X size={15} /></button>
        </div>

        {/* Task list */}
        <div className="overflow-y-auto flex-1 px-6 py-4 space-y-3">
          {editedTasks.map((task) => {
            const p = priorityConfig[task.priority];
            return (
              <div key={task.id} className="rounded-xl p-4" style={{ background: '#161619', border: '1px solid #27272B' }}>
                <p className="text-sm text-white mb-3 leading-snug">{task.title}</p>
                <div>
                  <label className="text-[10px] uppercase font-bold tracking-wider block mb-1.5" style={{ color: '#475569' }}>Priority</label>
                  <div className="flex gap-1.5">
                    {['high', 'medium', 'low'].map((lvl) => {
                      const cfg = priorityConfig[lvl];
                      const active = task.priority === lvl;
                      return (
                        <button key={lvl} onClick={() => updateTask(task.id, 'priority', lvl)}
                          className="flex-1 py-1.5 rounded-lg text-[10px] font-semibold transition-all"
                          style={{
                            background: active ? cfg.bg : 'transparent',
                            color: active ? cfg.color : '#475569',
                            border: `1px solid ${active ? cfg.color + '40' : '#27272B'}`,
                          }}>
                          {cfg.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex gap-3 px-6 py-4 flex-shrink-0" style={{ borderTop: '1px solid #1e2027' }}>
          <button onClick={onCancel} className="btn-secondary flex-1 justify-center">Discard</button>
          <button onClick={() => onConfirm(editedTasks)}
            className="btn-primary flex-1 justify-center flex items-center gap-2"
            style={{ background: 'color-mix(in srgb, var(--color-accent-purple) 15%, transparent)', color: 'var(--color-accent-purple)', border: '1px solid color-mix(in srgb, var(--color-accent-purple) 25%, transparent)' }}>
            <Check size={13} />Add {editedTasks.length} Task{editedTasks.length !== 1 ? 's' : ''}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Tasks() {
  const userId = useUserId();
  const currentUser = useCurrentUser();
  const defaultInitials = getCurrentUserInitials(null, currentUser, 'ME');
  const cacheKey = getCacheKey(userId, 'tasks');

  const fetchTasksList = useCallback(async () => {
    const data = await store.apiGet('/api/tasks', () => store.getTasks());
    return Array.isArray(data) ? data : store.getTasks();
  }, []);

  const { data: rawTasks, loading, updating, syncError, mutate } = useSWR(
    cacheKey,
    fetchTasksList,
    { ttl: 5 * 60 * 1000 } // 5 minutes
  );

  const [columns, setColumns] = useState(() => buildColumns(rawTasks || store.getTasks()));

  useEffect(() => {
    if (rawTasks) {
      setColumns(buildColumns(rawTasks));
    }
  }, [rawTasks]);

  const [addingTo, setAddingTo] = useState(null);
  const [filter, setFilter] = useState('All');
  const [showFilter, setShowFilter] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [newTask, setNewTask] = useState({ title: '', priority: 'medium', colId: 'todo' });
  const [viewMode, setViewMode] = useState('kanban'); // 'kanban' | 'date'
  const [draggingTaskId, setDraggingTaskId] = useState(null);
  const [dragSourceColId, setDragSourceColId] = useState(null);
  const [dragOverColId, setDragOverColId] = useState(null);

  // AI Prompt states
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [isListeningPrompt, setIsListeningPrompt] = useState(false);
  const [promptHistory, setPromptHistory] = useState([]);
  // AI priority picker: pending tasks waiting for user priority confirmation
  const [aiPendingTasks, setAiPendingTasks] = useState(null); // null | { tasks: [], prompt: '' }

  const recognitionRef = useRef(null);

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

    recognition.onstart = () => {
      setListening(true);
    };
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

  // Listen for storage events across tabs
  useEffect(() => {
    const onStorage = (e) => {
      if (!e || e.key === 'devflow_tasks') {
        const current = store.getTasks();
        mutate(current);
        setColumns(buildColumns(current));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [mutate]);

  const totalTasks = columns.reduce((s, c) => s + c.tasks.length, 0);
  const doneTasks = columns.find((c) => c.id === 'done')?.tasks.length ?? 0;

  const addTask = async (colId, task) => {
    const finalColId = colId || task.colId || task.col_id || 'todo';
    const taskWithTime = {
      id: task.id || `t${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      ...task,
      colId: finalColId,
      createdAt: task.createdAt || new Date().toISOString()
    };
    
    // Check if task with this ID already exists
    const currentTasks = store.getTasks().map((t) => ({ ...t, colId: t.colId || t.col_id || 'todo' }));
    if (currentTasks.some((t) => t.id === taskWithTime.id)) {
      return;
    }

    const nextTasks = [...currentTasks, taskWithTime];
    store.setTasks(nextTasks);
    mutate(nextTasks);
    invalidateCache('tasks', userId);
    setColumns(buildColumns(nextTasks));
    setAddingTo(null);

    try {
      await store.apiPost('/api/tasks', taskWithTime);
    } catch (err) {
      console.warn('Failed to save task to DB:', err.message);
    }
  };

  const moveTask = async (taskId, fromId, toId) => {
    let moved = null;
    const currentTasks = store.getTasks().map((t) => {
      if (t.id === taskId) {
        moved = { 
          ...t, 
          colId: toId,
          completedAt: toId === 'done' ? (t.completedAt || new Date().toISOString()) : null
        };
        return moved;
      }
      return t;
    });
    store.setTasks(currentTasks);
    mutate(currentTasks);
    invalidateCache('tasks', userId);
    setColumns(buildColumns(currentTasks));
    
    if (moved) {
      store.apiPut(`/api/tasks/${taskId}`, {
        ...moved,
        colId: toId,
      }).catch((err) => console.warn('Failed to move task in DB:', err.message));
    }
  };

  const deleteTask = async (taskId, colId) => {
    const currentTasks = store.getTasks().filter((t) => t.id !== taskId);
    store.setTasks(currentTasks);
    mutate(currentTasks);
    invalidateCache('tasks', userId);
    setColumns(buildColumns(currentTasks));

    try {
      await store.apiDelete(`/api/tasks/${taskId}`);
    } catch (err) {
      console.warn('Failed to delete task from DB:', err.message);
    }
  };

  const addTaskFromModal = () => {
    if (!newTask.title.trim() || modalSubmitting) return;
    setModalSubmitting(true);
    const task = {
      id: `t${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      title: newTask.title.trim(),
      priority: newTask.priority,
      tags: [],
      assignee: defaultInitials,
      colId: newTask.colId || 'todo',
      createdAt: new Date().toISOString()
    };
    addTask(task.colId, task);
    setNewTask({ title: '', priority: 'medium', colId: 'todo' });
    setShowAddModal(false);
    setTimeout(() => setModalSubmitting(false), 300);
  };

  const handleAiGenerate = async () => {
    if (!aiPrompt.trim()) return;
    const currentPrompt = aiPrompt.trim();
    try {
      setAiLoading(true);
      const result = await store.apiPost('/api/ai/generate-tasks', {
        prompt: currentPrompt,
        previousPrompts: promptHistory,
      });

      const now = new Date().toISOString();
      const timestamp = Date.now();
      let index = 0;
      const pendingTasks = [];

      const columnsList = ['todo', 'in-progress', 'done'];
      columnsList.forEach((col) => {
        const colTasks = result[col] || [];
        colTasks.forEach((task) => {
          pendingTasks.push({
            id: `t-ai-${timestamp}-${index++}`,
            title: task.title || 'AI Task',
            priority: task.priority || 'medium',  // AI suggested priority (user can override)
            tags: [],
            assignee: defaultInitials,
            colId: col,
            createdAt: now,
          });
        });
      });

      // Store as pending and open priority picker modal
      setAiPendingTasks({ tasks: pendingTasks, prompt: currentPrompt });
      setAiPrompt('');
    } catch (err) {
      console.error('Failed to generate tasks via AI:', err);
      alert('Failed to generate tasks. Ensure your OpenRouter key is set.');
    } finally {
      setAiLoading(false);
    }
  };

  /** Called when user confirms priorities in the modal */
  const confirmAiTasks = (finalTasks) => {
    setColumns((prev) => {
      const next = prev.map((c) => {
        const added = finalTasks.filter((t) => t.colId === c.id);
        return added.length > 0 ? { ...c, tasks: [...c.tasks, ...added] } : c;
      });
      const flat = flattenColumns(next);
      store.setTasks(flat);
      mutate(flat);
      invalidateCache('tasks', userId);
      store.apiPost('/api/tasks/sync', { tasks: flat })
        .catch((err) => console.warn('Failed to sync AI tasks to DB:', err.message));
      return next;
    });
    setPromptHistory((prev) => [...prev, aiPendingTasks.prompt]);
    setAiPendingTasks(null);
  };

  const filteredColumns = columns.map((c) => ({
    ...c,
    tasks: filter === 'All' ? c.tasks : c.tasks.filter((t) => t.priority === filter.toLowerCase()),
  }));

  return (
    <div className="flex flex-col h-full">
      <SyncIndicator updating={updating} syncError={syncError} />
      <TopBar title="Tasks" subtitle={`${doneTasks} of ${totalTasks} tasks completed`}
        actions={<>
          {/* View mode toggle */}
          <div className="flex items-center rounded-lg overflow-hidden" style={{ border: '1px solid #27272B' }}>
            <button
              onClick={() => setViewMode('kanban')}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs transition-all"
              style={viewMode === 'kanban' ? { background: 'rgba(255,255,255,0.08)', color: '#e2e8f0' } : { color: '#475569' }}
              title="Kanban View"
            >
              <Columns3 size={13} /><span>Board</span>
            </button>
            <button
              onClick={() => setViewMode('date')}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs transition-all"
              style={viewMode === 'date' ? { background: 'rgba(255,255,255,0.08)', color: '#e2e8f0' } : { color: '#475569' }}
              title="Date View"
            >
              <LayoutList size={13} /><span>By Date</span>
            </button>
          </div>



          <button className="btn-primary flex items-center gap-2" onClick={() => setShowAddModal(true)}>
            <Plus size={14} />Add Task
          </button>
        </>}
      />

      {/* Premium AI Task Architect panel */}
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
              <h4 className="text-xs font-semibold text-white">AI Task Architect</h4>
              <p className="text-[11px] mt-0.5 max-w-xl" style={{ color: '#94a3b8' }}>Describe your project goal (e.g., "Implement JWT user authentication") to generate custom roadmap tasks across all columns.</p>
            </div>
          </div>
          <div className="flex gap-2 items-center w-full md:w-auto">
            <div className="relative w-full md:w-80 flex items-center">
              <input 
                className="input text-xs py-2 w-full pr-8" 
                placeholder={isListeningPrompt ? "Listening... Speak now!" : "Ask AI to architect your task board..."} 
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
              <span>Generate Roadmap</span>
            </button>
          </div>
        </div>
      </div>

      {/* Add Task Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.6)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowAddModal(false); }}>
          <div className="rounded-2xl p-6 w-full max-w-md" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-base font-semibold text-white">New Task</h3>
              <button onClick={() => setShowAddModal(false)} style={{ color: '#64748b' }}><X size={16} /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="label">Title</label>
                <input className="input w-full" placeholder="Task title..." autoFocus
                  value={newTask.title} onChange={(e) => setNewTask((p) => ({ ...p, title: e.target.value }))}
                  onKeyDown={(e) => { if (e.key === 'Enter') addTaskFromModal(); }} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Priority</label>
                  <select className="input w-full" value={newTask.priority}
                    onChange={(e) => setNewTask((p) => ({ ...p, priority: e.target.value }))}>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="label">Column</label>
                  <select className="input w-full" value={newTask.colId}
                    onChange={(e) => setNewTask((p) => ({ ...p, colId: e.target.value }))}>
                    {columns.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowAddModal(false)} className="btn-secondary flex-1 justify-center">Cancel</button>
                <button onClick={addTaskFromModal} className="btn-primary flex-1 justify-center">Add Task</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* AI Priority Picker Modal */}
      {aiPendingTasks && (
        <AIPriorityModal
          tasks={aiPendingTasks.tasks}
          columns={DEFAULT_COLUMNS}
          onConfirm={confirmAiTasks}
          onCancel={() => setAiPendingTasks(null)}
        />
      )}

      {/* Main content: Kanban or Date view */}
      {viewMode === 'date' ? (
        <div className="flex-1 overflow-y-auto px-8 py-6 space-y-6">
          {buildDateGroups(columns).length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40" style={{ color: '#475569' }}>
              <LayoutList size={28} className="mb-2 opacity-40" />
              <p className="text-sm">No tasks yet. Add tasks to see them grouped by date.</p>
            </div>
          ) : (
            buildDateGroups(columns)
              .filter((g) => filter === 'All' || g.tasks.some((t) => t.priority === filter.toLowerCase()))
              .map((group) => {
                const visibleTasks = filter === 'All' ? group.tasks : group.tasks.filter((t) => t.priority === filter.toLowerCase());
                return (
                  <div key={group.dateLabel}>
                    {/* Date row header */}
                    <div className="flex items-center gap-3 mb-3">
                      <span className="text-xs font-bold tracking-wide" style={{ color: 'var(--color-accent-cyan)' }}>
                        {group.dateLabel}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: 'rgba(99,179,237,0.1)', color: 'var(--color-accent-cyan)', border: '1px solid rgba(99,179,237,0.2)' }}>
                        {visibleTasks.length} task{visibleTasks.length !== 1 ? 's' : ''}
                      </span>
                      <div className="flex-1 h-px" style={{ background: '#1e2027' }} />
                    </div>

                    {/* Horizontal scrollable task chips row */}
                    <div className="flex gap-3 overflow-x-auto pb-2" style={{ scrollbarWidth: 'thin', scrollbarColor: '#27272B transparent' }}>
                      {visibleTasks.map((task, idx) => {
                        const p = priorityConfig[task.priority];
                        const colConfig = DEFAULT_COLUMNS.find((c) => c.id === task.colId);
                        return (
                          <div
                            key={task.id}
                            className="flex-shrink-0 flex flex-col gap-1.5 rounded-xl p-3"
                            style={{
                              minWidth: 180,
                              maxWidth: 220,
                              background: '#0e0e10',
                              border: `1px solid #27272B`,
                              borderTop: `2px solid ${p.color}`,
                            }}
                          >
                            {/* Time label */}
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-mono" style={{ color: 'var(--color-accent-cyan)', letterSpacing: '0.04em' }}>
                                {formatTime(task.createdAt)}
                              </span>
                              {idx < visibleTasks.length - 1 && (
                                <span className="text-[10px]" style={{ color: '#27272B' }}>—</span>
                              )}
                            </div>

                            {/* Title */}
                            <p className="text-xs text-white leading-snug line-clamp-2">{task.title}</p>

                            {/* Status + priority row */}
                            <div className="flex items-center gap-1.5 flex-wrap mt-auto">
                              <span className="text-[9px] px-1.5 py-0.5 rounded-full font-semibold" style={{ background: p.bg, color: p.color }}>
                                {p.label}
                              </span>
                              {colConfig && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded-full" style={{ background: `color-mix(in srgb, ${colConfig.color} 10%, transparent)`, color: colConfig.color }}>
                                  {colConfig.label}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto md:overflow-hidden p-4 sm:p-6 lg:p-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 h-auto md:h-full">
            {filteredColumns.map((col) => {
              const isOver = dragOverColId === col.id;
              return (
                <div key={col.id} className="flex flex-col overflow-hidden">
                  <div className="flex items-center gap-2 px-4 py-3 rounded-t-xl"
                    style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderBottom: 'none' }}>
                    <div className="w-2.5 h-2.5 rounded-full" style={{ background: col.color }} />
                    <span className="text-sm font-semibold text-white">{col.label}</span>
                    <span className="ml-auto badge" style={{ background: `color-mix(in srgb, ${col.color} 15%, transparent)`, color: col.color }}>{col.tasks.length}</span>
                  </div>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverColId !== col.id) setDragOverColId(col.id);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget)) {
                        setDragOverColId(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverColId(null);
                      const taskId = e.dataTransfer.getData('text/plain') || draggingTaskId;
                      if (taskId) {
                        const sourceCol = dragSourceColId || (store.getTasks().find((t) => t.id === taskId)?.colId || 'todo');
                        if (sourceCol !== col.id) {
                          moveTask(taskId, sourceCol, col.id);
                        }
                      }
                      setDraggingTaskId(null);
                      setDragSourceColId(null);
                    }}
                    className={`flex-1 overflow-y-auto p-3 space-y-2 rounded-b-xl transition-all ${
                      isOver ? 'ring-2 ring-inset' : ''
                    }`}
                    style={{
                      background: isOver ? `color-mix(in srgb, ${col.color} 8%, #000000)` : '#000000',
                      border: `1px solid ${isOver ? col.color : 'var(--color-border)'}`,
                      borderTop: `2px solid ${col.color}`,
                      minHeight: 0
                    }}
                  >
                    {col.tasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        fromCol={col.id}
                        columns={columns}
                        onMove={moveTask}
                        onDelete={deleteTask}
                        defaultAssignee={defaultInitials}
                        isDragging={draggingTaskId === task.id}
                        onDragStart={(tId, fCol) => {
                          setDraggingTaskId(tId);
                          setDragSourceColId(fCol);
                        }}
                        onDragEnd={() => {
                          setDraggingTaskId(null);
                          setDragSourceColId(null);
                          setDragOverColId(null);
                        }}
                      />
                    ))}
                    {addingTo === col.id
                      ? <AddTaskForm colId={col.id} onAdd={addTask} onCancel={() => setAddingTo(null)} defaultAssignee={defaultInitials} />
                      : (
                        <button onClick={() => setAddingTo(col.id)}
                          className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs transition-all cursor-pointer"
                          style={{ color: '#475569' }}
                          onMouseEnter={(e) => { e.currentTarget.style.color = col.color; e.currentTarget.style.background = `color-mix(in srgb, ${col.color} 8%, transparent)`; }}
                          onMouseLeave={(e) => { e.currentTarget.style.color = '#475569'; e.currentTarget.style.background = ''; }}>
                          <Plus size={12} />Add task
                        </button>
                      )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
