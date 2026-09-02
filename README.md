# Gitlytics

**Gitlytics** is an all-in-one developer productivity dashboard that combines GitHub analytics with personal productivity tools — tasks, notes, habits, calendar, and AI-powered insights — in a single, beautifully designed workspace.

---

## ✨ Features

### 📊 Dashboard
- Live GitHub activity feed (commits, PRs, starred repos, issues)
- Today's commit count, open PRs, total repos and followers
- 16-week GitHub-style commit heatmap (black & white intensity)
- Quick-add tasks inline from the dashboard
- AI-generated productivity insight card powered by OpenRouter

### 🐙 GitHub Analytics
- Connected repository list with language, stars, and last-updated
- Per-repo commit history (30 most recent commits)
- Detailed commit heatmap across all repos
- Full GitHub event activity feed

### ✅ Tasks (Kanban Board)
- Kanban board with **Todo / In Progress / Done** columns (default view)
- "By Date" grouped list view toggle
- Drag-free card creation with priority (high / medium / low) and tags
- AI Task Architect — describe a goal in natural language and generate a full Kanban board automatically
- Email notification on task creation (via Brevo)
- Persistent sync to Supabase

### 📝 Notes
- Rich markdown notes with title, content, and tags
- AI note generation — describe what you want and the AI writes a structured note
- AI chat assistant per note — chat to update, expand, or query a note in real time
- Filter by tags, search by title
- Persistent sync to Supabase

### 📅 Calendar
- Monthly calendar view with event creation
- AI event & task scheduling — type in natural language (e.g. "team meeting tomorrow at 3pm") and events are created automatically
- Email notification for calendar events

### 💪 Habit Tracker
- 20+ pre-built habit icons (sleep, hydration, exercise, reading, coding, etc.)
- Custom habits with emoji-icon mapping
- Daily streak tracking and completion rings
- Weekly/monthly analytics view with bar charts
- Flame streak counter

### 🤖 AI Summary
- Detailed AI-generated daily productivity report
- Trend indicators (up / down / flat) for commits, tasks, and habits
- 14-day commit trend line
- RAG-enhanced: summaries are grounded in your actual notes, tasks, and commit history via pgvector semantic search
- Powered by OpenRouter (free models available)

### ⚙️ Settings
- **Profile**: GitHub username, avatar, bio synced from GitHub OAuth
- **Appearance**: Dark/light mode, 8 accent colour presets (Linear, Cyan, Green, Orange, Pink, Purple, White, Mix gradient), font size, reduce motion
- **AI & OpenRouter Key**: Paste your own OpenRouter API key; validated live against the API
- **Email Notifications**: Master toggle + per-feature toggles (tasks, calendar events) via Brevo

---

## 🧠 RAG — AI Memory

Gitlytics silently indexes your notes, tasks, and commits into a **pgvector** semantic store. When you generate an AI summary, the model is automatically grounded with your real history — making insights specific to your actual work, not just generic advice.

- Embeddings via `BAAI/bge-large-en-v1.5` (OpenRouter)
- Cosine similarity search (HNSW index)
- Fully automatic — no UI interaction needed
- Graceful degradation — works without a key configured

---

## 🛠 Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19 + Vite 8 |
| Styling | TailwindCSS v4 + Vanilla CSS |
| Icons | Lucide React |
| Backend | Express.js v5 (ES modules) |
| Auth | Supabase GitHub OAuth |
| Database | Supabase (PostgreSQL) |
| Vector Search | pgvector (HNSW index) |
| AI / LLM | OpenRouter API |
| Email | Brevo (REST API) |
| HTTP | Native `fetch` (no axios on server) |

---

## 📁 Project Structure

