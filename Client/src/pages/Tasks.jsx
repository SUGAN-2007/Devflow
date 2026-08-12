import { useState, useEffect, useRef } from 'react';
import { Plus, GripVertical, X, Check, Sparkles, RefreshCw, Trash2, Mic, Pause } from 'lucide-react';
import TopBar from '../components/TopBar';
import { store } from '../store';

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

const avatarMap = { JD: 'var(--color-accent-cyan)', MC: 'var(--color-accent-purple)', AL: 'var(--color-accent-green)' };

const DEFAULT_COLUMNS = [
  { id: 'todo', label: 'To Do', color: '#94a3b8', tasks: [] },
  { id: 'in-progress', label: 'In Progress', color: 'var(--color-accent-cyan)', tasks: [] },
  { id: 'done', label: 'Done', color: 'var(--color-accent-green)', tasks: [] },
];

/** Merge flat stored tasks back into kanban column structure */
function buildColumns(storedTasks) {
  const cols = DEFAULT_COLUMNS.map((c) => ({ ...c, tasks: [] }));
  storedTasks.forEach((t) => {
    const col = cols.find((c) => c.id === (t.colId || 'todo'));
    if (col) col.tasks.push(t);
  });
  return cols;
}

/** Flatten columns back to a tasks array for storage */
function flattenColumns(columns) {
  return columns.flatMap((c) => c.tasks.map((t) => ({ ...t, colId: c.id })));
}

const FILTERS = ['All', 'High', 'Medium', 'Low'];

