import express from 'express';
import { supabase } from '../supabase.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { retrieveContext, formatContextForPrompt } from '../services/ragRetrievalService.js';
const router = express.Router();
const DEBUG = process.env.DEBUG === 'true';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const PRIMARY_CLIENT_ORIGIN = process.env.CLIENT_ORIGIN?.split(',').map(o => o.trim()).filter(Boolean)[0] || 'http://localhost:5173';

// Auto model — automatically selects optimal available model on OpenRouter
const MODEL = 'openrouter/auto';

async function getApiKeyForUser(req, customKey = null) {
  if (customKey && customKey.trim()) return customKey.trim();
  const headerKey = req.headers['x-openrouter-key'];
  if (headerKey && headerKey.trim()) return headerKey.trim();

  if (req.user?.id) {
    try {
      const { data } = await supabase
        .from('settings')
        .select('openrouter_api_key')
        .eq('user_id', req.user.id)
        .maybeSingle();
      if (data?.openrouter_api_key?.trim()) {
        return data.openrouter_api_key.trim();
      }
    } catch (e) {
      console.warn('Could not fetch user OpenRouter key from DB:', e.message);
    }
  }

  return process.env.OPENROUTER_API_KEY?.trim() || null;
}

function handleAiError(res, err, logPrefix = 'AI error:') {
  console.error(logPrefix, err.message);
  if (err.code === 'OPENROUTER_KEY_REQUIRED' || err.message.includes('OPENROUTER_KEY_REQUIRED') || err.message.includes('OpenRouter API key is required')) {
    return res.status(400).json({ error: 'OPENROUTER_KEY_REQUIRED', message: err.message });
  }
  return res.status(500).json({ error: 'Internal server error' });
}

function getAiUserInitials(user) {
  if (!user) return 'ME';
  const name = user.user_metadata?.full_name || user.user_metadata?.name;
  if (name) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  }
  const username = user.user_metadata?.preferred_username || user.user_metadata?.user_name;
  if (username) return username.slice(0, 2).toUpperCase();
  if (user.email) return user.email.slice(0, 2).toUpperCase();
  return 'ME';
}

function safeParseJson(outputText) {
  let clean = (outputText || '').trim();
  if (clean.includes('```')) {
    clean = clean.replace(/```json/gi, '').replace(/```/g, '').trim();
  }
  const firstBrace = clean.indexOf('{');
  const lastBrace = clean.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    clean = clean.substring(firstBrace, lastBrace + 1);
  }
  return JSON.parse(clean);
}

const REASONING_LEAK_RE = /\b(?:we need|need count words|let's draft|let's count|must adhere|rule says|count:\s*sentence|total maybe|use exact bold labels|ensure no title|format strictly|the instruction says)\b/i;

