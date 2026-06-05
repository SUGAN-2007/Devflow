import { useState, useEffect } from 'react';
import { Plus, GripVertical, X, Check } from 'lucide-react';
import TopBar from '../components/TopBar';
import { store } from '../store';

const priorityConfig = {
  high: { color: '#EF9A9A', bg: 'rgba(239,154,154,0.1)', label: 'High' },
  medium: { color: '#FFAB40', bg: 'rgba(255,171,64,0.1)', label: 'Medium' },
  low: { color: '#A5D6A7', bg: 'rgba(165,214,167,0.1)', label: 'Low' },
};

const tagColors = {
  devops: '#FFAB40', docs: '#CE93D8', testing: '#4FC3F7', security: '#EF9A9A',
  backend: '#A5D6A7', auth: '#4FC3F7', design: '#CE93D8', frontend: '#4FC3F7',
  perf: '#FFAB40', bug: '#EF9A9A',
};

const avatarMap = { JD: '#4FC3F7', MC: '#CE93D8', AL: '#A5D6A7' };

const DEFAULT_COLUMNS = [
  { id: 'todo', label: 'To Do', color: '#94a3b8', tasks: [] },
  { id: 'in-progress', label: 'In Progress', color: '#4FC3F7', tasks: [] },
  { id: 'done', label: 'Done', color: '#A5D6A7', tasks: [] },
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
  const [showMenu, setShowMenu] = useState(false);
  return (
    <div className="card group transition-all duration-150 relative" style={{ padding: '14px', boxShadow: '0 2px 8px rgba(0,0,0,0.2)' }}>
      <div className="flex items-start gap-2 mb-3">
        <GripVertical size={12} className="flex-shrink-0 mt-0.5 cursor-grab" style={{ color: '#475569' }} />
        <p className="text-sm leading-snug flex-1" style={{ color: '#e2e8f0' }}>{task.title}</p>
        <button onClick={() => setShowMenu((v) => !v)} className="opacity-0 group-hover:opacity-100 transition-opacity text-xs w-5 h-5 flex items-center justify-center rounded"
          style={{ color: '#64748b' }}>⋯</button>
      </div>
      {showMenu && (
        <div className="absolute top-8 right-3 z-30 rounded-lg overflow-hidden shadow-2xl"
          style={{ background: '#1a1a1e', border: '1px solid #27272B', minWidth: 160 }}>
          {columns.filter((c) => c.id !== fromCol).map((c) => (
            <button key={c.id} onClick={() => { onMove(task.id, fromCol, c.id); setShowMenu(false); }}
              className="w-full text-left px-3 py-2 text-xs transition-all"
              style={{ color: '#cbd5e1' }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}>
              Move to <span style={{ color: c.color }}>{c.label}</span>
            </button>
          ))}
          <button onClick={() => { onDelete(task.id, fromCol); setShowMenu(false); }}
            className="w-full text-left px-3 py-2 text-xs transition-all"
            style={{ color: '#EF9A9A' }}
            onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(239,154,154,0.08)'}
            onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}>
            Delete task
          </button>
        </div>
      )}
      <div className="flex items-center gap-2 flex-wrap pl-5">
        <span className="badge" style={{ background: p.bg, color: p.color, border: `1px solid ${p.color}30` }}>{p.label}</span>
        {task.tags.map((tag) => (
          <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-full"
            style={{ background: `${tagColors[tag] || '#4FC3F7'}12`, color: tagColors[tag] || '#4FC3F7' }}>
            {tag}
          </span>
        ))}
        <div className="ml-auto w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0"
          style={{ background: avatarMap[task.assignee] || '#4FC3F7', color: '#0D0D0F' }} title={task.assignee}>
          {task.assignee}
        </div>
      </div>
    </div>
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
    <div className="rounded-lg p-3 space-y-2" style={{ background: '#161619', border: '1px solid #27272B' }}>
      <input className="input text-xs w-full" placeholder="Task title..." value={title} autoFocus
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') submit(); if (e.key === 'Escape') onCancel(); }} />
      <div className="flex items-center gap-2">
        <select className="input text-xs flex-1 py-1" value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <button onClick={submit} className="w-7 h-7 flex items-center justify-center rounded-lg"
          style={{ background: 'rgba(165,214,167,0.2)', color: '#A5D6A7' }}>
          <Check size={13} />
        </button>
        <button onClick={onCancel} className="w-7 h-7 flex items-center justify-center rounded-lg"
          style={{ color: '#64748b' }}>
          <X size={13} />
        </button>
      </div>
    </div>
  );
}

