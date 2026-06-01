import { useState } from 'react';
import { Search, Plus, Tag, Clock, Bold, Italic, Code, Hash, Trash2, X } from 'lucide-react';
import TopBar from '../components/TopBar';

const tagColors = {
  architecture: '#4FC3F7', devops: '#FFAB40', react: '#61DBFB',
  performance: '#A5D6A7', api: '#CE93D8', backend: '#FFAB40',
  planning: '#EF9A9A', general: '#94a3b8',
};

function renderContent(content) {
  const lines = content.split('\n');
  return lines.map((line, i) => {
    if (line.startsWith('# ')) return <h1 key={i} className="text-xl font-bold text-white mt-2 mb-3">{line.slice(2)}</h1>;
    if (line.startsWith('## ')) return <h2 key={i} className="text-base font-semibold mt-4 mb-2" style={{ color: '#e2e8f0' }}>{line.slice(3)}</h2>;
    if (line.startsWith('- [x] ')) return (
      <div key={i} className="flex items-center gap-2 py-1">
        <div className="w-4 h-4 rounded flex items-center justify-center flex-shrink-0" style={{ background: '#A5D6A7' }}>
          <svg width="10" height="8" viewBox="0 0 10 8" fill="none"><path d="M1 4l3 3 5-6" stroke="#0D0D0F" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
        <span className="text-sm line-through" style={{ color: '#475569' }}>{line.slice(6)}</span>
      </div>
    );
    if (line.startsWith('- [ ] ')) return (
      <div key={i} className="flex items-center gap-2 py-1">
        <div className="w-4 h-4 rounded border flex-shrink-0" style={{ borderColor: '#27272B' }} />
        <span className="text-sm" style={{ color: '#cbd5e1' }}>{line.slice(6)}</span>
      </div>
    );
    if (line.startsWith('- ')) return <li key={i} className="text-sm ml-4 py-0.5 list-disc" style={{ color: '#94a3b8' }}>{line.slice(2)}</li>;
    if (line.trim() === '') return <div key={i} className="h-2" />;
    const boldified = line.replace(/\*\*(.*?)\*\*/g, '<strong class="text-white font-semibold">$1</strong>');
    return <p key={i} className="text-sm leading-relaxed" style={{ color: '#94a3b8' }} dangerouslySetInnerHTML={{ __html: boldified }} />;
  });
}

const emptyNote = () => ({
  id: String(Date.now()),
  title: 'Untitled Note',
  preview: 'Start writing...',
  content: '# Untitled Note\n\nStart writing your note here...',
  tags: ['general'],
  updatedAt: 'just now',
});