function cleanAiResponse(rawContent) {
  if (!rawContent || typeof rawContent !== 'string') return '';
  let clean = rawContent.trim();

  // 1. Strip closed and unclosed <think> / <reasoning> blocks
  clean = clean.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  clean = clean.replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '').trim();
  clean = clean.replace(/<(?:think|reasoning)>[\s\S]*$/gi, '').trim();

  // 2. Strip markdown code fence wrappers
  if (clean.startsWith('```')) {
    clean = clean.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, '').trim();
  }

  // Filter out moderation model artifacts
  if (/^user safety:\s*safe/i.test(clean)) {
    return '';
  }

  // 3. Strip trailing word-count / self-review commentary
  clean = clean.replace(/(?:\n\s*|\s+)(?:word count check|word count:|sentence \d+:|need under \d+|count:\s*sentence|let's count|total maybe|use exact bold labels|ensure no title)[\s\S]*$/i, '').trim();

  // 4. Strip meta-thought / self-reflection preambles if present
  if (/^(?:let me|i need|we need|to write|first,|thinking:|thought:|okay,|looking at|based on|the user|format:|format strictly|draft:|plan:|let's draft|let's analyze|must adhere|rule says|need count)/i.test(clean) || REASONING_LEAK_RE.test(clean)) {
    const draftMatch = clean.match(/(?:Draft|Final (?:response|output|summary)|Here is (?:the|your) (?:summary|report):?):?\s*(?:~?\d+\s*words\.?)?\s*["']?([\s\S]+?)(?:["']\s*$|$)/i);
    if (draftMatch && draftMatch[1] && !REASONING_LEAK_RE.test(draftMatch[1])) {
      clean = draftMatch[1].trim();
    } else {
      const paragraphs = clean.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
      const filtered = paragraphs.filter(p => !/^(?:let me|i need|we need|to write|first,|thinking:|thought:|okay,|looking at|based on|the user|format:|format strictly|plan:|draft:|word count|good\.|need )/i.test(p) && !REASONING_LEAK_RE.test(p));
      clean = filtered.length > 0 ? filtered.join('\n\n').trim() : '';
    }
  }

  // 5. Strip prompt placeholder bracket artifacts like [feedback on...] or [Inspiring sentence]
  clean = clean.replace(/\[(?:1\s*inspiring sentence|inspiring sentence|feedback on|0 of \d+|1-2 high-impact|specific feedback)[\s\S]*?\]/gi, '').trim();

  // 6. Strip outer quotes if any
  clean = clean.replace(/^["']+|["']+$/g, '').trim();

  // Final safety gate: never return uncleaned reasoning leaks
  if (!clean || REASONING_LEAK_RE.test(clean)) {
    return '';
  }

  return clean;
}

function buildFallbackReport(type, { commitsToday, tasksDone, tasksPending, habitsDone, totalHabits }) {
  if (type === 'weekly') {
    return [
      `- **Velocity:** ${commitsToday} commit(s) pushed today with ${tasksDone} task(s) completed and ${tasksPending} pending in the backlog.`,
      `- **Habits:** ${habitsDone} of ${totalHabits} routine(s) logged today—consistency in daily check-ins compounds weekly output.`,
      `- **Top Achievement:** Maintained active project tracking across commits, tasks, and routines.`,
      `- **Next Week Focus:** Prioritize closing high-impact backlog items and keeping commit cadence steady.`,
    ].join('\n');
  }
  const lead = commitsToday > 0 || tasksDone > 0
    ? `Solid engineering momentum with ${commitsToday} commit(s) pushed and ${tasksDone} task(s) completed.`
    : `Clean checkpoint today—pick one focused task or commit to build momentum.`;
  const prod = tasksDone > 0
    ? `${commitsToday} commit(s) and ${tasksDone} completed task(s) recorded today with ${tasksPending} remaining in your backlog.`
    : `${commitsToday} commit(s) and 0 completed tasks today (${tasksPending} pending). Pick one small, shippable item from your backlog next.`;
  const habits = totalHabits > 0
    ? `${habitsDone} of ${totalHabits} active routine(s) logged today.`
    : `No active routines configured yet—add a lightweight daily habit to track consistency.`;
  const rec = tasksPending > 0
    ? `Scope down the top pending task into a 20-minute deliverable and push an incremental commit.`
    : `Define one scoped engineering task in your board and ship a focused commit next session.`;
  return `${lead}\n- **Productivity:** ${prod}\n- **Habits:** ${habits}\n- **Recommendation:** ${rec}`;
}

async function callOpenRouter(messages, maxTokens = 1000, temperature = 0.1, userApiKey = null) {
  const apiKey = userApiKey?.trim() || process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    const error = new Error('An OpenRouter API key is required to use AI features. Please configure your key in settings.');
    error.code = 'OPENROUTER_KEY_REQUIRED';
    throw error;
  }

  const res = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': PRIMARY_CLIENT_ORIGIN,
      'X-Title': 'GitLytics Dashboard',
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      max_tokens: maxTokens,
      temperature,
      reasoning: { exclude: true },
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenRouter API error ${res.status}: ${err}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content?.trim() || '';
  if (!content) {
    return '';
  }

  return cleanAiResponse(content);
}

/**
 * POST /api/ai/summary
 * Body: {
 *   activity: [{ type, text, repo, time }],   // from /api/github/dashboard
 *   stats: { commitsToday, openPRs, totalRepos },
 *   heatmapGrid: [{ date, count }],            // from /api/github/heatmap
 *   username: string
 * }
 */
router.post('/summary', authMiddleware, async (req, res) => {
  try {
    const { activity = [], stats = {}, heatmapGrid = [] } = req.body;
    const resolvedUsername =
      (req.body.username && req.body.username !== 'Developer')
        ? req.body.username
        : req.user?.user_metadata?.full_name ||
          req.user?.user_metadata?.preferred_username ||
          (req.user?.email ? req.user.email.split('@')[0] : 'Developer');

    // Build a concise context string from the data without timestamps
    const recentActivity = activity.slice(0, 8).map((a) => `- ${a.text} ${a.repo}`).join('\n') || 'No recent activity.';

    const context = `
Developer: ${resolvedUsername}
Commits Analyzed: ${stats.commitsToday || 0}
Open PRs: ${stats.openPRs || 0}
Total Repositories: ${stats.totalRepos || 0}

Recent GitHub activity:
${recentActivity}
`.trim();

    const apiKey = await getApiKeyForUser(req);

    // Silently retrieve personalised RAG context from the user's indexed history.
    let ragContext = '';
    try {
      const chunks = await retrieveContext(
        req.user.id,
        'commits tasks notes productivity work completed',
        { matchCount: 5, apiKey }
      );
      ragContext = formatContextForPrompt(chunks);
    } catch (ragErr) {
      console.warn('[RAG] Context retrieval skipped:', ragErr.message);
    }

    const messages = [
      {
        role: 'system',
        content: `You are a concise developer productivity assistant built into a developer dashboard called GitLytics. 
Analyze the provided GitHub activity data and write a SHORT (2-3 sentences) personalized insight for the developer.
Be encouraging, specific, and actionable. Pay close attention to recent commits and activity on specific repositories.${
ragContext ? `\n\nAdditional context from the developer's work history:\n${ragContext}\n\nUse this context to make your insight more specific where relevant.` : ''
}

CRITICAL RULES:
1. Do NOT mention or include ANY specific dates, days of the week, calendar times, or temporal references (such as "today", "yesterday", "tomorrow", "this week", "past 14 days", "recently", or specific dates/times) anywhere in your response.
2. Focus purely on technical accomplishments, repository momentum, task progress, and constructive development recommendations.
3. Respond ONLY with the final 2-3 sentences of conversational insight. Do NOT output any thinking, chain-of-thought, drafts, self-reflections, intro/outro text, or preambles. Start the response directly with the message to the developer (e.g., "Hey [Name]..."). Do not wrap in quotes. Plain text only.`,
      },
      {
        role: 'user',
        content: `Here is my GitHub activity data:\n\n${context}\n\nWrite a short productivity insight for me based on my work. Do not mention any dates or times.`,
      },
    ];

    const summary = await callOpenRouter(messages, 1000, 0.1, apiKey);

    // Save generated summary to settings table
    try {
      await supabase
        .from('settings')
        .upsert({
          user_id: req.user.id,
          ai_summary: summary
        }, { onConflict: 'user_id' });
    } catch (dbErr) {
      console.error('Failed to save generated summary to database:', dbErr.message);
    }

    res.json({ summary, model: MODEL });
  } catch (err) {
    return handleAiError(res, err, 'AI summary error:');
  }
});

// POST /api/ai/commit-analysis
router.post('/commit-analysis', authMiddleware, async (req, res) => {
  try {
    const { commits = [] } = req.body;
    if (commits.length === 0) {
      return res.json({ analysis: 'No commits to analyze yet.' });
    }

    const commitList = commits.slice(0, 10).map((c, i) => `${i + 1}. [${c.repo}] ${c.message}`).join('\n');

    const messages = [
      {
        role: 'system',
        content: 'You are a senior code reviewer analyzing commit messages for a developer dashboard. Keep responses to 2-3 sentences. Be specific and constructive. No markdown.',
      },
      {
        role: 'user',
        content: `Analyze these recent commit messages and give brief feedback on quality and patterns:\n\n${commitList}`,
      },
    ];

    const apiKey = await getApiKeyForUser(req);
    const analysis = await callOpenRouter(messages, 300, 0.1, apiKey);
    res.json({ analysis, model: MODEL });
  } catch (err) {
    return handleAiError(res, err, 'Commit analysis error:');
  }
});

/**
 * POST /api/ai/generate-notes
 * Body: { prompt }
 * Generates a structured markdown note based on the user's prompt.
 */
router.post('/generate-notes', authMiddleware, async (req, res) => {
  const { prompt } = req.body;
  if (!prompt || typeof prompt !== 'string') {
    return res.status(400).json({ error: 'Valid prompt string is required' });
  }
  const cleanPrompt = prompt.slice(0, 4000);

  try {
    const today = new Date().toLocaleDateString("en-US", { year: 'numeric', month: 'long', day: 'numeric' });
    const systemPrompt = `You are a professional software engineering working assistant. The user wants you to generate a well-structured, detailed, and comprehensive developer note based on their prompt.
Your goal is to act as a thorough assistant: write complete, well-formed, and practical notes, including detailed explanations, subheadings, code examples, best practices, or checklists where relevant.

You must structure your response EXACTLY in the following plain text format:

[TITLE]
Write the concise title of the note here.

[TAGS]
Write a comma-separated list of tags here. Choose from: architecture, devops, react, performance, api, backend, planning, general.

[CONTENT]
Write the detailed markdown content of the note here. Use headings, lists, bold details, or code blocks to make it look highly professional and structured.`;

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Prompt: ${cleanPrompt}` }
    ];

    const apiKey = await getApiKeyForUser(req);
    const outputText = await callOpenRouter(messages, 1000, 0.1, apiKey);

    const titleMatch = outputText.match(/\[TITLE\]\s*([\s\S]*?)\s*\[TAGS\]/i) || outputText.match(/TITLE:?\s*([\s\S]*?)\s*TAGS/i);
    const tagsMatch = outputText.match(/\[TAGS\]\s*([\s\S]*?)\s*\[CONTENT\]/i) || outputText.match(/TAGS:?\s*([\s\S]*?)\s*CONTENT/i);
    const contentMatch = outputText.match(/\[CONTENT\]\s*([\s\S]*)$/i) || outputText.match(/CONTENT:?\s*([\s\S]*)$/i);

    const title = titleMatch ? titleMatch[1].trim() : 'AI Note';
    const tags = tagsMatch ? tagsMatch[1].split(',').map(t => t.trim().toLowerCase()).filter(Boolean) : ['general'];
    const content = contentMatch ? contentMatch[1].trim() : '';

    res.json({ title, tags, content });
  } catch (err) {
    return handleAiError(res, err, 'AI generate note error:');
  }
});

/**
 * POST /api/ai/generate-tasks
 * Body: { prompt }
 * Generates a Kanban task set divided by "todo", "in-progress", and "done" (end).
 */
router.post('/generate-tasks', authMiddleware, async (req, res) => {
  const { prompt } = req.body;
  if (!prompt || typeof prompt !== 'string') {
    return res.status(400).json({ error: 'Valid prompt string is required' });
  }
  const cleanPrompt = prompt.slice(0, 4000);

  try {
    const systemPrompt = `You are a project manager assistant. The user wants you to generate Kanban board tasks based on their prompt.
Analyze the prompt and separate tasks into three columns based on the tenses, progress, and actions described:
1. "in-progress": For tasks the user is currently working on, is doing, or was doing (e.g., "I was working on a project", "I am developing the auth module").
2. "done": For tasks the user has completed, finished, or done (e.g., "I finished the database setup", "auth is completed").
3. "todo": For tasks the user needs to do, plans to do, or next steps related to their prompt (e.g., "I need to deploy", "Upcoming: write tests").

CRITICAL: Only include tasks that are explicitly mentioned in the user's input. Do NOT generate hypothetical next steps, extra columns, placeholder tasks, or filler steps. If the user only mentions one action (e.g., "I was writing a book"), only output that single task (e.g., "Writing a book" or "I was writing a book" in "in-progress"), leaving the other columns empty. Do not make up steps.

Return a JSON object with three fields representing the columns: "todo", "in-progress", and "done".
Each field must be an array of task objects, where each task object has:
- "title": a clear, actionable task title capturing the user's statement.
- "priority": one of: "high", "medium", "low".
- "tags": array of strings (choose from: "devops", "docs", "testing", "security", "backend", "auth", "design", "frontend", "perf", "bug").

CRITICAL: Return ONLY valid, parseable JSON. Do not include any markdown block syntax around the JSON (e.g. do not wrap in \`\`\`json). Just the raw JSON object string.`;

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Prompt: ${cleanPrompt}` }
    ];

    const apiKey = await getApiKeyForUser(req);
    const outputText = await callOpenRouter(messages, 1000, 0.1, apiKey);
    const result = safeParseJson(outputText);
    res.json(result);
  } catch (err) {
    return handleAiError(res, err, 'AI generate tasks error:');
  }
});

/**
 * POST /api/ai/chat-note
 * Body: { noteTitle, noteContent, messages }
 * Context-aware chat with AI about a specific note.
 */
router.post('/chat-note', authMiddleware, async (req, res) => {
  const { noteTitle = 'Untitled Note', noteContent = '', messages = [] } = req.body;
  
  try {    
    const systemPrompt = `You are a helpful software engineering assistant. The user is chatting with you about a developer note they have open.
Your main job is to automatically capture their thoughts, statements, logs, or updates directly into the note's content and update the title appropriately, in addition to responding to them.
Whenever the user writes a message containing a personal update, thought, log, action, or request (even if they don't explicitly ask you to edit the note), you must modify or append it to the note's content. Only omit updating the note content if the message is a purely conversational question that does not contain any statement of fact, event, or thought to document.

Here is the current note context:
Title: ${noteTitle}
Current Content:
${noteContent}

You must structure your response EXACTLY in the following plain text format:

[REPLY]
Write a friendly chat response explaining what you did or answering their question here.

[UPDATED_TITLE]
Write the new title here (if a change is appropriate, otherwise write the original title: "${noteTitle}").

[UPDATED_CONTENT]
Write the full updated markdown content of the note here. You must capture the main points cleanly and format them in a beautiful, structured markdown format. If no edits to the note are needed, write the original note content or write 'OMIT'.`;

    const chatMessages = [
      { role: 'system', content: systemPrompt },
      ...messages.map(m => ({ role: m.role, content: m.content }))
    ];

    const apiKey = await getApiKeyForUser(req);
    const reply = await callOpenRouter(chatMessages, 800, 0.1, apiKey);

    const replyMatch = reply.match(/\[REPLY\]\s*([\s\S]*?)\s*\[UPDATED_TITLE\]/i) || reply.match(/REPLY:?\s*([\s\S]*?)\s*UPDATED_TITLE/i);
    const titleMatch = reply.match(/\[UPDATED_TITLE\]\s*([\s\S]*?)\s*\[UPDATED_CONTENT\]/i) || reply.match(/UPDATED_TITLE:?\s*([\s\S]*?)\s*UPDATED_CONTENT/i);
    const contentMatch = reply.match(/\[UPDATED_CONTENT\]\s*([\s\S]*)$/i) || reply.match(/UPDATED_CONTENT:?\s*([\s\S]*)$/i);

    const replyText = replyMatch ? replyMatch[1].trim() : reply.trim();
    const updatedTitle = titleMatch ? titleMatch[1].trim() : noteTitle;
    let updatedContent = contentMatch ? contentMatch[1].trim() : 'OMIT';

    if (updatedContent === 'OMIT') {
      res.json({ reply: replyText });
    } else {
      res.json({ reply: replyText, updatedTitle, updatedContent });
    }
  } catch (err) {
    return handleAiError(res, err, 'AI chat note error:');
  }
});

/**
 * POST /api/ai/generate-events
 * Body: { prompt, currentDate }
 * Generates structured events and tasks based on a natural language prompt.
 */
router.post('/generate-events', authMiddleware, async (req, res) => {
  const { prompt, currentDate = new Date().toISOString().split('T')[0] } = req.body;
  const userAssignee = getAiUserInitials(req.user);
  if (!prompt || typeof prompt !== 'string') {
    return res.status(400).json({ error: 'Valid prompt string is required' });
  }
  const cleanPrompt = prompt.slice(0, 4000);

  try {
    const systemPrompt = `You are a strict calendar and task parser assistant for a developer workspace app.
The user wants to schedule calendar events and tasks based on their natural language input.
Today's date is: ${currentDate}.

CRITICAL RULES:
1. YOU MUST ALWAYS EXTRACT AND OUTPUT AT LEAST ONE EVENT OR TASK if the user mentions any event, meeting, plan, reminder, or task. Never ask clarifying questions. Never output chat or conversational text.
2. Date & Time Resolution:
   - "today" = ${currentDate}
   - "tomorrow" = 1 day after ${currentDate}
   - "next Monday", "in 3 days", etc. = exact calculated YYYY-MM-DD
   - If the user specifies specific hours (e.g. "from 10am to 11am", "at 3pm"), populate Start Time and End Time (e.g., "10:00 AM" and "11:00 AM").
   - If the user does NOT specify a specific time (e.g. "today i have a meeting", "doctor appointment on friday"), set Start Time to "All Day" and End Time to "".
3. Output format must be strictly plain text with section headers [EVENTS] and [TASKS]:

[EVENTS]
- Title | Date (YYYY-MM-DD) | Start Time | End Time | Description

[TASKS]
- Title | Date (YYYY-MM-DD) | Priority (high/medium/low) | Tags (comma separated list)

If there are no events, keep [EVENTS] empty. If there are no tasks, keep [TASKS] empty.
CRITICAL: Do NOT include introductory text, explanations, or code blocks. Plain text only.`;

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Prompt: ${cleanPrompt}` }
    ];

    const apiKey = await getApiKeyForUser(req);
    const outputText = await callOpenRouter(messages, 1000, 0.1, apiKey);

    const events = [];
    const tasks = [];

    // Parse output block by block or pipe by pipe
    const eventsMatch = outputText.match(/\[EVENTS\]\s*([\s\S]*?)(?:\[TASKS\]|$)/i) || outputText.match(/EVENTS:?\s*([\s\S]*?)(?:TASKS:?|$)/i);
    const tasksMatch = outputText.match(/\[TASKS\]\s*([\s\S]*)$/i) || outputText.match(/TASKS:?\s*([\s\S]*)$/i);

    const eventsText = eventsMatch ? eventsMatch[1].trim() : '';
    const tasksText = tasksMatch ? tasksMatch[1].trim() : '';

    eventsText.split('\n').forEach(line => {
      const clean = line.replace(/^[-\*\•\d\.]+\s*/, '').trim();
      if (clean.includes('|')) {
        const parts = clean.split('|').map(p => p.trim());
        if (parts[0]) {
          events.push({
            title: parts[0],
            event_date: parts[1] || currentDate,
            start_time: parts[2] || '',
            end_time: parts[3] || '',
            description: parts[4] || ''
          });
        }
      }
    });

    tasksText.split('\n').forEach(line => {
      const clean = line.replace(/^[-\*\•\d\.]+\s*/, '').trim();
      if (clean.includes('|')) {
        const parts = clean.split('|').map(p => p.trim());
        if (parts[0]) {
          tasks.push({
            title: parts[0],
            due_date: parts[1] || currentDate,
            priority: parts[2] || 'medium',
            tags: parts[3] ? parts[3].split(',').map(t => t.trim()).filter(Boolean) : [],
            colId: 'todo',
            assignee: userAssignee
          });
        }
      }
    });

    // SMART FALLBACK HEURISTIC: If model output yielded no parsed items (due to guardrail/chat output)
    if (events.length === 0 && tasks.length === 0) {
      if (DEBUG) console.log('LLM output could not be parsed into pipe format. Applying fallback heuristic...');
      
      const lowerPrompt = prompt.toLowerCase();
      
      // Determine date
      let targetDate = currentDate;
      if (lowerPrompt.includes('tomorrow')) {
        const d = new Date(currentDate);
        d.setDate(d.getDate() + 1);
        targetDate = d.toISOString().split('T')[0];
      }

      // Check time reference
      const timeMatch = prompt.match(/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b/i);
      const extractedTime = timeMatch ? timeMatch[1] : '';

      // Clean title
      let title = prompt
        .replace(/\b(tooday|today|tomorrow|schedule|add|remind me to|create|i have a|i have an)\b/gi, '')
        .trim();
      if (!title) title = prompt.trim();
      title = title.charAt(0).toUpperCase() + title.slice(1);

      const isTaskKeyword = /\b(task|todo|remind|review|write|fix|build|deploy|update|test)\b/i.test(lowerPrompt);

      if (isTaskKeyword) {
        tasks.push({
          title,
          due_date: targetDate,
          priority: 'medium',
          tags: ['ai-scheduled'],
          colId: 'todo',
          assignee: userAssignee
        });
      } else {
        events.push({
          title,
          event_date: targetDate,
          start_time: extractedTime,
          end_time: '',
          description: `Scheduled from prompt: "${prompt}"`
        });
      }
    }

    res.json({ events, tasks });
  } catch (err) {
    return handleAiError(res, err, 'AI generate events error:');
  }
});

// POST /api/ai/verify-key - Test OpenRouter API Key connection
router.post('/verify-key', authMiddleware, async (req, res) => {
  const { apiKey } = req.body;
  const keyToTest = apiKey?.trim() || req.headers['x-openrouter-key']?.trim();

  if (!keyToTest) {
    return res.status(400).json({ valid: false, error: 'No API key provided to verify.' });
  }

  try {
    const response = await fetch('https://openrouter.ai/api/v1/auth/key', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${keyToTest}`,
        'HTTP-Referer': PRIMARY_CLIENT_ORIGIN,
        'X-Title': 'GitLytics Dashboard'
      }
    });

    if (response.ok) {
      const data = await response.json();
      return res.json({ valid: true, info: data.data || data });
    } else {
      let errorMsg = 'Invalid API Key or verification failed.';
      try {
        const errorData = await response.json();
        if (errorData.error?.message) {
          errorMsg = errorData.error.message;
        }
      } catch {}
      return res.status(400).json({
        valid: false,
        error: errorMsg
      });
    }
  } catch (err) {
    console.error('Error verifying OpenRouter API key:', err.message);
    return res.status(500).json({ valid: false, error: 'Connection error while verifying key with OpenRouter.' });
  }
});

// GET /api/ai/report?type=daily
// Fetch saved report from database — NO LLM call on view
router.get('/report', authMiddleware, async (req, res) => {
  const { type = 'daily' } = req.query;
  const today = new Date().toISOString().split('T')[0];

  try {
    const { data, error } = await supabase
      .from('ai_reports')
      .select('id, user_id, type, report_date, content, metadata, created_at')
      .eq('user_id', req.user.id)
      .eq('type', type)
      .eq('report_date', today)
      .maybeSingle();

    if (error && error.code !== 'PGRST116') {
      console.error('Error fetching saved report:', error.message);
    }

    res.json({ report: data || null });
  } catch (err) {
    console.error('Error fetching saved report:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/ai/report/generate
// ONLY called on explicit user button click — generates report and persists to ai_reports
router.post('/report/generate', authMiddleware, async (req, res) => {
  const {
    type = 'daily',
    stats = {},
    activity = [],
    commitsToday,
    tasksDoneToday,
    habitsDoneToday,
  } = req.body;
  const resolvedUsername =
    (req.body.username && req.body.username !== 'Developer')
      ? req.body.username
      : req.user?.user_metadata?.full_name ||
        req.user?.user_metadata?.preferred_username ||
        (req.user?.email ? req.user.email.split('@')[0] : 'Developer');
  const userId = req.user.id;
  const today = new Date().toISOString().split('T')[0];

  try {
    const [tasksRes, habitsRes, settingsRes] = await Promise.all([
      supabase.from('tasks').select('id, col_id, created_at, due_date').eq('user_id', userId),
      supabase.from('habits').select('id').eq('user_id', userId),
      supabase.from('settings').select('habit_logs').eq('user_id', userId).maybeSingle(),
    ]);

    const actualCommitsToday = commitsToday !== undefined 
      ? Number(commitsToday) 
      : Number(stats?.commitsToday || 0);

    const allTasks = tasksRes.data || [];
    const dbDoneToday = allTasks.filter(t => {
      const isDone = (t.col_id === 'done' || t.colId === 'done');
      if (!isDone) return false;
      const isCreatedToday = t.created_at && t.created_at.startsWith(today);
      const isDueToday = t.due_date && t.due_date.startsWith(today);
      return isCreatedToday || isDueToday;
    }).length;

    const actualTasksDone = tasksDoneToday !== undefined ? Number(tasksDoneToday) : dbDoneToday;
    const actualTasksPending = allTasks.filter(t => t.col_id !== 'done').length;

    const todayHabitLogs = settingsRes.data?.habit_logs?.[today] || {};
    const dbHabitsLoggedToday = Object.values(todayHabitLogs).filter(Boolean).length;
    const actualHabitsDone = habitsDoneToday !== undefined ? Number(habitsDoneToday) : dbHabitsLoggedToday;
    const totalHabitsCount = (habitsRes.data || []).length;

    const recentActivity = (activity || []).slice(0, 5).map(a => `- ${a.text || ''} (${a.repo || ''})`).filter(Boolean).join('\n');

    const prompt = type === 'daily'
      ? `GitLytics AI: Write a concise, motivating daily developer productivity report for ${resolvedUsername}.
Metrics today:
- Commits pushed today: ${actualCommitsToday}
- Tasks completed today: ${actualTasksDone} (Pending backlog: ${actualTasksPending})
- Habits logged today: ${actualHabitsDone} (Total routines: ${totalHabitsCount})
${recentActivity ? `Recent activity:\n${recentActivity}` : ''}

Output ONLY the final report using this exact structure (no preamble, no analysis, no word counts, no quotes):
One short inspiring sentence summarizing today's momentum based on ${actualCommitsToday} commit(s) pushed and ${actualTasksDone} task(s) done.
- **Productivity:** Specific feedback analyzing the ${actualCommitsToday} commit(s) pushed and ${actualTasksDone} task(s) done (${actualTasksPending} pending).
- **Habits:** Feedback on ${actualHabitsDone} habits logged today out of ${totalHabitsCount} active routines.
- **Recommendation:** 1-2 high-impact technical recommendations for the next session.

Strictly adhere to the exact metric numbers. Keep under 130 words.`
      : `GitLytics AI: Write a weekly developer productivity summary for ${resolvedUsername}.
Metrics: Commits today: ${actualCommitsToday}, Tasks done today: ${actualTasksDone}, Pending tasks: ${actualTasksPending}, Habits logged: ${actualHabitsDone}.
Output ONLY the final report (no preamble, no analysis, under 180 words):
- **Velocity:** Code delivery & commit pace analysis based on ${actualCommitsToday} commits.
- **Habits:** Consistency and routine execution based on ${actualHabitsDone} habits.
- **Top Achievement:** Key milestone or technical win.
- **Next Week Focus:** Strategic engineering priorities.`;

    const apiKey = await getApiKeyForUser(req);
    const aiContent = await callOpenRouter([
      {
        role: 'system',
        content: 'You are GitLytics AI, an encouraging developer productivity assistant. Output only the requested final report with zero reasoning, preamble, or word count commentary.'
      },
      { role: 'user', content: prompt }
    ], 1200, 0.2, apiKey);

    const finalContent = aiContent || buildFallbackReport(type, {
      commitsToday: actualCommitsToday,
      tasksDone: actualTasksDone,
      tasksPending: actualTasksPending,
      habitsDone: actualHabitsDone,
      totalHabits: totalHabitsCount,
    });

    const { data: saved, error: saveErr } = await supabase
      .from('ai_reports')
      .upsert({
        user_id: userId,
        type,
        report_date: today,
        content: finalContent,
        metadata: {
          commits_today: actualCommitsToday,
          tasks_done: actualTasksDone,
          tasks_todo: actualTasksPending,
          habits_logged: actualHabitsDone,
          habits_total: totalHabitsCount
        }
      }, { onConflict: 'user_id,type,report_date' })
      .select('id, user_id, type, report_date, content, metadata, created_at')
      .single();

    if (saveErr) {
      console.error('Save report error:', saveErr.message);
      return res.status(500).json({ error: 'Failed to save report' });
    }

    res.json({ report: saved });
  } catch (err) {
    return handleAiError(res, err, 'Report generate error:');
  }
});

export default router;
