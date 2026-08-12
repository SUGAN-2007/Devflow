import express from 'express';
import { supabase } from '../supabase.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
const router = express.Router();

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

// Free model — no cost, automatically routes to available free models
const MODEL = 'openrouter/free';

async function callOpenRouter(messages, maxTokens = 1000) {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not defined in the server environment');
  }

  const res = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'http://localhost:5173',
      'X-Title': 'GitLytics Dashboard',
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      max_tokens: maxTokens,
      temperature: 0.7,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenRouter API error ${res.status}: ${err}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim() || '';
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

    const summary = await callOpenRouter(messages);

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
    console.error('AI summary error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/ai/commit-analysis
 * Body: { commits: [{ message, date, repo }] }
 * Returns a brief analysis of commit quality and patterns.
 */
router.post('/commit-analysis', async (req, res) => {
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

    const analysis = await callOpenRouter(messages, 300);
    res.json({ analysis, model: MODEL });
  } catch (err) {
    console.error('Commit analysis error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/ai/generate-notes
 * Body: { prompt }
 * Generates a structured markdown note based on the user's prompt.
 */
router.post('/generate-notes', async (req, res) => {
  const { prompt } = req.body;
  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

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
      { role: 'user', content: `Prompt: ${prompt}` }
    ];

    const outputText = await callOpenRouter(messages, 1000);

    const titleMatch = outputText.match(/\[TITLE\]\s*([\s\S]*?)\s*\[TAGS\]/i) || outputText.match(/TITLE:?\s*([\s\S]*?)\s*TAGS/i);
    const tagsMatch = outputText.match(/\[TAGS\]\s*([\s\S]*?)\s*\[CONTENT\]/i) || outputText.match(/TAGS:?\s*([\s\S]*?)\s*CONTENT/i);
    const contentMatch = outputText.match(/\[CONTENT\]\s*([\s\S]*)$/i) || outputText.match(/CONTENT:?\s*([\s\S]*)$/i);

    const title = titleMatch ? titleMatch[1].trim() : 'AI Note';
    const tags = tagsMatch ? tagsMatch[1].split(',').map(t => t.trim().toLowerCase()).filter(Boolean) : ['general'];
    const content = contentMatch ? contentMatch[1].trim() : '';

    res.json({ title, tags, content });
  } catch (err) {
    console.error('AI generate note error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/ai/generate-tasks
 * Body: { prompt }
 * Generates a Kanban task set divided by "todo", "in-progress", and "done" (end).
 */
router.post('/generate-tasks', async (req, res) => {
  const { prompt } = req.body;
  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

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
      { role: 'user', content: `Prompt: ${prompt}` }
    ];

    const outputText = await callOpenRouter(messages, 1000);
    
    // Clean up markdown codeblocks if AI wraps it
    let cleanJson = outputText.trim();
    if (cleanJson.startsWith('```json')) {
      cleanJson = cleanJson.substring(7);
    }
    if (cleanJson.startsWith('```')) {
      cleanJson = cleanJson.substring(3);
    }
    if (cleanJson.endsWith('```')) {
      cleanJson = cleanJson.substring(0, cleanJson.length - 3);
    }
    cleanJson = cleanJson.trim();

    const result = JSON.parse(cleanJson);
    res.json(result);
  } catch (err) {
    console.error('AI generate tasks error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/ai/chat-note
 * Body: { noteTitle, noteContent, messages }
 * Context-aware chat with AI about a specific note.
 */
router.post('/chat-note', async (req, res) => {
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

    const reply = await callOpenRouter(chatMessages, 800);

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

    res.json({ summary, model: MODEL });
  } catch (err) {
    console.error('AI summary error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/ai/commit-analysis
 * Body: { commits: [{ message, date, repo }] }
 * Returns a brief analysis of commit quality and patterns.
 */
router.post('/commit-analysis', async (req, res) => {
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

    const analysis = await callOpenRouter(messages, 300);
    res.json({ analysis, model: MODEL });
  } catch (err) {
    console.error('Commit analysis error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/ai/generate-notes
 * Body: { prompt }
 * Generates a structured markdown note based on the user's prompt.
 */
router.post('/generate-notes', async (req, res) => {
  const { prompt } = req.body;
  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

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
      { role: 'user', content: `Prompt: ${prompt}` }
    ];

    const outputText = await callOpenRouter(messages, 1000);

    const titleMatch = outputText.match(/\[TITLE\]\s*([\s\S]*?)\s*\[TAGS\]/i) || outputText.match(/TITLE:?\s*([\s\S]*?)\s*TAGS/i);
    const tagsMatch = outputText.match(/\[TAGS\]\s*([\s\S]*?)\s*\[CONTENT\]/i) || outputText.match(/TAGS:?\s*([\s\S]*?)\s*CONTENT/i);
    const contentMatch = outputText.match(/\[CONTENT\]\s*([\s\S]*)$/i) || outputText.match(/CONTENT:?\s*([\s\S]*)$/i);

    const title = titleMatch ? titleMatch[1].trim() : 'AI Note';
    const tags = tagsMatch ? tagsMatch[1].split(',').map(t => t.trim().toLowerCase()).filter(Boolean) : ['general'];
    const content = contentMatch ? contentMatch[1].trim() : '';

    res.json({ title, tags, content });
  } catch (err) {
    console.error('AI generate note error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/ai/generate-tasks
 * Body: { prompt }
 * Generates a Kanban task set divided by "todo", "in-progress", and "done" (end).
 */
router.post('/generate-tasks', async (req, res) => {
  const { prompt } = req.body;
  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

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
      { role: 'user', content: `Prompt: ${prompt}` }
    ];

    const outputText = await callOpenRouter(messages, 1000);
    
    // Clean up markdown codeblocks if AI wraps it
    let cleanJson = outputText.trim();
    if (cleanJson.startsWith('```json')) {
      cleanJson = cleanJson.substring(7);
    }
    if (cleanJson.startsWith('```')) {
      cleanJson = cleanJson.substring(3);
    }
    if (cleanJson.endsWith('```')) {
      cleanJson = cleanJson.substring(0, cleanJson.length - 3);
    }
    cleanJson = cleanJson.trim();

    const result = JSON.parse(cleanJson);
    res.json(result);
  } catch (err) {
    console.error('AI generate tasks error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/ai/chat-note
 * Body: { noteTitle, noteContent, messages }
 * Context-aware chat with AI about a specific note.
 */
router.post('/chat-note', async (req, res) => {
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

    const reply = await callOpenRouter(chatMessages, 800);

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
    console.error('AI chat note error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/ai/generate-events
 * Body: { prompt, currentDate }
 * Generates structured events and tasks based on a natural language prompt.
 */
router.post('/generate-events', async (req, res) => {
  const { prompt, currentDate = new Date().toISOString().split('T')[0] } = req.body;
  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  try {
    const systemPrompt = `You are a helpful software engineering assistant built into a calendar and planner app.
The user wants you to schedule calendar events and tasks based on their natural language description.
Today's date is: ${currentDate}. 

CRITICAL TIME/DATE RESOLUTION RULES:
1. "tomorrow" means EXACTLY 1 day after today's date (${currentDate}). Do NOT shift it by 2 days.
2. "today" means EXACTLY today's date (${currentDate}).
3. All relative dates (like "next Monday", "in 3 days", etc.) must be calculated precisely starting from ${currentDate}.
4. "Start Time" and "End Time" MUST be output in 12-hour clock format with AM/PM (e.g., '2:00 PM', '11:00 AM', '5:00 PM'). Do NOT use 24-hour military format (do not use '14:00' or '17:00').
5. If the user's prompt did not explicitly mention details or context for a description, leave the Description field completely blank (e.g. format it as "Title | Date | Start Time | End Time |" with nothing after the final pipe character). Do NOT generate placeholder or fallback descriptions. Do NOT leave the entire event or response empty.

You must parse the prompt and return EXACTLY in the following plain text format:

[EVENTS]
List the parsed events. Start each event with a dash (-), followed by details separated by vertical pipes (|) in this format:
- Title | Date (YYYY-MM-DD) | Start Time | End Time | Description
If the user didn't mention events, leave this section empty.

[TASKS]
List the parsed tasks. Start each task with a dash (-), followed by details separated by vertical pipes (|) in this format:
- Title | Date (YYYY-MM-DD) | Priority (high/medium/low) | Tags (comma separated list)
If the user didn't mention tasks, leave this section empty.

CRITICAL: Return only the plain text sections with [EVENTS] and [TASKS] delimiters. Do not write introductory text, chat text, or code block formatting.`;

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Prompt: ${prompt}` }
    ];

    console.log('=== AI INPUT (MESSAGES) ===');
    console.log(JSON.stringify(messages, null, 2));
    
    const outputText = await callOpenRouter(messages, 800);

    console.log('=== AI OUTPUT (RESPONSE) ===');
    console.log(outputText);
    console.log('============================');

    const eventsMatch = outputText.match(/\[EVENTS\]\s*([\s\S]*?)\s*\[TASKS\]/i) || outputText.match(/EVENTS:?\s*([\s\S]*?)\s*TASKS/i);
    const tasksMatch = outputText.match(/\[TASKS\]\s*([\s\S]*)$/i) || outputText.match(/TASKS:?\s*([\s\S]*)$/i);

    const eventsText = eventsMatch ? eventsMatch[1].trim() : '';
    const tasksText = tasksMatch ? tasksMatch[1].trim() : '';

    const events = [];
    eventsText.split('\n').forEach(line => {
      if (line.trim().startsWith('- ')) {
        const cleanLine = line.trim().slice(2);
        const parts = cleanLine.split('|').map(p => p.trim());
        if (parts[0] && parts[1]) {
          events.push({
            title: parts[0],
            event_date: parts[1],
            start_time: parts[2] || '',
            end_time: parts[3] || '',
            description: parts[4] || ''
          });
        }
      }
    });

    const tasks = [];
    tasksText.split('\n').forEach(line => {
      if (line.trim().startsWith('- ')) {
        const cleanLine = line.trim().slice(2);
        const parts = cleanLine.split('|').map(p => p.trim());
        if (parts[0] && parts[1]) {
          tasks.push({
            title: parts[0],
            due_date: parts[1],
            priority: parts[2] || 'medium',
            tags: parts[3] ? parts[3].split(',').map(t => t.trim()).filter(Boolean) : [],
            colId: 'todo',
            assignee: 'JD'
          });
        }
      }
    });

    res.json({ events, tasks });
  } catch (err) {
    console.error('AI generate events error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

export default router;