```
Gitlytics/
├── client/                         # React + Vite frontend
│   └── src/
│       ├── pages/
│       │   ├── Dashboard.jsx       # GitHub stats + heatmap + activity
│       │   ├── GitHub.jsx          # Repo list + commit history
│       │   ├── Tasks.jsx           # Kanban board + AI architect
│       │   ├── Notes.jsx           # Markdown notes + AI chat
│       │   ├── HabitTracker.jsx    # Habit streaks + analytics
│       │   ├── Calendar.jsx        # Events + AI scheduling
│       │   ├── AISummary.jsx       # AI daily report + trends
│       │   ├── Settings.jsx        # Theme, AI key, notifications
│       │   ├── Login.jsx           # GitHub OAuth login
│       │   └── AuthCallback.jsx    # OAuth redirect handler
│       ├── components/
│       │   ├── Sidebar.jsx
│       │   ├── Layout.jsx
│       │   ├── TopBar.jsx
│       │   ├── OpenRouterKeyModal.jsx
│       │   └── ErrorBoundary.jsx
│       ├── App.jsx                 # Router + auth guard + theme init
│       ├── store.js                # Lightweight client-side store
│       ├── supabase.js             # Supabase client (anon key)
│       └── config.js               # API base URL
│
├── server/                         # Express.js API
│   ├── routes/
│   │   ├── auth.js                 # Auth helper
│   │   ├── github.js               # GitHub REST API proxy
│   │   ├── notes.js                # CRUD + RAG auto-index
│   │   ├── tasks.js                # CRUD + email + RAG auto-index
│   │   ├── habits.js               # Habit CRUD
│   │   ├── ai.js                   # LLM routes (summary, notes, tasks, events, chat)
│   │   ├── calendar.js             # Calendar events + email
│   │   ├── settings.js             # User settings CRUD
│   │   └── email.js                # Email trigger endpoints
│   ├── services/
│   │   ├── emailService.js         # Brevo REST API wrapper
│   │   ├── embeddingService.js     # OpenRouter embedding API
│   │   ├── ragIngestionService.js  # Chunk + upsert to pgvector
│   │   └── ragRetrievalService.js  # Cosine similarity search
│   ├── middleware/
│   │   └── authMiddleware.js       # Supabase JWT verification
│   ├── supabase.js                 # Supabase admin client (service role)
│   └── server.js                   # Express app entry point
│
└── supabase/
    └── functions/                  # Supabase Edge Functions (optional)
```

---

## 🚀 Installation

