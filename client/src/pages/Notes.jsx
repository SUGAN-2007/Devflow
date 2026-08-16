import { useState, useEffect, useRef } from 'react';
import { Search, Plus, Tag, Clock, Bold, Italic, Code, Hash, Trash2, X, Sparkles, RefreshCw, MessageSquare, Mic, Pause } from 'lucide-react';
import TopBar from '../components/TopBar';
import { store } from '../store';

const tagColors = {
  architecture: '#4FC3F7', devops: '#FFAB40', react: '#61DBFB',
  performance: '#A5D6A7', api: '#CE93D8', backend: '#FFAB40',
  planning: '#EF9A9A', general: '#94a3b8',
};

function renderContent(content) {
  if (!content) return null;
  if (/<[a-z][\s\S]*>/i.test(content)) {
    return <div className="text-sm leading-relaxed space-y-1" style={{ color: '#94a3b8' }} dangerouslySetInnerHTML={{ __html: content }} />;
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
    return <p key={i} className="text-sm leading-relaxed" style={{ color: '#94a3b8' }} dangerouslySetInnerHTML={{ __html: boldified }} />;
  });
}

function markdownToHtml(md) {
  if (!md) return '';
  if (/<[a-z][\s\S]*>/i.test(md)) {
    return md;
  }
  let html = md;
  const lines = html.split('\n');
  const parsedLines = lines.map(line => {
    if (line.startsWith('# ')) {
      return `<h1 style="font-size: 1.25rem; font-weight: bold; color: white; margin-top: 8px; margin-bottom: 12px;">${line.slice(2)}</h1>`;
    }
    if (line.startsWith('## ')) {
      return `<h2 style="font-size: 1.1rem; font-weight: bold; color: #cbd5e1; margin-top: 6px; margin-bottom: 10px;">${line.slice(3)}</h2>`;
    }
    if (line.startsWith('- [x] ')) {
      return `<div style="display: flex; align-items: center; gap: 8px; margin-top: 4px; margin-bottom: 4px;"><input type="checkbox" checked disabled /> <span style="text-decoration: line-through; color: #475569;">${line.slice(6)}</span></div>`;
    }
    if (line.startsWith('- [ ] ')) {
      return `<div style="display: flex; align-items: center; gap: 8px; margin-top: 4px; margin-bottom: 4px;"><input type="checkbox" disabled /> <span>${line.slice(6)}</span></div>`;
    }
    if (line.startsWith('- ')) {
      return `<li style="margin-left: 16px; margin-top: 4px; margin-bottom: 4px;">${line.slice(2)}</li>`;
    }
    if (line.trim() === '') {
      return '<br/>';
    }
    return line;
  });
  html = parsedLines.join('\n');
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
  html = html.replace(/`(.*?)`/g, '<code style="background: #27272B; padding: 2px 6px; border-radius: 4px; font-family: monospace; color: #EF9A9A;">$1</code>');
  return html;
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
  const [editTags, setEditTags] = useState([]);
  const textareaRef = useRef(null);

  // AI states
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [isListeningPrompt, setIsListeningPrompt] = useState(false);
  const [isListeningChat, setIsListeningChat] = useState(false);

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

  const [chatOpen, setChatOpen] = useState(false);
  const [chatHistory, setChatHistory] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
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
    if (editorRef.current) {
      setEditContent(editorRef.current.innerHTML);
    }
  };

  const handleEditorInput = () => {
    if (editorRef.current) {
      setEditContent(editorRef.current.innerHTML);
    }
  };

  // Reset chat when active note changes (only if different note ID selected)
  useEffect(() => {
    setChatHistory([]);
    setChatInput('');
  }, [selected?.id]);

  // Sync editor contents on mount / change
  useEffect(() => {
    if (editing && editorRef.current) {
      editorRef.current.innerHTML = editContent;
    }
  }, [editing, selected?.id]);

  // Fetch initial notes
  useEffect(() => {
    store.apiGet('http://localhost:5000/api/notes', () => store.getNotes())
      .then((data) => {
        const mapped = data.map((n) => ({
          id: n.id,
          title: n.title,
          content: n.content,
          preview: n.preview || n.content.replace(/^#.*\n?/gm, '').replace(/\*\*/g, '').trim().slice(0, 80),
          tags: n.tags || ['general'],
          updatedAt: n.updated_at ? new Date(n.updated_at).toLocaleDateString() : 'recently',
        }));
        setNotes(mapped);
      });
  }, []);

  // Save changes locally whenever state changes
  useEffect(() => {
    if (notes.length > 0) {
      store.setNotes(notes);
    }
  }, [notes]);

  const filtered = notes.filter(
    (n) => n.title.toLowerCase().includes(search.toLowerCase()) || n.tags.some((t) => t.includes(search.toLowerCase()))
  );

  const addNote = async () => {
    const n = emptyNote();
    setNotes((prev) => [n, ...prev]);
    setSelected(n);
    setEditTitle(n.title);
    setEditContent(markdownToHtml(n.content));
    setEditTags(n.tags || ['general']);
    setEditing(true);

    try {
      await store.apiPost('http://localhost:5000/api/notes', n);
    } catch (err) {
      console.warn('Failed to create note in DB:', err.message);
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
    setNotes((prev) => prev.map((n) => n.id === selected.id ? updated : n));
    setSelected(updated);
    setEditing(false);

    try {
      await store.apiPut(`http://localhost:5000/api/notes/${selected.id}`, updated);
    } catch (err) {
      console.warn('Failed to update note in DB:', err.message);
    }
  };

  const deleteNote = async (id) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    if (selected?.id === id) setSelected(null);

    try {
      await store.apiDelete(`http://localhost:5000/api/notes/${id}`);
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

  // AI note generation
  const handleAiGenerate = async () => {
    if (!aiPrompt.trim()) return;
    try {
      setAiLoading(true);
      const result = await store.apiPost('http://localhost:5000/api/ai/generate-notes', { prompt: aiPrompt });
      
      const htmlContent = markdownToHtml(result.content || '');
      const newNote = {
        id: String(Date.now()),
        title: result.title || 'AI Note',
        content: htmlContent,
        preview: result.content ? result.content.replace(/^#.*\n?/gm, '').replace(/\*\*/g, '').trim().slice(0, 80) : 'Empty AI note',
        tags: result.tags || ['general'],
        updatedAt: 'just now',
      };

      try {
        await store.apiPost('http://localhost:5000/api/notes', newNote);
      } catch (dbErr) {
        console.warn('Failed to save AI note to DB:', dbErr.message);
      }

      setNotes((prev) => [newNote, ...prev]);
      setSelected(newNote);
      setEditTitle(newNote.title);
      setEditContent(htmlContent);
      setEditing(false);
      setAiPrompt('');
    } catch (err) {
      console.error('Failed to generate note via AI:', err);
      alert('Failed to generate note. Ensure your OpenRouter key is set.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSendChat = async () => {
    if (!chatInput.trim() || !selected) return;
    const userMsg = { role: 'user', content: chatInput.trim() };
    const nextHistory = [...chatHistory, userMsg];
    setChatHistory(nextHistory);
    setChatInput('');
    setChatLoading(true);

    try {
      const res = await store.apiPost('http://localhost:5000/api/ai/chat-note', {
        noteTitle: selected.title,
        noteContent: selected.content,
        messages: nextHistory,
      });

      const replyText = res.reply || 'No response.';
      setChatHistory([...nextHistory, { role: 'assistant', content: replyText }]);

      if (res.updatedContent !== undefined || res.updatedTitle !== undefined) {
        const htmlContent = res.updatedContent !== undefined ? markdownToHtml(res.updatedContent) : selected.content;
        const updated = {
          ...selected,
          title: res.updatedTitle || selected.title,
          content: htmlContent,
          preview: (res.updatedContent !== undefined ? res.updatedContent : selected.content)
            .replace(/<[^>]*>/g, '')
            .trim()
            .slice(0, 80) || 'Empty note',
          updatedAt: new Date().toLocaleDateString(),
        };

        setNotes((prev) => prev.map((n) => n.id === selected.id ? updated : n));
        setSelected(updated);

        if (editing) {
          setEditTitle(updated.title);
          setEditContent(htmlContent);
          if (editorRef.current) {
            editorRef.current.innerHTML = htmlContent;
          }
        }

        try {
          await store.apiPut(`http://localhost:5000/api/notes/${selected.id}`, updated);
        } catch (err) {
          console.warn('Failed to auto-update note in DB from AI chat:', err.message);
        }
      }
    } catch (err) {
      console.error('Failed to chat about note:', err);
      setChatHistory([...nextHistory, { role: 'assistant', content: 'Error: Failed to connect to AI server.' }]);
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#000000]">
      <TopBar title="Notes" subtitle="Your developer knowledge base"
        actions={<button className="btn-primary flex items-center gap-2" onClick={addNote}><Plus size={14} />New Note</button>}
      />
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar list */}
        <div className="w-72 flex flex-col flex-shrink-0 overflow-hidden" style={{ borderRight: '1px solid #27272B' }}>
          <div className="p-4 space-y-3" style={{ borderBottom: '1px solid #27272B' }}>
            <div className="relative">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#64748b' }} />
              <input className="input pl-8" placeholder="Search notes..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>

            {/* AI prompt generator input */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  className="input text-xs w-full pr-8"
                  placeholder={isListeningPrompt ? "Listening... Speak now!" : "Ask AI to write a note..."}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  disabled={aiLoading}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleAiGenerate(); }}
                  style={isListeningPrompt ? { borderColor: '#EF9A9A', boxShadow: '0 0 8px rgba(239,154,154,0.3)' } : {}}
                />
                <button
                  type="button"
                  onClick={() => handleVoiceType(setAiPrompt, setIsListeningPrompt, isListeningPrompt)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#CE93D8] transition-colors"
                  style={{ color: isListeningPrompt ? '#EF9A9A' : undefined }}
                  title={isListeningPrompt ? "Pause / Stop" : "Voice Typing"}
                >
                  {isListeningPrompt ? <Pause size={13} className="animate-pulse" /> : <Mic size={13} />}
                </button>
              </div>
              <button
                onClick={handleAiGenerate}
                disabled={aiLoading || !aiPrompt.trim()}
                className="btn-primary py-1 px-2.5 text-xs flex items-center justify-center flex-shrink-0"
                style={{ background: 'rgba(206,147,216,0.15)', color: '#CE93D8', border: '1px solid rgba(206,147,216,0.25)' }}
              >
                {aiLoading ? <RefreshCw size={11} className="animate-spin" /> : <Sparkles size={11} />}
              </button>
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

        {/* Editor/Viewer */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {!selected ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-6 p-8 max-w-xl mx-auto">
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ background: 'rgba(255,171,64,0.1)', border: '1px solid rgba(255,171,64,0.2)' }}>
                <Plus size={28} style={{ color: '#FFAB40' }} />
              </div>
              <div className="text-center">
                <p className="text-sm font-semibold text-white mb-1">No note selected</p>
                <p className="text-xs text-[#64748b]">Create a new note or select one from the list, or write with AI</p>
              </div>

              <div className="flex flex-col gap-3 w-full">
                <button className="btn-primary w-full flex items-center justify-center gap-2 py-2.5" onClick={addNote}>
                  <Plus size={14} /> New Note
                </button>

                <div className="flex items-center my-2">
                  <div className="flex-1 h-px bg-white/[0.06]" />
                  <span className="text-[10px] uppercase font-bold tracking-widest px-3 text-[#475569]">or generate with AI</span>
                  <div className="flex-1 h-px bg-white/[0.06]" />
                </div>

                <div className="flex gap-2 p-2 rounded-xl border w-full transition-all duration-200" style={{ borderColor: isListeningPrompt ? '#EF9A9A' : 'rgba(206,147,216,0.25)', background: '#161619', boxShadow: isListeningPrompt ? '0 0 8px rgba(239,154,154,0.3)' : 'none' }}>
                  <div className="relative flex-1 flex items-center">
                    <input
                      className="input border-none text-xs flex-1 bg-transparent px-2 pr-8"
                      placeholder={isListeningPrompt ? "Listening... Speak now!" : "Ask AI to write a note..."}
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      disabled={aiLoading}
                      onKeyDown={(e) => { if (e.key === 'Enter') handleAiGenerate(); }}
                    />
                    <button
                      type="button"
                      onClick={() => handleVoiceType(setAiPrompt, setIsListeningPrompt, isListeningPrompt)}
                      className="absolute right-2 text-[#64748b] hover:text-[#CE93D8] transition-colors"
                      style={{ color: isListeningPrompt ? '#EF9A9A' : undefined }}
                      title={isListeningPrompt ? "Pause / Stop" : "Voice Typing"}
                    >
                      {isListeningPrompt ? <Pause size={13} className="animate-pulse" /> : <Mic size={13} />}
                    </button>
                  </div>
                  <button
                    onClick={handleAiGenerate}
                    disabled={aiLoading || !aiPrompt.trim()}
                    className="btn-primary py-1.5 px-3.5 text-xs flex items-center gap-1.5"
                    style={{ background: 'rgba(206,147,216,0.15)', color: '#CE93D8', border: '1px solid rgba(206,147,216,0.25)' }}
                  >
                    {aiLoading ? <RefreshCw size={12} className="animate-spin" /> : <Sparkles size={12} />}
                    <span>AI Gen</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 justify-center mt-2">
                  {[
                    { label: 'React Hooks Guide', prompt: 'Write a comprehensive reference guide on React hooks with examples' },
                    { label: 'API Documentation Template', prompt: 'Create a clean, reusable Markdown template for documenting REST APIs' },
                    { label: 'System Design Diagram Plan', prompt: 'Outline a system architecture design note for a real-time chat application' }
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      onClick={() => setAiPrompt(preset.prompt)}
                      className="text-[10px] px-2.5 py-1 rounded-full border border-white/[0.05] bg-white/[0.02] hover:bg-white/[0.06] hover:border-white/[0.1] text-[#cbd5e1] transition-all"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex overflow-hidden">
              {/* Note Editor/Viewer */}
              <div className="flex-1 flex flex-col overflow-hidden">
                {/* Toolbar */}
                <div className="flex-items-center gap-1 px-6 py-3 flex flex-row" style={{ borderBottom: '1px solid #27272B' }}>
                  {editing && [{ icon: Bold, label: 'Bold', active: isBoldActive, action: () => { formatText('bold'); updateActiveStates(); } },
                    { icon: Italic, label: 'Italic', active: isItalicActive, action: () => { formatText('italic'); updateActiveStates(); } },
                    { icon: Code, label: 'Code', active: false, action: () => {
                      const sel = document.getSelection().toString();
                      formatText('insertHTML', `<code style="background: #27272B; padding: 2px 6px; border-radius: 4px; font-family: monospace; color: #EF9A9A;">${sel || 'code'}</code>`);
                    }},
                    { icon: Hash, label: 'Heading', active: false, action: () => {
                      const sel = document.getSelection().toString();
                      formatText('insertHTML', `<h1 style="font-size: 1.25rem; font-weight: bold; color: white; margin-top: 8px; margin-bottom: 12px;">${sel || 'Heading'}</h1>`);
                    }}].map(({ icon: Icon, label, active, action }) => (
                    <button key={label} title={label}
                      onClick={action}
                      className="w-7 h-7 flex items-center justify-center rounded transition-all"
                      style={{
                        color: '#cbd5e1',
                        background: active ? 'rgba(255, 255, 255, 0.15)' : 'transparent',
                        border: active ? '1px solid rgba(255, 255, 255, 0.1)' : 'none',
                        cursor: 'pointer'
                      }}>
                      <Icon size={13} />
                    </button>
                  ))}
                  <div className="flex-1" />
                  <div className="flex items-center gap-3">
                    <Tag size={12} style={{ color: '#64748b' }} />
                    {editing ? (
                      <>
                        {editTags.map((tag) => (
                          <button key={tag} onClick={() => setEditTags(prev => prev.filter(t => t !== tag))} className="text-[10px] px-2 py-0.5 rounded-full font-medium flex items-center gap-1 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30 transition-all cursor-pointer"
                            style={{ background: `${tagColors[tag] || '#4FC3F7'}15`, color: tagColors[tag] || '#4FC3F7', border: `1px solid ${tagColors[tag] || '#4FC3F7'}30` }}>
                            <span>#{tag}</span>
                            <span className="text-[9px] opacity-65">×</span>
                          </button>
                        ))}
                        <input
                          type="text"
                          placeholder="+ Add Tag..."
                          className="bg-transparent border border-white/[0.08] hover:border-white/20 rounded-full text-[10px] px-2 py-0.5 text-[#cbd5e1] outline-none w-20 transition-all focus:w-28 focus:border-white/30"
                          style={{ color: '#cbd5e1' }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              let val = e.target.value.trim().toLowerCase();
                              if (val.startsWith('#')) {
                                val = val.slice(1);
                              }
                              val = val.replace(/\s+/g, '-');
                              if (val && !editTags.includes(val)) {
                                setEditTags([...editTags, val]);
                              }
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
                    {!editing && (
                      <button onClick={() => setChatOpen(prev => !prev)} className={`btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5 ${chatOpen ? 'border-[#CE93D8] text-white' : ''}`}>
                        <MessageSquare size={12} className={chatOpen ? 'text-[#CE93D8]' : ''} />
                        <span>AI Chat</span>
                      </button>
                    )}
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

              {/* Collapsible Chat Panel on the side */}
              {chatOpen && (
                <div className="w-80 flex flex-col overflow-hidden bg-[#000000]" style={{ borderLeft: '1px solid #27272B' }}>
                  <div className="p-4 flex items-center justify-between border-b" style={{ borderColor: '#27272B' }}>
                    <div className="flex items-center gap-2">
                      <Sparkles size={14} className="text-[#CE93D8]" />
                      <span className="text-xs font-semibold text-white">AI Note Assistant</span>
                    </div>
                    <button onClick={() => setChatOpen(false)} className="text-[#64748b] hover:text-white transition-colors">
                      <X size={14} />
                    </button>
                  </div>

                  {/* Chat Message List */}
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {chatHistory.length === 0 && (
                      <div className="text-center py-8 text-[#64748b] text-[11px]">
                        <Sparkles size={16} className="mx-auto mb-2 text-[#CE93D8]/40" />
                        Ask questions or request edits/summaries for this note.
                      </div>
                    )}
                    {chatHistory.map((msg, i) => (
                      <div key={i} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                        <div className="text-[9px] text-[#64748b] mb-1 capitalize">{msg.role}</div>
                        <div className="text-xs p-2.5 rounded-xl max-w-[90%] break-words"
                          style={msg.role === 'user' 
                            ? { background: 'rgba(255,171,64,0.15)', color: '#fff', border: '1px solid rgba(255,171,64,0.25)' }
                            : { background: '#27272B', color: '#cbd5e1', border: '1px solid rgba(255,255,255,0.02)' }
                          }>
                          {msg.content}
                        </div>
                      </div>
                    ))}
                    {chatLoading && (
                      <div className="flex items-center gap-2 text-xs text-[#64748b]">
                        <RefreshCw size={11} className="animate-spin" />
                        <span>AI is thinking...</span>
                      </div>
                    )}
                  </div>

                  {/* Input Area */}
                  <div className="p-3 border-t" style={{ borderColor: '#27272B' }}>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <input
                          className="input text-xs w-full pr-8"
                          placeholder={isListeningChat ? "Listening... Speak now!" : "Ask AI about this note..."}
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          disabled={chatLoading}
                          onKeyDown={(e) => { if (e.key === 'Enter') handleSendChat(); }}
                          style={isListeningChat ? { borderColor: '#EF9A9A', boxShadow: '0 0 8px rgba(239,154,154,0.3)' } : {}}
                        />
                        <button
                          type="button"
                          onClick={() => handleVoiceType(setChatInput, setIsListeningChat, isListeningChat)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#FFAB40] transition-colors"
                          style={{ color: isListeningChat ? '#EF9A9A' : undefined }}
                          title={isListeningChat ? "Pause / Stop" : "Voice Typing"}
                        >
                          {isListeningChat ? <Pause size={13} className="animate-pulse" /> : <Mic size={13} />}
                        </button>
                      </div>
                      <button
                        onClick={handleSendChat}
                        disabled={chatLoading || !chatInput.trim()}
                        className="btn-primary py-1 px-3 text-xs flex items-center justify-center flex-shrink-0"
                      >
                        Send
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )
        }
      </div>
    </div>
  </div>
  );
}
