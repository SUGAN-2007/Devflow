import { useState, useEffect, useRef, useCallback } from 'react';
import { Search, Plus, Tag, Clock, Bold, Italic, Code, Hash, Trash2, X } from 'lucide-react';
import DOMPurify from 'dompurify';
import TopBar from '../components/TopBar';
import { store } from '../store';
import { useSWR, useUserId, getCacheKey, invalidateCache } from '../hooks/useSWR';
import SyncIndicator from '../components/SyncIndicator';

const tagColors = {
  architecture: '#4FC3F7', devops: '#FFAB40', react: '#61DBFB',
  performance: '#A5D6A7', api: '#CE93D8', backend: '#FFAB40',
  planning: '#EF9A9A', general: '#94a3b8',
};

function renderContent(content) {
  if (!content) return null;
  if (/<[a-z][\s\S]*>/i.test(content)) {
    const cleanHtml = DOMPurify.sanitize(content);
    return <div className="text-sm leading-relaxed space-y-1" style={{ color: '#94a3b8' }} dangerouslySetInnerHTML={{ __html: cleanHtml }} />;
  }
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
    const cleanBold = DOMPurify.sanitize(boldified);
    return <p key={i} className="text-sm leading-relaxed" style={{ color: '#94a3b8' }} dangerouslySetInnerHTML={{ __html: cleanBold }} />;
  });
}

function markdownToHtml(md) {
  if (!md) return '';
  if (/<[a-z][\s\S]*>/i.test(md)) return DOMPurify.sanitize(md);
  let html = md;
  const lines = html.split('\n');
  const parsedLines = lines.map(line => {
    if (line.startsWith('# ')) return `<h1 style="font-size: 1.25rem; font-weight: bold; color: white; margin-top: 8px; margin-bottom: 12px;">${line.slice(2)}</h1>`;
    if (line.startsWith('## ')) return `<h2 style="font-size: 1.1rem; font-weight: bold; color: #cbd5e1; margin-top: 6px; margin-bottom: 10px;">${line.slice(3)}</h2>`;
    if (line.startsWith('- [x] ')) return `<div style="display: flex; align-items: center; gap: 8px; margin-top: 4px; margin-bottom: 4px;"><input type="checkbox" checked disabled /> <span style="text-decoration: line-through; color: #475569;">${line.slice(6)}</span></div>`;
    if (line.startsWith('- [ ] ')) return `<div style="display: flex; align-items: center; gap: 8px; margin-top: 4px; margin-bottom: 4px;"><input type="checkbox" disabled /> <span>${line.slice(6)}</span></div>`;
    if (line.startsWith('- ')) return `<li style="margin-left: 16px; margin-top: 4px; margin-bottom: 4px;">${line.slice(2)}</li>`;
    if (line.trim() === '') return '<br/>';
    return line;
  });
  html = parsedLines.join('\n');
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
  html = html.replace(/`(.*?)`/g, '<code style="background: #27272B; padding: 2px 6px; border-radius: 4px; font-family: monospace; color: #EF9A9A;">$1</code>');
  return html;
}