### Prerequisites
- Node.js 18+
- A [Supabase](https://supabase.com) project
- A [GitHub OAuth App](https://github.com/settings/developers) (for login)
- An [OpenRouter](https://openrouter.ai) API key (free tier works)
- A [Brevo](https://brevo.com) account for email (optional)

---

### 1. Clone the repo

```bash
git clone https://github.com/your-username/gitlytics.git
cd gitlytics
```

### 2. Configure Supabase

In your Supabase project:

1. **Enable GitHub OAuth** under Authentication → Providers → GitHub  
   Set the callback URL to: `http://localhost:5173/auth/callback`

2. **Run the database migrations** in the Supabase SQL Editor:

```sql
-- Notes table
CREATE TABLE IF NOT EXISTS notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT,
  preview TEXT,
  tags TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users own their notes" ON notes FOR ALL USING (auth.uid() = user_id);

-- Tasks table
CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  priority TEXT DEFAULT 'medium',
  col_id TEXT DEFAULT 'todo',
  tags TEXT[] DEFAULT '{}',
  assignee TEXT DEFAULT 'JD',
  due_date DATE,
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users own their tasks" ON tasks FOR ALL USING (auth.uid() = user_id);

-- Settings table
CREATE TABLE IF NOT EXISTS settings (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  theme TEXT DEFAULT 'dark',
  accent TEXT DEFAULT '#FFFFFF',
  font_size TEXT DEFAULT 'medium',
  reduce_motion BOOLEAN DEFAULT false,
  openrouter_api_key TEXT,
  ai_summary TEXT,
  email_notifications JSONB DEFAULT '{}'
);
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users own their settings" ON settings FOR ALL USING (auth.uid() = user_id);

-- Habits table (adapt as needed for your schema)
CREATE TABLE IF NOT EXISTS habits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  emoji TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE habits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users own their habits" ON habits FOR ALL USING (auth.uid() = user_id);
```

3. **Run the RAG / pgvector migration** (for AI memory):

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS git_knowledge_embeddings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_type VARCHAR(50) NOT NULL,
  source_id VARCHAR(255) NOT NULL,
  repo_name VARCHAR(255),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  embedding VECTOR(1536),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT uq_user_source UNIQUE (user_id, source_type, source_id)
);

CREATE INDEX IF NOT EXISTS git_embeddings_hnsw_idx
  ON git_knowledge_embeddings USING hnsw (embedding vector_cosine_ops);

ALTER TABLE git_knowledge_embeddings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users access own embeddings only"
  ON git_knowledge_embeddings FOR ALL USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION match_git_knowledge (
  query_embedding    VECTOR(1536),
  match_threshold    FLOAT   DEFAULT 0.65,
  match_count        INT     DEFAULT 5,
  filter_user_id     UUID    DEFAULT NULL,
  filter_repo        VARCHAR DEFAULT NULL,
  filter_source_type VARCHAR DEFAULT NULL
)
RETURNS TABLE (
  id UUID, source_type VARCHAR(50), source_id VARCHAR(255),
  repo_name VARCHAR(255), title TEXT, content TEXT, metadata JSONB, similarity FLOAT
)
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  RETURN QUERY
  SELECT g.id, g.source_type, g.source_id, g.repo_name,
         g.title, g.content, g.metadata,
         1 - (g.embedding <=> query_embedding) AS similarity
  FROM git_knowledge_embeddings g
  WHERE (filter_user_id IS NULL OR g.user_id = filter_user_id)
    AND (filter_repo IS NULL OR g.repo_name = filter_repo)
    AND (filter_source_type IS NULL OR g.source_type = filter_source_type)
    AND (1 - (g.embedding <=> query_embedding)) > match_threshold
  ORDER BY g.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
```

---

### 3. Configure the server

```bash
cd server
cp .env.example .env
npm install
```

Edit `server/.env`:

```env
PORT=5000
CLIENT_ORIGIN=http://localhost:5173

# Supabase
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# Optional: Global fallback AI key (users can also set their own in Settings)
OPENROUTER_API_KEY=your_openrouter_key

# Optional: Email (Brevo)
BREVO_API=your_brevo_api_key
BREVO_SENDER_MAIL=noreply@yourdomain.com
BREVO_SENDER_NAME=Gitlytics

# Optional: RAG tuning
EMBEDDING_MODEL=BAAI/bge-large-en-v1.5
RAG_MATCH_THRESHOLD=0.65
RAG_MATCH_COUNT=5
```

---

### 4. Configure the client

```bash
cd client
cp .env.example .env
npm install
```

Edit `client/.env`:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_API_BASE_URL=http://localhost:5000
```

---

### 5. Run the app

Open two terminals:

```bash
# Terminal 1 — API server
cd server && npm run dev

# Terminal 2 — React client
cd client && npm run dev
```

Visit **http://localhost:5173** and sign in with GitHub.

---

## 🔑 Getting API Keys

| Service | Where to get it | Required? |
|---------|----------------|-----------|
| Supabase URL + Anon Key | Project Settings → API | ✅ Yes |
| Supabase Service Role Key | Project Settings → API | ✅ Yes |
| GitHub OAuth App | github.com/settings/developers | ✅ Yes |
| OpenRouter API Key | openrouter.ai/keys | ✅ For AI features |
| Brevo API Key | app.brevo.com → API Keys | ❌ Optional (email) |

> **OpenRouter key**: Users can paste their own key directly in **Settings → AI & OpenRouter Key** inside the app — no server restart needed. A global fallback key can be set in `server/.env`.

---

## 🔒 Security

- All API routes are protected by Supabase JWT verification (`authMiddleware`)
- Row Level Security (RLS) is enabled on all tables — users can only access their own data
- Helmet.js sets secure HTTP headers on all responses
- In-memory rate limiting on all AI endpoints (20 req/min per IP)
- CORS restricted to configured `CLIENT_ORIGIN`

---

## 📄 License

MIT — feel free to fork and adapt.