export default function Tasks() {
  const [columns, setColumns] = useState(() => buildColumns(store.getTasks()));
  const [addingTo, setAddingTo] = useState(null);
  const [filter, setFilter] = useState('All');
  const [showFilter, setShowFilter] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTask, setNewTask] = useState({ title: '', priority: 'medium', colId: 'todo' });

  // Persist to store whenever columns change
  useEffect(() => {
    store.setTasks(flattenColumns(columns));
  }, [columns]);

  const totalTasks = columns.reduce((s, c) => s + c.tasks.length, 0);
  const doneTasks = columns.find((c) => c.id === 'done')?.tasks.length ?? 0;

  const addTask = (colId, task) => {
    setColumns((prev) => prev.map((c) => c.id === colId ? { ...c, tasks: [...c.tasks, task] } : c));
    setAddingTo(null);
  };

  const moveTask = (taskId, fromId, toId) => {
    let moved;
    setColumns((prev) => {
      const next = prev.map((c) => {
        if (c.id === fromId) {
          moved = c.tasks.find((t) => t.id === taskId);
          return { ...c, tasks: c.tasks.filter((t) => t.id !== taskId) };
        }
        return c;
      });
      return next.map((c) => c.id === toId && moved ? { ...c, tasks: [...c.tasks, moved] } : c);
    });
  };

  const deleteTask = (taskId, colId) => {
    setColumns((prev) => prev.map((c) => c.id === colId ? { ...c, tasks: c.tasks.filter((t) => t.id !== taskId) } : c));
  };

  const addTaskFromModal = () => {
    if (!newTask.title.trim()) return;
    addTask(newTask.colId, { id: `t${Date.now()}`, title: newTask.title.trim(), priority: newTask.priority, tags: [], assignee: 'JD' });
    setNewTask({ title: '', priority: 'medium', colId: 'todo' });
    setShowAddModal(false);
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
              Filter {filter !== 'All' && <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#4FC3F7' }} />}
            </button>
            {showFilter && (
              <div className="absolute right-0 top-10 z-30 rounded-lg overflow-hidden shadow-2xl"
                style={{ background: '#1a1a1e', border: '1px solid #27272B', minWidth: 130 }}>
                {FILTERS.map((f) => (
                  <button key={f} onClick={() => { setFilter(f); setShowFilter(false); }}
                    className="w-full text-left px-3 py-2 text-xs transition-all flex items-center gap-2"
                    style={{ color: filter === f ? '#4FC3F7' : '#cbd5e1' }}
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

      {/* Add Task Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.6)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowAddModal(false); }}>
          <div className="rounded-2xl p-6 w-full max-w-md" style={{ background: '#161619', border: '1px solid #27272B', boxShadow: '0 24px 64px rgba(0,0,0,0.5)' }}>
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
                style={{ background: '#161619', border: '1px solid #27272B', borderBottom: 'none' }}>
                <div className="w-2.5 h-2.5 rounded-full" style={{ background: col.color }} />
                <span className="text-sm font-semibold text-white">{col.label}</span>
                <span className="ml-auto badge" style={{ background: `${col.color}15`, color: col.color }}>{col.tasks.length}</span>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2 rounded-b-xl"
                style={{ background: 'rgba(22,22,25,0.5)', border: '1px solid #27272B', borderTop: `2px solid ${col.color}`, minHeight: 0 }}>
                {col.tasks.map((task) => (
                  <TaskCard key={task.id} task={task} fromCol={col.id} columns={columns}
                    onMove={moveTask} onDelete={deleteTask} />
                ))}
                {addingTo === col.id
                  ? <AddTaskForm colId={col.id} onAdd={addTask} onCancel={() => setAddingTo(null)} />
                  : (
                    <button onClick={() => setAddingTo(col.id)}
                      className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs transition-all"
                      style={{ color: '#475569' }}
                      onMouseEnter={(e) => { e.currentTarget.style.color = col.color; e.currentTarget.style.background = `${col.color}08`; }}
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