export default function Notes() {
  const userId = useUserId();
  const cacheKey = getCacheKey(userId, 'notes');

  const fetchNotesList = useCallback(async () => {
    const data = await store.apiGet('/api/notes', () => store.getNotes());
    return (data || []).map((n) => ({
      id: n.id,
      title: n.title,
      content: n.content,
      preview: n.preview || (n.content || '').replace(/^#.*\n?/gm, '').replace(/\*\*/g, '').trim().slice(0, 80),
      tags: n.tags || ['general'],
      updatedAt: n.updated_at ? new Date(n.updated_at).toLocaleDateString() : 'recently',
    }));
  }, []);

  const { data: notesData, loading, updating, syncError, mutate } = useSWR(
    cacheKey,
    fetchNotesList,
    { ttl: 5 * 60 * 1000 } // 5 minutes
  );

  const notes = notesData || store.getNotes() || [];
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editTags, setEditTags] = useState([]);
  const [quickNote, setQuickNote] = useState('');

  const editorRef = useRef(null);
  const [isBoldActive, setIsBoldActive] = useState(false);
  const [isItalicActive, setIsItalicActive] = useState(false);

  const updateActiveStates = () => {
    setIsBoldActive(document.queryCommandState('bold'));
    setIsItalicActive(document.queryCommandState('italic'));
  };

  const formatText = (command, value = null) => {
    if (!editing) return;
    document.execCommand(command, false, value);
    if (editorRef.current) setEditContent(editorRef.current.innerHTML);
  };

  const handleEditorInput = () => {
    if (editorRef.current) setEditContent(editorRef.current.innerHTML);
  };

  useEffect(() => {
    if (editing && editorRef.current) {
      editorRef.current.innerHTML = editContent;
    }
  }, [editing, selected?.id]);

  useEffect(() => {
    if (notes.length > 0) store.setNotes(notes);
  }, [notes]);

  const filtered = notes.filter(
    (n) => n.title.toLowerCase().includes(search.toLowerCase()) || n.tags.some((t) => t.includes(search.toLowerCase()))
  );

  // "New Note" shows the empty-state jot panel
  const showNewNotePanel = () => {
    setSelected(null);
    setEditing(false);
    setQuickNote('');
  };

  // Save typed text directly as a note (no AI)
  const handleQuickNote = async () => {
    const text = quickNote.trim();
    if (!text) return;

    const now = new Date();
    const dateStr = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const timeStr = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

    const firstSentence = text.split(/[.!?\n]/)[0].trim();
    const autoTitle = firstSentence.length > 0
      ? (firstSentence.length > 50 ? firstSentence.slice(0, 50) + '...' : firstSentence)
      : 'Quick Note';

    const content = `# ${autoTitle}\n\n${text}\n\n---\n_${dateStr} at ${timeStr}_`;
    const htmlContent = markdownToHtml(content);

    const n = {
      id: String(Date.now()),
      title: autoTitle,
      content: htmlContent,
      preview: text.slice(0, 80),
      tags: ['general'],
      updatedAt: now.toLocaleDateString(),
    };

    const nextNotes = [n, ...notes];
    mutate(nextNotes);
    store.setNotes(nextNotes);
    invalidateCache('notes', userId);

    setSelected(n);
    setEditTitle(n.title);
    setEditContent(htmlContent);
    setEditTags(n.tags);
    setEditing(false);
    setQuickNote('');

    try {
      await store.apiPost('/api/notes', n);
    } catch (err) {
      console.warn('Failed to save note to DB:', err.message);
    }
  };

  const saveNote = async () => {
    if (!selected) return;
    const updated = {
      ...selected,
      title: editTitle || 'Untitled Note',
      content: editContent,
      tags: editTags.length > 0 ? editTags : ['general'],
      preview: editContent.replace(/<[^>]*>/g, '').trim().slice(0, 80) || 'Empty note',
      updatedAt: new Date().toLocaleDateString(),
    };

    const nextNotes = notes.map((n) => (n.id === selected.id ? updated : n));
    mutate(nextNotes);
    store.setNotes(nextNotes);
    invalidateCache('notes', userId);

    setSelected(updated);
    setEditing(false);

    try {
      await store.apiPut(`/api/notes/${selected.id}`, updated);
    } catch (err) {
      console.warn('Failed to update note in DB:', err.message);
    }
  };

  const deleteNote = async (id) => {
    const nextNotes = notes.filter((n) => n.id !== id);
    mutate(nextNotes);
    store.setNotes(nextNotes);
    invalidateCache('notes', userId);

    if (selected?.id === id) setSelected(null);

    try {
      await store.apiDelete(`/api/notes/${id}`);
    } catch (err) {
      console.warn('Failed to delete note from DB:', err.message);
    }
  };

  const startEdit = () => {
    if (!selected) return;
    setEditTitle(selected.title);
    setEditContent(markdownToHtml(selected.content));
    setEditTags(selected.tags || ['general']);
    setEditing(true);
  };

  return (
    <div className="flex flex-col h-full bg-[#000000]">
      <SyncIndicator updating={updating} syncError={syncError} />
      <TopBar title="Notes" subtitle="Your personal note taker"
        actions={<button className="btn-primary flex items-center gap-2" onClick={showNewNotePanel}><Plus size={14} />New Note</button>}
      />
      <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
        {/* Sidebar */}
        <div className={`w-full md:w-72 flex flex-col flex-shrink-0 overflow-hidden ${selected ? 'hidden md:flex' : 'flex'}`} style={{ borderRight: '1px solid #27272B', borderBottom: '1px solid #27272B' }}>
          <div className="p-3 sm:p-4" style={{ borderBottom: '1px solid #27272B' }}>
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
              <div key={note.id} onClick={() => { setSelected(note); setEditing(false); }}
                className="w-full text-left p-3 rounded-lg transition-all duration-150 group cursor-pointer"
                style={selected?.id === note.id
                  ? { background: 'rgba(255,171,64,0.08)', border: '1px solid rgba(255,171,64,0.2)' }
                  : { border: '1px solid transparent' }}>
                <div className="flex items-center gap-1">
                  <p className="text-sm font-medium truncate flex-1 mb-1"
                    style={{ color: selected?.id === note.id ? '#FFAB40' : '#e2e8f0' }}>{note.title}</p>
                  <button onClick={(e) => { e.stopPropagation(); deleteNote(note.id); }}
                    className="opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                    style={{ color: '#EF9A9A', background: 'none', border: 'none', padding: 0 }}>
                    <Trash2 size={11} />
                  </button>
                </div>
                <p className="text-xs truncate mb-2" style={{ color: '#475569' }}>{note.preview}</p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {note.tags.map((tag) => (
                    <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-full"
                       style={{ background: `color-mix(in srgb, ${tagColors[tag] || '#4FC3F7'} 15%, transparent)`, color: tagColors[tag] || '#4FC3F7' }}>
                      #{tag}
                    </span>
                  ))}
                  <span className="text-[10px] ml-auto flex items-center gap-0.5" style={{ color: '#475569' }}>
                    <Clock size={9} />{note.updatedAt}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Main area */}
        <div className={`flex-1 flex flex-col overflow-hidden ${!selected ? 'hidden md:flex' : 'flex'}`}>
          {!selected ? (
            /* ── Empty / jot panel ── */
            <div className="flex-1 flex flex-col items-center justify-center gap-6 p-4 sm:p-8 max-w-xl mx-auto w-full">
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ background: 'rgba(255,171,64,0.1)', border: '1px solid rgba(255,171,64,0.2)' }}>
                <Plus size={28} style={{ color: '#FFAB40' }} />
              </div>
              <div className="text-center">
                <p className="text-sm font-semibold text-white mb-1">No note selected</p>
                <p className="text-xs text-[#64748b]">Jot something down and it will be saved as a note</p>
              </div>

              <div className="flex flex-col gap-2 w-full">
                <textarea
                  className="input text-sm w-full resize-none"
                  rows={5}
                  placeholder="e.g. Today I wrote a letter to mam..."
                  value={quickNote}
                  onChange={(e) => setQuickNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      handleQuickNote();
                    }
                  }}
                  style={{ background: '#161619', borderColor: 'rgba(255,171,64,0.2)', color: '#e2e8f0', lineHeight: '1.7' }}
                  autoFocus
                />
                <button
                  onClick={handleQuickNote}
                  disabled={!quickNote.trim()}
                  className="btn-primary w-full py-2.5 text-sm flex items-center justify-center gap-2"
                  style={!quickNote.trim() ? { opacity: 0.35, cursor: 'not-allowed' } : {}}
                >
                  <Plus size={13} /> Save Note
                  <span className="text-[10px] opacity-50 ml-1">(Ctrl+Enter)</span>
                </button>
              </div>
            </div>
          ) : (
            /* ── Note editor/viewer ── */
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* Toolbar */}
              <div className="flex flex-wrap items-center gap-1.5 px-4 sm:px-6 py-2.5 sm:py-3" style={{ borderBottom: '1px solid #27272B' }}>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="md:hidden text-xs text-[#94a3b8] hover:text-white mr-1.5 flex items-center gap-1 font-semibold px-2 py-1 rounded bg-white/[0.05]"
                >
                  ← All
                </button>
                {editing && [
                  { icon: Bold,   label: 'Bold',    active: isBoldActive,   action: () => { formatText('bold');   updateActiveStates(); } },
                  { icon: Italic, label: 'Italic',  active: isItalicActive, action: () => { formatText('italic'); updateActiveStates(); } },
                  { icon: Code,   label: 'Code',    active: false, action: () => {
                    const sel = document.getSelection().toString();
                    formatText('insertHTML', `<code style="background:#27272B;padding:2px 6px;border-radius:4px;font-family:monospace;color:#EF9A9A;">${sel || 'code'}</code>`);
                  }},
                  { icon: Hash,   label: 'Heading', active: false, action: () => {
                    const sel = document.getSelection().toString();
                    formatText('insertHTML', `<h1 style="font-size:1.25rem;font-weight:bold;color:white;margin-top:8px;margin-bottom:12px;">${sel || 'Heading'}</h1>`);
                  }},
                ].map(({ icon: Icon, label, active, action }) => (
                  <button key={label} title={label} onClick={action}
                    className="w-7 h-7 flex items-center justify-center rounded transition-all"
                    style={{ color: '#cbd5e1', background: active ? 'rgba(255,255,255,0.15)' : 'transparent', border: active ? '1px solid rgba(255,255,255,0.1)' : 'none', cursor: 'pointer' }}>
                    <Icon size={13} />
                  </button>
                ))}

                <div className="flex-1" />

                <div className="flex items-center gap-3">
                  <Tag size={12} style={{ color: '#64748b' }} />
                  {editing ? (
                    <>
                      {editTags.map((tag) => (
                        <button key={tag} onClick={() => setEditTags(prev => prev.filter(t => t !== tag))}
                          className="text-[10px] px-2 py-0.5 rounded-full font-medium flex items-center gap-1 hover:bg-red-500/10 hover:text-red-400 transition-all cursor-pointer"
                          style={{ background: `${tagColors[tag] || '#4FC3F7'}15`, color: tagColors[tag] || '#4FC3F7', border: `1px solid ${tagColors[tag] || '#4FC3F7'}30` }}>
                          <span>#{tag}</span>
                          <span className="text-[9px] opacity-65">×</span>
                        </button>
                      ))}
                      <input type="text" placeholder="+ Add Tag..."
                        className="bg-transparent border border-white/[0.08] hover:border-white/20 rounded-full text-[10px] px-2 py-0.5 text-[#cbd5e1] outline-none w-20 transition-all focus:w-28 focus:border-white/30"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            let val = e.target.value.trim().toLowerCase();
                            if (val.startsWith('#')) val = val.slice(1);
                            val = val.replace(/\s+/g, '-');
                            if (val && !editTags.includes(val)) setEditTags([...editTags, val]);
                            e.target.value = '';
                          }
                        }}
                      />
                    </>
                  ) : (
                    selected.tags.map((tag) => (
                      <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full font-medium"
                        style={{ background: `${tagColors[tag] || '#4FC3F7'}15`, color: tagColors[tag] || '#4FC3F7', border: `1px solid ${tagColors[tag] || '#4FC3F7'}30` }}>
                        #{tag}
                      </span>
                    ))
                  )}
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
                      <div
                        ref={editorRef}
                        contentEditable
                        className="w-full bg-transparent outline-none resize-none text-sm leading-relaxed min-h-[400px]"
                        style={{ color: '#94a3b8', fontFamily: 'inherit' }}
                        onInput={handleEditorInput}
                        onKeyUp={updateActiveStates}
                        onMouseUp={updateActiveStates}
                        onClick={updateActiveStates}
                        placeholder="Start typing your note here..."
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
