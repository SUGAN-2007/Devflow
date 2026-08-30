# GitLytics — Production Readiness & Security Audit Skill

## Purpose
You are a senior full-stack security engineer auditing the GitLytics developer productivity dashboard for production deployment. The stack is React + Vite + Tailwind CSS (client), Express.js (server), Supabase (PostgreSQL + Auth), GitHub OAuth, and Groq AI API.

Run every check in this skill before declaring the app production-ready. Be ruthless. Report every issue with file path, line reference, severity, and exact fix.

---

## Severity Levels
- 🔴 CRITICAL — blocks deployment, exploitable vulnerability
- 🟠 HIGH — serious risk, fix before launch
- 🟡 MEDIUM — should fix, degrades security or reliability
- 🟢 LOW — best practice, fix when possible

---

## PHASE 1 — Environment & Secrets Audit

### 1.1 Check for exposed secrets
Search every file for hardcoded secrets. Flag immediately if found.

```
Patterns to search:
- Any string matching: sk-, ghp_, gho_, ghu_, ghs_, xox, AKIA
- supabaseUrl = "https://" (hardcoded, not from env)
- apiKey = "[a-zA-Z0-9]{20,}"
- password = "[^variable]"
- secret = "[^variable]"
- Bearer [a-zA-Z0-9]{20,}
```

