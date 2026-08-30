import express from 'express';
import { supabase } from '../supabase.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
const router = express.Router();

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

// Free model — no cost, automatically routes to available free models
const MODEL = 'openrouter/free';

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
  return res.status(500).json({ error: err.message });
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
      'HTTP-Referer': process.env.CLIENT_ORIGIN || 'http://localhost:5173',
      'X-Title': 'GitLytics Dashboard',
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      max_tokens: maxTokens,
      temperature,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenRouter API error ${res.status}: ${err}`);
  }

  const data = await res.json();
  let content = data.choices?.[0]?.message?.content?.trim() || '';

  // Clean markdown code blocks if present
  if (content.startsWith('```')) {
    content = content.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, '').trim();
  }

  // If content is empty, check reasoning field as fallback
  if (!content && data.choices?.[0]?.message?.reasoning) {
    content = data.choices[0].message.reasoning.trim();
  }

  return content;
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
    const { activity = [], stats = {}, heatmapGrid = [], username = 'Developer' } = req.body;

    // Build a concise context string from the data
    const recentActivity = activity.slice(0, 6).map((a) => `- ${a.text} ${a.repo} (${a.time})`).join('\n') || 'No recent activity.';

    // Last 14 days commit summary from heatmap
    const last14 = heatmapGrid.slice(-14);
    const totalLast14 = last14.reduce((s, d) => s + d.count, 0);
    const activeDays = last14.filter((d) => d.count > 0).length;
    const busiestDay = last14.reduce((best, d) => (d.count > (best?.count || 0) ? d : best), null);

    const context = `
Developer: ${username}
Stats today: ${stats.commitsToday || 0} commits, ${stats.openPRs || 0} open PRs, ${stats.totalRepos || 0} total repos
Last 14 days: ${totalLast14} total commits, ${activeDays}/14 active days${busiestDay?.count > 0 ? `, busiest day: ${busiestDay.date} (${busiestDay.count} commits)` : ''}

Recent GitHub activity:
${recentActivity}
`.trim();

    const messages = [
      {
        role: 'system',
        content: `You are a concise developer productivity assistant built into a developer dashboard called GitLytics. 
Analyze the provided GitHub activity data and write a SHORT (2-3 sentences) personalized insight for the developer.
Be encouraging, specific, and actionable. Mention specific repos or patterns you see.

CRITICAL: Respond ONLY with the final 2-3 sentences of conversational insight. Do NOT output any thinking, chain-of-thought, drafts, self-reflections, intro/outro text, or preambles. Start the response directly with the message to the developer (e.g., "Hey [Name]..."). Do not wrap in quotes. Plain text only.`,
      },
      {
        role: 'user',
        content: `Here is my GitHub activity data:\n\n${context}\n\nWrite a short productivity insight for me.`,
      },
    ];

    const apiKey = await getApiKeyForUser(req);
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
            assignee: 'JD'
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
          assignee: 'JD'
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
router.post('/verify-key', async (req, res) => {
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
        'HTTP-Referer': process.env.CLIENT_ORIGIN || 'http://localhost:5173',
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

export default router;