function TaskCard({ task, onMove, fromCol, columns, onDelete }) {
  const p = priorityConfig[task.priority];
  const [showOptionsModal, setShowOptionsModal] = useState(false);
  return (
    <>
      <div className="card group transition-all duration-150 relative" style={{ padding: '14px', boxShadow: '0 2px 8px rgba(0,0,0,0.2)' }}>
        <div className="flex items-start gap-2 mb-3">
          <GripVertical size={12} className="flex-shrink-0 mt-0.5 cursor-grab" style={{ color: '#475569' }} />
          <p className="text-sm leading-snug flex-1 text-white">{task.title}</p>
          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button onClick={() => setShowOptionsModal(true)} className="text-xs w-6 h-6 flex items-center justify-center rounded hover:bg-white/10"
              style={{ color: '#cbd5e1' }}>⋯</button>
            <button onClick={() => onDelete(task.id, fromCol)} className="text-xs w-6 h-6 flex items-center justify-center rounded hover:bg-[#EF9A9A]/15"
              style={{ color: '#EF9A9A' }} title="Delete Task">
              <Trash2 size={12} />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap pl-5">
          <span className="badge" style={{ background: p.bg, color: p.color, border: `1px solid ${p.color}30` }}>{p.label}</span>
          {task.tags.map((tag) => (
            <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-full"
              style={{ background: `color-mix(in srgb, ${tagColors[tag] || 'var(--color-accent-cyan)'} 12%, transparent)`, color: tagColors[tag] || 'var(--color-accent-cyan)' }}>
              {tag}
            </span>
          ))}
          <div className="ml-auto w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0"
            style={{ background: avatarMap[task.assignee] || 'var(--color-accent-cyan)', color: '#0D0D0F' }} title={task.assignee}>
            {task.assignee}
          </div>
        </div>
      </div>

      {showOptionsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.6)' }}
          onClick={() => setShowOptionsModal(false)}>
          <div className="rounded-2xl p-6 w-full max-w-xs" style={{ background: '#161619', border: '1px solid #27272B', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}
            onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-white">Task Options</h3>
              <button onClick={() => setShowOptionsModal(false)} style={{ color: '#64748b' }}><X size={15} /></button>
            </div>
            
            <p className="text-xs text-[#cbd5e1] mb-4 bg-white/[0.02] p-3 rounded-lg border border-white/[0.04] max-h-24 overflow-y-auto">{task.title}</p>
            
            <div className="space-y-4">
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

function AddTaskForm({ colId, onAdd, onCancel }) {
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState('medium');

  const submit = () => {
    if (!title.trim()) return;
    onAdd(colId, { id: `t${Date.now()}`, title: title.trim(), priority, tags: [], assignee: 'JD' });
    setTitle('');
  };

  return (
    <div className="rounded-lg p-3 space-y-2" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
      <input className="input text-xs w-full" placeholder="Task title..." value={title} autoFocus
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') submit(); if (e.key === 'Escape') onCancel(); }} />
      <div className="flex items-center gap-2">
        <select className="input text-xs flex-1 py-1" value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <button onClick={submit} className="w-7 h-7 flex items-center justify-center rounded-lg cursor-pointer"
          style={{ background: 'rgba(165,214,167,0.2)', color: '#A5D6A7' }}>
          <Check size={13} />
        </button>
        <button onClick={onCancel} className="w-7 h-7 flex items-center justify-center rounded-lg cursor-pointer"
          style={{ color: '#64748b' }}>
          <X size={13} />
        </button>
      </div>
    </div>
  );
}

export default function Tasks() {
  const [columns, setColumns] = useState(() => buildColumns([]));
  const [addingTo, setAddingTo] = useState(null);
  const [filter, setFilter] = useState('All');
  const [showFilter, setShowFilter] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTask, setNewTask] = useState({ title: '', priority: 'medium', colId: 'todo' });

  // AI Prompt states
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [isListeningPrompt, setIsListeningPrompt] = useState(false);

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

  // Fetch initial tasks
  useEffect(() => {
    store.apiGet('http://localhost:5000/api/tasks', () => store.getTasks())
      .then((data) => {
        const mapped = data.map((t) => ({
          id: t.id,
          title: t.title,
          priority: t.priority,
          tags: t.tags || [],
          assignee: t.assignee || 'JD',
          colId: t.col_id || 'todo',
        }));
        setColumns(buildColumns(mapped));
      });
  }, []);

  // Persist to store whenever columns change
  useEffect(() => {
    if (columns.some((c) => c.tasks.length > 0)) {
      store.setTasks(flattenColumns(columns));
    }
  }, [columns]);

  const totalTasks = columns.reduce((s, c) => s + c.tasks.length, 0);
  const doneTasks = columns.find((c) => c.id === 'done')?.tasks.length ?? 0;

  const addTask = async (colId, task) => {
    setColumns((prev) => prev.map((c) => c.id === colId ? { ...c, tasks: [...c.tasks, task] } : c));
    setAddingTo(null);

    try {
      await store.apiPost('http://localhost:5000/api/tasks', {
        ...task,
        colId,
      });
    } catch (err) {
      console.warn('Failed to save task to DB:', err.message);
    }
  };

  const moveTask = async (taskId, fromId, toId) => {
    let moved;
    setColumns((prev) => {
      const next = prev.map((c) => {
        if (c.id === fromId) {
          moved = c.tasks.find((t) => t.id === taskId);
          return { ...c, tasks: c.tasks.filter((t) => t.id !== taskId) };
        }
        return c;
      });
      const updatedCols = next.map((c) => c.id === toId && moved ? { ...c, tasks: [...c.tasks, { ...moved, colId: toId }] } : c);
      
      if (moved) {
        store.apiPut(`http://localhost:5000/api/tasks/${taskId}`, {
          ...moved,
          colId: toId,
        }).catch((err) => console.warn('Failed to move task in DB:', err.message));
      }
      
      return updatedCols;
    });
  };

  const deleteTask = async (taskId, colId) => {
    setColumns((prev) => prev.map((c) => c.id === colId ? { ...c, tasks: c.tasks.filter((t) => t.id !== taskId) } : c));
    try {
      await store.apiDelete(`http://localhost:5000/api/tasks/${taskId}`);
    } catch (err) {
      console.warn('Failed to delete task from DB:', err.message);
    }
  };

  const addTaskFromModal = () => {
    if (!newTask.title.trim()) return;
    const task = { id: `t${Date.now()}`, title: newTask.title.trim(), priority: newTask.priority, tags: [], assignee: 'JD' };
    addTask(newTask.colId, task);
    setNewTask({ title: '', priority: 'medium', colId: 'todo' });
    setShowAddModal(false);
  };

  const handleAiGenerate = async () => {
    if (!aiPrompt.trim()) return;
    try {
      setAiLoading(true);
      const result = await store.apiPost('http://localhost:5000/api/ai/generate-tasks', { prompt: aiPrompt });
      
      const newTasksList = [];
      const timestamp = Date.now();
      let index = 0;
      
      const columnsList = ['todo', 'in-progress', 'done'];
      columnsList.forEach((col) => {
        const colTasks = result[col] || [];
        colTasks.forEach((task) => {
          newTasksList.push({
            id: `t-ai-${timestamp}-${index++}`,
            title: task.title || 'AI Task',
            priority: task.priority || 'medium',
            tags: task.tags || [],
            assignee: 'JD',
            colId: col === 'in-progress' ? 'in-progress' : col === 'done' ? 'done' : 'todo',
          });
        });
      });

      setColumns((prev) => {
        const next = prev.map((c) => {
          const added = newTasksList.filter((t) => t.colId === c.id);
          return {
            ...c,
            tasks: [...c.tasks, ...added],
          };
        });

        const flat = flattenColumns(next);
        store.apiPost('http://localhost:5000/api/tasks/sync', { tasks: flat })
          .catch((err) => console.warn('Failed to sync AI tasks to DB:', err.message));
          
        return next;
      });
      
      setAiPrompt('');
    } catch (err) {
      console.error('Failed to generate tasks via AI:', err);
      alert('Failed to generate tasks. Ensure your OpenRouter key is set.');
    } finally {
      setAiLoading(false);
    }
  };

  const filteredColumns = columns.map((c) => ({
    ...c,
    tasks: filter === 'All' ? c.tasks : c.tasks.filter((t) => t.priority === filter.toLowerCase()),
  }));

  return (
    <div className="flex flex-col h-full">
      <TopBar title="Tasks" subtitle={`${doneTasks} of ${totalTasks} tasks completed`}
        actions={<>
          <div className="relative">
            <button className="btn-secondary flex items-center gap-2" onClick={() => setShowFilter((v) => !v)}>
              Filter {filter !== 'All' && <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--color-cyan)' }} />}
            </button>
            {showFilter && (
              <div className="absolute right-0 top-10 z-30 rounded-lg overflow-hidden shadow-2xl"
                style={{ background: '#1a1a1e', border: '1px solid #27272B', minWidth: 130 }}>
                {FILTERS.map((f) => (
                  <button key={f} onClick={() => { setFilter(f); setShowFilter(false); }}
                    className="w-full text-left px-3 py-2 text-xs transition-all flex items-center gap-2"
                    style={{ color: filter === f ? 'var(--color-cyan)' : '#cbd5e1' }}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}>
                    {filter === f && <Check size={10} />}{f}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button className="btn-primary flex items-center gap-2" onClick={() => setShowAddModal(true)}>
            <Plus size={14} />Add Task
          </button>
        </>}
      />

      {/* Premium AI Task Architect panel */}
      <div className="px-8 pt-6">
        <div className="card relative overflow-hidden p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
          style={{ boxShadow: '0 0 0 1px #27272B', background: 'rgba(22, 22, 25, 0.4)' }}>
          <div className="absolute top-0 left-0 right-0 h-px"
            style={{ background: 'linear-gradient(90deg, transparent, var(--color-accent-purple), transparent)' }} />
          <div className="flex items-start gap-3 flex-1">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: 'color-mix(in srgb, var(--color-accent-purple) 12%, transparent)', color: 'var(--color-accent-purple)' }}>
              <Sparkles size={16} />
            </div>
            <div>
              <h4 className="text-xs font-semibold text-white">AI Task Architect</h4>
              <p className="text-[11px] text-[#64748b] mt-0.5 max-w-xl">Describe your project goal (e.g., "Implement JWT user authentication") to generate custom roadmap tasks across all columns.</p>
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

      <div className="flex-1 overflow-hidden p-8">
        <div className="grid grid-cols-3 gap-4 h-full">
          {filteredColumns.map((col) => (
            <div key={col.id} className="flex flex-col overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-3 rounded-t-xl"
                style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderBottom: 'none' }}>
                <div className="w-2.5 h-2.5 rounded-full" style={{ background: col.color }} />
                <span className="text-sm font-semibold text-white">{col.label}</span>
                <span className="ml-auto badge" style={{ background: `color-mix(in srgb, ${col.color} 15%, transparent)`, color: col.color }}>{col.tasks.length}</span>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2 rounded-b-xl"
                style={{ background: '#000000', border: '1px solid var(--color-border)', borderTop: `2px solid ${col.color}`, minHeight: 0 }}>
                {col.tasks.map((task) => (
                  <TaskCard key={task.id} task={task} fromCol={col.id} columns={columns}
                    onMove={moveTask} onDelete={deleteTask} />
                ))}
                {addingTo === col.id
                  ? <AddTaskForm colId={col.id} onAdd={addTask} onCancel={() => setAddingTo(null)} />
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
          ))}
        </div>
      </div>
    </div>
  );
}