Check these files specifically:
- client/src/lib/supabase.js or supabase.ts
- server/server.js
- server/routes/*.js
- Any .env file committed to git
- package.json scripts section
- vite.config.js

🔴 CRITICAL if any secret found hardcoded.

### 1.2 Verify .env files are gitignored
```bash
cat .gitignore
```
Must contain: `.env`, `.env.local`, `.env.production`, `.env.*`

🔴 CRITICAL if .env is not in .gitignore.

### 1.3 Verify all env vars are used correctly

Client — must only use VITE_ prefixed vars:
```
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
```
Never expose on client:
- SERVICE_ROLE_KEY
- GROQ_API_KEY
- OPENROUTER_API_KEY
- GITHUB_CLIENT_SECRET

Server — must use process.env directly:
```
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
GROQ_API_KEY or OPENROUTER_API_KEY
GITHUB_CLIENT_ID
GITHUB_CLIENT_SECRET
PORT
```

🔴 CRITICAL if service role key or AI API key appears in any client file.

### 1.4 Check .env.example exists
Both `/client/.env.example` and `/server/.env.example` must exist with placeholder values only. No real secrets in example files.

---

## PHASE 2 — Authentication & Authorization

### 2.1 GitHub OAuth callback security
Check server/routes/auth.js:

- [ ] State parameter generated and verified (CSRF protection)
- [ ] Code exchange happens server-side only
- [ ] Access token never sent to client as plain text in URL
- [ ] Token stored in httpOnly cookie OR Supabase session only
- [ ] Callback URL validated against whitelist

🔴 CRITICAL if state parameter missing.
🔴 CRITICAL if token exposed in URL query string.

### 2.2 Session management
- [ ] Sessions expire (check maxAge on cookies)
- [ ] Secure flag set on cookies in production
- [ ] SameSite=strict or lax on session cookies
- [ ] HttpOnly flag set — JS cannot read the cookie

Check for:
```javascript
res.cookie('token', value, {
  httpOnly: true,      // must be true
  secure: true,        // must be true in production
  sameSite: 'strict',  // must be set
  maxAge: 7 * 24 * 60 * 60 * 1000  // must have expiry
})
```

🔴 CRITICAL if httpOnly or secure missing.

### 2.3 Auth middleware coverage
Check server/middleware/authMiddleware.js:
- [ ] Middleware is not empty
- [ ] Token is extracted and validated
- [ ] req.user is set for downstream use
- [ ] Returns 401 for missing token
- [ ] Returns 403 for invalid/expired token

Check every route file — apply this checklist:
```
server/routes/github.js   — must use authMiddleware on ALL routes
server/routes/notes.js    — must use authMiddleware on ALL routes
server/routes/tasks.js    — must use authMiddleware on ALL routes
server/routes/habits.js   — must use authMiddleware on ALL routes
server/routes/ai.js       — must use authMiddleware on ALL routes
```

🔴 CRITICAL if any data route has no auth middleware.

### 2.4 Supabase Row Level Security
Open Supabase dashboard → Table Editor → each table → RLS policies.

Check these tables have RLS enabled:
- notes
- tasks
- habits
- health_logs
- ai_summaries

Every policy must include: `auth.uid() = user_id`

🔴 CRITICAL if RLS is disabled on any user data table.
🔴 CRITICAL if policies allow cross-user data access.

---

## PHASE 3 — API Security

### 3.1 Input validation
Check every POST and PUT route for input validation:

```javascript
// Must validate before using:
const { title, content, tags } = req.body;
if (!title || typeof title !== 'string') return res.status(400).json({ error: 'Invalid title' });
if (title.length > 500) return res.status(400).json({ error: 'Title too long' });
```

🟠 HIGH if any route uses req.body values without validation.

### 3.2 SQL injection prevention
Verify all database queries use parameterized queries or Supabase SDK methods.

🔴 CRITICAL if any raw SQL string concatenation found:
```javascript
// DANGEROUS — flag immediately
db.query(`SELECT * FROM notes WHERE id = ${req.params.id}`)

// SAFE — Supabase SDK
supabase.from('notes').select('*').eq('id', req.params.id)
```

### 3.3 Rate limiting
Check server/server.js for rate limiting middleware:

```javascript
// Must exist for:
// - /api/ai/* routes (expensive, prevent abuse)
// - /auth/* routes (prevent brute force)
// - All routes globally
```

Expected packages: `express-rate-limit` or `rate-limiter-flexible`

🟠 HIGH if no rate limiting on AI routes — Groq API has daily limits.
🟠 HIGH if no rate limiting on auth routes.

### 3.4 CORS configuration
Check server/server.js CORS setup:

```javascript
// Must NOT be:
app.use(cors()) // allows all origins

// Must be:
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
  methods: ['GET','POST','PUT','DELETE','OPTIONS'],
}))
```

🟠 HIGH if CORS allows all origins (`*`) in production.

### 3.5 HTTP security headers
Check for helmet.js:

```javascript
const helmet = require('helmet')
app.use(helmet())
```

If missing, flag these headers as absent:
- X-Content-Type-Options: nosniff
- X-Frame-Options: DENY
- X-XSS-Protection
- Content-Security-Policy
- Referrer-Policy

🟡 MEDIUM if helmet not installed.

### 3.6 Request body size limit
```javascript
app.use(express.json({ limit: '1mb' }))
```
🟡 MEDIUM if no limit set — allows large payload attacks.

---

## PHASE 4 — AI Feature Security (Groq / OpenRouter)

### 4.1 Prompt injection prevention
Check server/routes/ai.js for AI note and task endpoints:

- [ ] User input is never directly concatenated into system prompt
- [ ] User content clearly separated from instructions
- [ ] Max input length enforced before sending to AI

```javascript
// DANGEROUS
const prompt = `${systemPrompt} ${req.body.content}`

// SAFE
const messages = [
  { role: 'system', content: systemPrompt },
  { role: 'user', content: content.substring(0, 4000) }
]
```

🟠 HIGH if user input merged into system prompt string.

### 4.2 AI response validation
Check that AI responses are validated before saving to database:

- [ ] JSON.parse wrapped in try/catch
- [ ] Response structure validated before use
- [ ] Sanitize AI output before rendering in React

🟡 MEDIUM if AI response used without validation.

### 4.3 AI cost controls
- [ ] Max tokens set on every AI request
- [ ] Per-user daily limit enforced (check ai_summaries table)
- [ ] Groq free tier: 14,400 req/day — verify usage tracking

🟠 HIGH if no max_tokens on AI requests.

---

## PHASE 5 — Client-Side Security

### 5.1 XSS prevention
Check React components for dangerous patterns:

```javascript
// DANGEROUS — flag immediately
dangerouslySetInnerHTML={{ __html: userContent }}

// Also dangerous if content comes from user/AI:
element.innerHTML = content
```

🔴 CRITICAL if dangerouslySetInnerHTML used with user or AI content.

### 5.2 Sensitive data in localStorage
Check client for any of these in localStorage:
```javascript
localStorage.setItem('token', ...)
localStorage.setItem('accessToken', ...)
localStorage.setItem('github_token', ...)
```

🔴 CRITICAL if auth tokens stored in localStorage.

Acceptable in localStorage:
- UI preferences (theme, sidebar state)
- Cached non-sensitive data with expiry

### 5.3 API error messages
Check that error responses don't leak internal info:

```javascript
// DANGEROUS
res.status(500).json({ error: err.message, stack: err.stack })

// SAFE
res.status(500).json({ error: 'Internal server error' })
console.error(err) // log internally only
```

🟠 HIGH if stack traces returned to client.

### 5.4 Dependency audit
Run in both client and server directories:
```bash
npm audit
npm audit --audit-level=high
```

Report all HIGH and CRITICAL vulnerabilities found.
Run `npm audit fix` for auto-fixable issues.

🔴 CRITICAL if high severity vulnerabilities unfixed.

---

## PHASE 6 — Performance & Reliability

### 6.1 Error boundaries
Check client/src/App.jsx or layout components:
- [ ] React ErrorBoundary wraps main content
- [ ] Fallback UI shown on component crash
- [ ] Error logged but not exposed to user

🟡 MEDIUM if no ErrorBoundary in React app.

### 6.2 Loading states
Check all API calls have:
- [ ] Loading state (skeleton or spinner)
- [ ] Error state with user-friendly message
- [ ] Empty state when no data

🟢 LOW if missing loading/error states.

### 6.3 GitHub API rate limit handling
Check server/routes/github.js:
- [ ] Handles 403 rate limit response
- [ ] Returns cached data when rate limited
- [ ] Shows friendly message to user

Groq free tier limits:
- 30 req/min
- 14,400 req/day
- Check these are enforced

🟡 MEDIUM if no rate limit error handling.

### 6.4 Database query performance
Check Supabase queries for:
- [ ] `.select('*')` replaced with specific columns
- [ ] Pagination on list endpoints (`.range(0, 49)`)
- [ ] No N+1 query patterns in loops

🟡 MEDIUM if unbounded queries found.

---

## PHASE 7 — Production Build Checks

### 7.1 Build succeeds without errors
```bash
cd client && npm run build
```
- [ ] Build completes with zero errors
- [ ] No TypeScript errors (if using TS)
- [ ] No console.log in production build (use env check)

### 7.2 Environment detection
```javascript
// Must NOT log secrets in production
if (process.env.NODE_ENV !== 'production') {
  console.log(debug)
}
```

🟡 MEDIUM if console.log used in production paths.

### 7.3 Source maps
Check vite.config.js:
```javascript
build: {
  sourcemap: false  // must be false in production
}
```
🟡 MEDIUM if source maps enabled — exposes original source code.

### 7.4 Package.json scripts
Verify these scripts exist and work:
```json
{
  "scripts": {
    "start": "node server.js",
    "build": "vite build",
    "preview": "vite preview"
  }
}
```

---

## PHASE 8 — Final Checklist

Run this final checklist and report pass/fail for each:

```
SECURITY
[ ] No secrets hardcoded anywhere
[ ] .env files gitignored
[ ] Auth middleware on all data routes
[ ] Supabase RLS enabled on all tables
[ ] Input validation on all POST/PUT routes
[ ] Rate limiting on AI and auth routes
[ ] CORS restricted to known origins
[ ] httpOnly cookies for session
[ ] No tokens in localStorage
[ ] Helmet.js headers set
[ ] No stack traces to client
[ ] XSS — no dangerouslySetInnerHTML with user data
[ ] Prompt injection prevention on AI routes
[ ] npm audit shows no HIGH/CRITICAL issues

PERFORMANCE
[ ] GitHub API rate limit handled gracefully
[ ] Groq daily limit tracked per user
[ ] Database queries paginated
[ ] Loading and error states on all async ops
[ ] React ErrorBoundary in place

BUILD
[ ] npm run build succeeds
[ ] Source maps disabled in production
[ ] No console.log in production code
[ ] All env vars documented in .env.example
```

---

## Output Format

After running all checks, produce a report in this format:

```
# GitLytics Production Audit Report

## Summary
- 🔴 CRITICAL: X issues
- 🟠 HIGH: X issues  
- 🟡 MEDIUM: X issues
- 🟢 LOW: X issues
- ✅ PASSED: X checks

## Critical Issues (fix immediately)
1. [FILE:LINE] Description — Exact fix

## High Issues (fix before launch)
...

## Medium Issues (fix soon)
...

## Passed Checks
...

## Production Readiness Verdict
READY / NOT READY — reason
```