export default function Notes() {
  const [notes, setNotes] = useState([]);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState('');
  const [editTitle, setEditTitle] = useState('');

  const filtered = notes.filter(
    (n) => n.title.toLowerCase().includes(search.toLowerCase()) || n.tags.some((t) => t.includes(search.toLowerCase()))
  );

  const addNote = () => {
    const n = emptyNote();
    setNotes((prev) => [n, ...prev]);
    setSelected(n);
    setEditTitle(n.title);
    setEditContent(n.content);
    setEditing(true);
  };

  const saveNote = () => {
    if (!selected) return;
    const updated = {
      ...selected,
      title: editTitle || 'Untitled Note',
      content: editContent,
      preview: editContent.replace(/^#.*\n?/gm, '').replace(/\*\*/g, '').trim().slice(0, 80) || 'Empty note',
      updatedAt: 'just now',
    };
    setNotes((prev) => prev.map((n) => n.id === selected.id ? updated : n));
    setSelected(updated);
    setEditing(false);
  };

  const deleteNote = (id) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    if (selected?.id === id) setSelected(null);
  };

  const startEdit = () => {
    if (!selected) return;
    setEditTitle(selected.title);
    setEditContent(selected.content);
    setEditing(true);
  };

  return (
    <div className="flex flex-col h-full">
      <TopBar title="Notes" subtitle="Your developer knowledge base"
        actions={<button className="btn-primary flex items-center gap-2" onClick={addNote}><Plus size={14} />New Note</button>}
      />
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar list */}
        <div className="w-72 flex flex-col flex-shrink-0 overflow-hidden" style={{ borderRight: '1px solid #27272B' }}>
          <div className="p-4" style={{ borderBottom: '1px solid #27272B' }}>
            <div className="relative">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#64748b' }} />
              <input className="input pl-8" placeholder="Search notes..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-1">
            {filtered.length === 0 && (
              <div className="flex flex-col items-center justify-center h-40 gap-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'rgba(255,171,64,0.1)' }}>
                  <Plus size={18} style={{ color: '#FFAB40' }} />
                </div>
                <p className="text-xs text-center" style={{ color: '#475569' }}>No notes yet.<br />Click "New Note" to start.</p>
              </div>
            )}
            {filtered.map((note) => (
              <button key={note.id} onClick={() => { setSelected(note); setEditing(false); }}
                className="w-full text-left p-3 rounded-lg transition-all duration-150 group"
                style={selected?.id === note.id
                  ? { background: 'rgba(255,171,64,0.08)', border: '1px solid rgba(255,171,64,0.2)' }
                  : { border: '1px solid transparent' }}>
                <div className="flex items-center gap-1">
                  <p className="text-sm font-medium truncate flex-1 mb-1"
                    style={{ color: selected?.id === note.id ? '#FFAB40' : '#e2e8f0' }}>{note.title}</p>
                  <button onClick={(e) => { e.stopPropagation(); deleteNote(note.id); }}
                    className="opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                    style={{ color: '#EF9A9A' }}>
                    <Trash2 size={11} />
                  </button>
                </div>
                <p className="text-xs truncate mb-2" style={{ color: '#475569' }}>{note.preview}</p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {note.tags.map((tag) => (
                    <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-full"
                      style={{ background: `${tagColors[tag] || '#4FC3F7'}15`, color: tagColors[tag] || '#4FC3F7' }}>
                      #{tag}
                    </span>
                  ))}
                  <span className="text-[10px] ml-auto flex items-center gap-0.5" style={{ color: '#475569' }}>
                    <Clock size={9} />{note.updatedAt}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Editor/Viewer */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {!selected ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-4">
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ background: 'rgba(255,171,64,0.1)', border: '1px solid rgba(255,171,64,0.2)' }}>
                <Plus size={28} style={{ color: '#FFAB40' }} />
              </div>
              <div className="text-center">
                <p className="text-sm font-semibold text-white mb-1">No note selected</p>
                <p className="text-xs" style={{ color: '#475569' }}>Create a new note or select one from the list</p>
              </div>
              <button className="btn-primary flex items-center gap-2" onClick={addNote}><Plus size={14} />New Note</button>
            </div>
          ) : (
            <>
              {/* Toolbar */}
              <div className="flex items-center gap-1 px-6 py-3" style={{ borderBottom: '1px solid #27272B' }}>
                {[{ icon: Bold, label: 'Bold' }, { icon: Italic, label: 'Italic' }, { icon: Code, label: 'Code' }, { icon: Hash, label: 'Heading' }].map(({ icon: Icon, label }) => (
                  <button key={label} title={label}
                    className="w-7 h-7 flex items-center justify-center rounded transition-all"
                    style={{ color: editing ? '#cbd5e1' : '#475569' }}
                    disabled={!editing}>
                    <Icon size={13} />
                  </button>
                ))}
                <div className="flex-1" />
                <div className="flex items-center gap-3">
                  <Tag size={12} style={{ color: '#64748b' }} />
                  {selected.tags.map((tag) => (
                    <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full font-medium"
                      style={{ background: `${tagColors[tag] || '#4FC3F7'}15`, color: tagColors[tag] || '#4FC3F7', border: `1px solid ${tagColors[tag] || '#4FC3F7'}30` }}>
                      #{tag}
                    </span>
                  ))}
                  <span className="text-xs flex items-center gap-1" style={{ color: '#475569' }}>
                    <Clock size={11} />Updated {selected.updatedAt}
                  </span>
                  {editing ? (
                    <>
                      <button onClick={saveNote} className="btn-primary text-xs py-1.5 px-3">Save</button>
                      <button onClick={() => setEditing(false)} className="btn-secondary text-xs py-1.5 px-3"><X size={12} /></button>
                    </>
                  ) : (
                    <button onClick={startEdit} className="btn-secondary text-xs py-1.5 px-3">Edit</button>
                  )}
                </div>
              </div>

              {/* Content */}
              <div className="flex-1 overflow-y-auto px-10 py-8">
                <div className="max-w-2xl">
                  {editing ? (
                    <>
                      <input
                        className="text-2xl font-bold text-white bg-transparent border-none outline-none w-full mb-4"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="Note title..."
                      />
                      <textarea
                        className="w-full bg-transparent outline-none resize-none text-sm leading-relaxed"
                        style={{ color: '#94a3b8', minHeight: 400, fontFamily: 'inherit' }}
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        placeholder="Write in markdown... (# Heading, **bold**, - list)"
                      />
                    </>
                  ) : (
                    <>
                      <h1 className="text-2xl font-bold text-white mb-6">{selected.title}</h1>
                      <div className="leading-relaxed space-y-1">{renderContent(selected.content)}</div>
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
