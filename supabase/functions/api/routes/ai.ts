import { authenticateUser } from "../middleware/auth.ts";
import { supabase } from "../supabase.ts";
import { retrieveContext, formatContextForPrompt } from "../services/ragRetrievalService.ts";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = "openrouter/auto";

async function getApiKeyForUser(req: Request, userId?: string, customKey?: string | null): Promise<string> {
  if (customKey && customKey.trim()) return customKey.trim();
  const headerKey = req.headers.get("x-openrouter-key");
  if (headerKey && headerKey.trim()) return headerKey.trim();

  if (userId) {
    try {
      const { data } = await supabase
        .from("settings")
        .select("openrouter_api_key")
        .eq("user_id", userId)
        .maybeSingle();
      if (data?.openrouter_api_key?.trim()) {
        return data.openrouter_api_key.trim();
      }
    } catch (e: any) {
      console.warn("Could not fetch user OpenRouter key from DB:", e.message);
    }
  }

  return (Deno.env.get("OPENROUTER_API_KEY") || "").trim();
}

function safeParseJson(outputText: string) {
  let clean = (outputText || "").trim();
  if (clean.includes("```")) {
    clean = clean.replace(/```json/gi, "").replace(/```/g, "").trim();
  }
  const firstBrace = clean.indexOf("{");
  const lastBrace = clean.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    clean = clean.substring(firstBrace, lastBrace + 1);
  }
  return JSON.parse(clean);
}

const REASONING_LEAK_RE = /\b(?:we need|need count words|let's draft|let's count|must adhere|rule says|count:\s*sentence|total maybe|use exact bold labels|ensure no title|format strictly|the instruction says)\b/i;

function cleanAiResponse(rawContent: string): string {
  if (!rawContent || typeof rawContent !== "string") return "";
  let clean = rawContent.trim();

  clean = clean.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  clean = clean.replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, "").trim();
  clean = clean.replace(/<(?:think|reasoning)>[\s\S]*$/gi, "").trim();

  if (clean.startsWith("```")) {
    clean = clean.replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/i, "").trim();
  }

  // Filter out moderation model artifacts
  if (/^user safety:\s*safe/i.test(clean)) {
    return "";
  }

  // Strip trailing word-count / self-review commentary
  clean = clean.replace(/(?:\n\s*|\s+)(?:word count check|word count:|sentence \d+:|need under \d+|count:\s*sentence|let's count|total maybe|use exact bold labels|ensure no title)[\s\S]*$/i, "").trim();

  if (/^(?:let me|i need|we need|to write|first,|thinking:|thought:|okay,|looking at|based on|the user|format:|format strictly|draft:|plan:|let's draft|let's analyze|must adhere|rule says|need count)/i.test(clean) || REASONING_LEAK_RE.test(clean)) {
    const draftMatch = clean.match(/(?:Draft|Final (?:response|output|summary)|Here is (?:the|your) (?:summary|report):?):?\s*(?:~?\d+\s*words\.?)?\s*["']?([\s\S]+?)(?:["']\s*$|$)/i);
    if (draftMatch && draftMatch[1] && !REASONING_LEAK_RE.test(draftMatch[1])) {
      clean = draftMatch[1].trim();
    } else {
      const paragraphs = clean.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
      const filtered = paragraphs.filter(
        (p) => !/^(?:let me|i need|we need|to write|first,|thinking:|thought:|okay,|looking at|based on|the user|format:|format strictly|plan:|draft:|word count|good\.|need )/i.test(p) && !REASONING_LEAK_RE.test(p)
      );
      clean = filtered.length > 0 ? filtered.join("\n\n").trim() : "";
    }
  }

  // Strip prompt placeholder bracket artifacts
  clean = clean.replace(/\[(?:1\s*inspiring sentence|inspiring sentence|feedback on|0 of \d+|1-2 high-impact|specific feedback)[\s\S]*?\]/gi, "").trim();
  clean = clean.replace(/^["']+|["']+$/g, "").trim();

  if (!clean || REASONING_LEAK_RE.test(clean)) {
    return "";
  }

  return clean;
}

function buildFallbackReport(
  type: string,
  { commitsToday, tasksDone, tasksPending, habitsDone, totalHabits }: { commitsToday: number; tasksDone: number; tasksPending: number; habitsDone: number; totalHabits: number }
): string {
  if (type === "weekly") {
    return [
      `- **Velocity:** ${commitsToday} commit(s) pushed today with ${tasksDone} task(s) completed and ${tasksPending} pending in the backlog.`,
      `- **Habits:** ${habitsDone} of ${totalHabits} routine(s) logged today—consistency in daily check-ins compounds weekly output.`,
      `- **Top Achievement:** Maintained active project tracking across commits, tasks, and routines.`,
      `- **Next Week Focus:** Prioritize closing high-impact backlog items and keeping commit cadence steady.`,
    ].join("\n");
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

async function callOpenRouter(
  messages: any[],
  maxTokens = 1000,
  temperature = 0.1,
  userApiKey: string | null = null
): Promise<string> {
  const apiKey = (userApiKey || Deno.env.get("OPENROUTER_API_KEY") || "").trim();
  if (!apiKey) {
    const error: any = new Error(
      "An OpenRouter API key is required to use AI features. Please configure your key in settings."
    );
    error.code = "OPENROUTER_KEY_REQUIRED";
    throw error;
  }

  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://gitlytics.app",
      "X-Title": "GitLytics Edge",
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
  const content = data.choices?.[0]?.message?.content?.trim() || "";
  if (!content) {
    return "";
  }

  return cleanAiResponse(content);
}

function handleAiError(err: any): Response {
  console.error("AI error:", err.message);
  if (
    err.code === "OPENROUTER_KEY_REQUIRED" ||
    err.message?.includes("OPENROUTER_KEY_REQUIRED") ||
    err.message?.includes("OpenRouter API key is required")
  ) {
    return new Response(
      JSON.stringify({ error: "OPENROUTER_KEY_REQUIRED", message: err.message }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }
  return new Response(JSON.stringify({ error: "Internal server error" }), {
    status: 500,
    headers: { "Content-Type": "application/json" },
  });
}

export async function handleAiRoute(req: Request, path: string): Promise<Response> {
  // 1. Verify key endpoint: POST /api/ai/verify-key or /ai/verify-key
  if (path === "/verify-key" && req.method === "POST") {
    try {
      const body = await req.json().catch(() => ({}));
      const keyToTest = body.apiKey?.trim() || req.headers.get("x-openrouter-key")?.trim();

      if (!keyToTest) {
        return new Response(
          JSON.stringify({ valid: false, error: "No API key provided to verify." }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      const response = await fetch("https://openrouter.ai/api/v1/auth/key", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${keyToTest}`,
          "HTTP-Referer": "https://gitlytics.app",
          "X-Title": "GitLytics Dashboard",
        },
      });

      if (response.ok) {
        const data = await response.json();
        return new Response(JSON.stringify({ valid: true, info: data.data || data }), {
          headers: { "Content-Type": "application/json" },
        });
      }

      let errorMsg = "Invalid API Key or verification failed.";
      try {
        const errorData = await response.json();
        if (errorData.error?.message) {
          errorMsg = errorData.error.message;
        }
      } catch {}

      return new Response(JSON.stringify({ valid: false, error: errorMsg }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error verifying OpenRouter API key:", err.message);
      return new Response(
        JSON.stringify({ valid: false, error: "Connection error while verifying key with OpenRouter." }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }
  }

  // All subsequent AI routes require user authentication
  const user = await authenticateUser(req);

  // 2. Summary: POST /api/ai/summary or /ai/summary
  if (path === "/summary" && req.method === "POST") {
    try {
      const body = await req.json();
      const { activity = [], stats = {}, heatmapGrid = [], username = "Developer" } = body;

      const recentActivity =
        activity.slice(0, 8).map((a: any) => `- ${a.text} ${a.repo}`).join("\n") ||
        "No recent activity.";

      const context = `
Developer: ${username}
Commits Analyzed: ${stats.commitsToday || 0}
Open PRs: ${stats.openPRs || 0}
Total Repositories: ${stats.totalRepos || 0}

Recent GitHub activity:
${recentActivity}
`.trim();

      const apiKey = await getApiKeyForUser(req, user.id);

      // RAG Retrieval
      let ragContext = "";
      try {
        const chunks = await retrieveContext(
          user.id,
          "commits tasks notes productivity work completed",
          { matchCount: 5, apiKey }
        );
        ragContext = formatContextForPrompt(chunks);
      } catch (ragErr: any) {
        console.warn("[RAG] Context retrieval skipped:", ragErr.message);
      }

      const messages = [
        {
          role: "system",
          content: `You are a concise developer productivity assistant built into a developer dashboard called GitLytics. 
Analyze the provided GitHub activity data and write a SHORT (2-3 sentences) personalized insight for the developer.
Be encouraging, specific, and actionable. Pay close attention to recent commits and activity on specific repositories.${
            ragContext
              ? `\n\nAdditional context from the developer's work history:\n${ragContext}\n\nUse this context to make your insight more specific where relevant.`
              : ""
          }

CRITICAL RULES:
1. Do NOT mention or include ANY specific dates, days of the week, calendar times, or temporal references (such as "today", "yesterday", "tomorrow", "this week", "past 14 days", "recently", or specific dates/times) anywhere in your response.
2. Focus purely on technical accomplishments, repository momentum, task progress, and constructive development recommendations.
3. Respond ONLY with the final 2-3 sentences of conversational insight. Do NOT output any thinking, chain-of-thought, drafts, self-reflections, intro/outro text, or preambles. Start the response directly with the message to the developer (e.g., "Hey [Name]..."). Do not wrap in quotes. Plain text only.`,
        },
        {
          role: "user",
          content: `Here is my GitHub activity data:\n\n${context}\n\nWrite a short productivity insight for me based on my work. Do not mention any dates or times.`,
        },
      ];

      const summary = await callOpenRouter(messages, 1000, 0.1, apiKey);

      try {
        await supabase.from("settings").upsert(
          {
            user_id: user.id,
            ai_summary: summary,
          },
          { onConflict: "user_id" }
        );
      } catch (dbErr: any) {
        console.error("Failed to save generated summary to DB:", dbErr.message);
      }

      return new Response(JSON.stringify({ summary, model: MODEL }), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      return handleAiError(err);
    }
  }

  // 3. Commit Analysis: POST /api/ai/commit-analysis or /ai/commit-analysis
  if (path === "/commit-analysis" && req.method === "POST") {
    try {
      const { commits = [] } = await req.json();
      if (commits.length === 0) {
        return new Response(JSON.stringify({ analysis: "No commits to analyze yet." }), {
          headers: { "Content-Type": "application/json" },
        });
      }

      const commitList = commits
        .slice(0, 10)
        .map((c: any, i: number) => `${i + 1}. [${c.repo}] ${c.message}`)
        .join("\n");

      const messages = [
        {
          role: "system",
          content:
            "You are a senior code reviewer analyzing commit messages for a developer dashboard. Keep responses to 2-3 sentences. Be specific and constructive. No markdown.",
        },
        {
          role: "user",
          content: `Analyze these recent commit messages and give brief feedback on quality and patterns:\n\n${commitList}`,
        },
      ];

      const apiKey = await getApiKeyForUser(req, user.id);
      const analysis = await callOpenRouter(messages, 300, 0.1, apiKey);

      return new Response(JSON.stringify({ analysis, model: MODEL }), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      return handleAiError(err);
    }
  }

  // 4. Generate Notes: POST /api/ai/generate-notes or /ai/generate-notes
  if (path === "/generate-notes" && req.method === "POST") {
    try {
      const { prompt } = await req.json();
      if (!prompt || typeof prompt !== "string") {
        return new Response(JSON.stringify({ error: "Valid prompt string is required" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const cleanPrompt = prompt.slice(0, 4000);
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
        { role: "system", content: systemPrompt },
        { role: "user", content: `Prompt: ${cleanPrompt}` },
      ];

      const apiKey = await getApiKeyForUser(req, user.id);
      const outputText = await callOpenRouter(messages, 1000, 0.1, apiKey);

      const titleMatch =
        outputText.match(/\[TITLE\]\s*([\s\S]*?)\s*\[TAGS\]/i) ||
        outputText.match(/TITLE:?\s*([\s\S]*?)\s*TAGS/i);
      const tagsMatch =
        outputText.match(/\[TAGS\]\s*([\s\S]*?)\s*\[CONTENT\]/i) ||
        outputText.match(/TAGS:?\s*([\s\S]*?)\s*CONTENT/i);
      const contentMatch =
        outputText.match(/\[CONTENT\]\s*([\s\S]*)$/i) ||
        outputText.match(/CONTENT:?\s*([\s\S]*)$/i);

      const title = titleMatch ? titleMatch[1].trim() : "AI Note";
      const tags = tagsMatch
        ? tagsMatch[1]
            .split(",")
            .map((t: string) => t.trim().toLowerCase())
            .filter(Boolean)
        : ["general"];
      const content = contentMatch ? contentMatch[1].trim() : "";

      return new Response(JSON.stringify({ title, tags, content }), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      return handleAiError(err);
    }
  }

  // 5. Generate Tasks: POST /api/ai/generate-tasks or /ai/generate-tasks
  if (path === "/generate-tasks" && req.method === "POST") {
    try {
      const { prompt } = await req.json();
      if (!prompt || typeof prompt !== "string") {
        return new Response(JSON.stringify({ error: "Valid prompt string is required" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const cleanPrompt = prompt.slice(0, 4000);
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

CRITICAL: Return ONLY valid, parseable JSON. Do not include any markdown block syntax around the JSON. Just the raw JSON object string.`;

      const messages = [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Prompt: ${cleanPrompt}` },
      ];

      const apiKey = await getApiKeyForUser(req, user.id);
      const outputText = await callOpenRouter(messages, 1000, 0.1, apiKey);
      const result = safeParseJson(outputText);

      return new Response(JSON.stringify(result), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      return handleAiError(err);
    }
  }

  // 6. Chat Note: POST /api/ai/chat-note or /ai/chat-note
  if (path === "/chat-note" && req.method === "POST") {
    try {
      const { noteTitle = "Untitled Note", noteContent = "", messages = [] } = await req.json();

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
        { role: "system", content: systemPrompt },
        ...messages.map((m: any) => ({ role: m.role, content: m.content })),
      ];

      const apiKey = await getApiKeyForUser(req, user.id);
      const reply = await callOpenRouter(chatMessages, 800, 0.1, apiKey);

      const replyMatch =
        reply.match(/\[REPLY\]\s*([\s\S]*?)\s*\[UPDATED_TITLE\]/i) ||
        reply.match(/REPLY:?\s*([\s\S]*?)\s*UPDATED_TITLE/i);
      const titleMatch =
        reply.match(/\[UPDATED_TITLE\]\s*([\s\S]*?)\s*\[UPDATED_CONTENT\]/i) ||
        reply.match(/UPDATED_TITLE:?\s*([\s\S]*?)\s*UPDATED_CONTENT/i);
      const contentMatch =
        reply.match(/\[UPDATED_CONTENT\]\s*([\s\S]*)$/i) ||
        reply.match(/UPDATED_CONTENT:?\s*([\s\S]*)$/i);

      const replyText = replyMatch ? replyMatch[1].trim() : reply.trim();
      const updatedTitle = titleMatch ? titleMatch[1].trim() : noteTitle;
      const updatedContent = contentMatch ? contentMatch[1].trim() : "OMIT";

      if (updatedContent === "OMIT") {
        return new Response(JSON.stringify({ reply: replyText }), {
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response(
        JSON.stringify({ reply: replyText, updatedTitle, updatedContent }),
        { headers: { "Content-Type": "application/json" } }
      );
    } catch (err: any) {
      return handleAiError(err);
    }
  }

  // 7. Generate Events: POST /api/ai/generate-events or /ai/generate-events
  if (path === "/generate-events" && req.method === "POST") {
    try {
      const { prompt, currentDate = new Date().toISOString().split("T")[0] } = await req.json();
      if (!prompt || typeof prompt !== "string") {
        return new Response(JSON.stringify({ error: "Valid prompt string is required" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const cleanPrompt = prompt.slice(0, 4000);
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
   - If the user does NOT specify a specific time, set Start Time to "All Day" and End Time to "".
3. Output format must be strictly plain text with section headers [EVENTS] and [TASKS]:

[EVENTS]
- Title | Date (YYYY-MM-DD) | Start Time | End Time | Description

[TASKS]
- Title | Date (YYYY-MM-DD) | Priority (high/medium/low) | Tags (comma separated list)

If there are no events, keep [EVENTS] empty. If there are no tasks, keep [TASKS] empty.
CRITICAL: Do NOT include introductory text, explanations, or code blocks. Plain text only.`;

      const messages = [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Prompt: ${cleanPrompt}` },
      ];

      const apiKey = await getApiKeyForUser(req, user.id);
      const outputText = await callOpenRouter(messages, 1000, 0.1, apiKey);

      const events: any[] = [];
      const tasks: any[] = [];

      const eventsMatch =
        outputText.match(/\[EVENTS\]\s*([\s\S]*?)(?:\[TASKS\]|$)/i) ||
        outputText.match(/EVENTS:?\s*([\s\S]*?)(?:TASKS:?|$)/i);
      const tasksMatch =
        outputText.match(/\[TASKS\]\s*([\s\S]*)$/i) ||
        outputText.match(/TASKS:?\s*([\s\S]*)$/i);

      const eventsText = eventsMatch ? eventsMatch[1].trim() : "";
      const tasksText = tasksMatch ? tasksMatch[1].trim() : "";

      eventsText.split("\n").forEach((line: string) => {
        const clean = line.replace(/^[-\*\•\d\.]+\s*/, "").trim();
        if (clean.includes("|")) {
          const parts = clean.split("|").map((p) => p.trim());
          if (parts[0]) {
            events.push({
              title: parts[0],
              event_date: parts[1] || currentDate,
              start_time: parts[2] || "",
              end_time: parts[3] || "",
              description: parts[4] || "",
            });
          }
        }
      });

      tasksText.split("\n").forEach((line: string) => {
        const clean = line.replace(/^[-\*\•\d\.]+\s*/, "").trim();
        if (clean.includes("|")) {
          const parts = clean.split("|").map((p) => p.trim());
          if (parts[0]) {
            tasks.push({
              title: parts[0],
              due_date: parts[1] || currentDate,
              priority: parts[2] || "medium",
              tags: parts[3] ? parts[3].split(",").map((t) => t.trim()).filter(Boolean) : [],
              colId: "todo",
              assignee: "JD",
            });
          }
        }
      });

      // Heuristic fallback
      if (events.length === 0 && tasks.length === 0) {
        const lowerPrompt = prompt.toLowerCase();
        let targetDate = currentDate;
        if (lowerPrompt.includes("tomorrow")) {
          const d = new Date(currentDate);
          d.setDate(d.getDate() + 1);
          targetDate = d.toISOString().split("T")[0];
        }

        const timeMatch = prompt.match(/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b/i);
        const extractedTime = timeMatch ? timeMatch[1] : "";

        let title = prompt
          .replace(
            /\b(tooday|today|tomorrow|schedule|add|remind me to|create|i have a|i have an)\b/gi,
            ""
          )
          .trim();
        if (!title) title = prompt.trim();
        title = title.charAt(0).toUpperCase() + title.slice(1);

        const isTaskKeyword = /\b(task|todo|remind|review|write|fix|build|deploy|update|test)\b/i.test(
          lowerPrompt
        );

        if (isTaskKeyword) {
          tasks.push({
            title,
            due_date: targetDate,
            priority: "medium",
            tags: ["ai-scheduled"],
            colId: "todo",
            assignee: "JD",
          });
        } else {
          events.push({
            title,
            event_date: targetDate,
            start_time: extractedTime,
            end_time: "",
            description: `Scheduled from prompt: "${prompt}"`,
          });
        }
      }

      return new Response(JSON.stringify({ events, tasks }), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      return handleAiError(err);
    }
  }

  // 8. Fetch Saved Report: GET /api/ai/report?type=daily
  if (path === "/report" && req.method === "GET") {
    try {
      const url = new URL(req.url);
      const type = url.searchParams.get("type") || "daily";
      const today = new Date().toISOString().split("T")[0];

      const { data, error } = await supabase
        .from("ai_reports")
        .select("id, user_id, type, report_date, content, metadata, created_at")
        .eq("user_id", user.id)
        .eq("type", type)
        .eq("report_date", today)
        .maybeSingle();

      if (error && error.code !== "PGRST116") {
        console.error("Error fetching saved report:", error.message);
      }

      return new Response(JSON.stringify({ report: data || null }), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      return handleAiError(err);
    }
  }

  // 9. Generate Report: POST /api/ai/report/generate
  if (path === "/report/generate" && req.method === "POST") {
    try {
      const body = await req.json().catch(() => ({}));
      const {
        type = "daily",
        stats = {},
        activity = [],
        commitsToday,
        tasksDoneToday,
        habitsDoneToday,
        username = "Developer",
      } = body;
      const today = new Date().toISOString().split("T")[0];

      const [tasksRes, habitsRes, settingsRes] = await Promise.all([
        supabase.from("tasks").select("id, col_id, created_at, due_date").eq("user_id", user.id),
        supabase.from("habits").select("id").eq("user_id", user.id),
        supabase.from("settings").select("habit_logs").eq("user_id", user.id).maybeSingle(),
      ]);

      const actualCommitsToday = commitsToday !== undefined 
        ? Number(commitsToday) 
        : Number(stats?.commitsToday || 0);

      const allTasks = tasksRes.data || [];
      const dbDoneToday = allTasks.filter((t: any) => {
        const isDone = (t.col_id === "done" || t.colId === "done");
        if (!isDone) return false;
        const isCreatedToday = t.created_at && t.created_at.startsWith(today);
        const isDueToday = t.due_date && t.due_date.startsWith(today);
        return isCreatedToday || isDueToday;
      }).length;

      const actualTasksDone = tasksDoneToday !== undefined ? Number(tasksDoneToday) : dbDoneToday;
      const actualTasksPending = allTasks.filter((t: any) => t.col_id !== "done").length;

      const todayHabitLogs = settingsRes.data?.habit_logs?.[today] || {};
      const dbHabitsLoggedToday = Object.values(todayHabitLogs).filter(Boolean).length;
      const actualHabitsDone = habitsDoneToday !== undefined ? Number(habitsDoneToday) : dbHabitsLoggedToday;
      const totalHabitsCount = (habitsRes.data || []).length;

      const recentActivity = (activity || []).slice(0, 5).map((a: any) => `- ${a.text || ''} (${a.repo || ''})`).filter(Boolean).join('\n');

      const prompt =
        type === "daily"
          ? `GitLytics AI: Write a concise, motivating daily developer productivity report for ${username}.
Metrics today:
- Commits pushed today: ${actualCommitsToday}
- Tasks completed today: ${actualTasksDone} (Pending backlog: ${actualTasksPending})
- Habits logged today: ${actualHabitsDone} (Total routines: ${totalHabitsCount})
${recentActivity ? `Recent activity:\n${recentActivity}` : ''}

Output ONLY the final report using this exact structure (no preamble, no analysis, no word counts, no quotes):
One short inspiring sentence summarizing today's exact momentum based on ${actualCommitsToday} commit(s) pushed and ${actualTasksDone} task(s) done.
- **Productivity:** Specific feedback analyzing the ${actualCommitsToday} commit(s) pushed and ${actualTasksDone} task(s) done (${actualTasksPending} pending).
- **Habits:** Feedback on ${actualHabitsDone} habits logged today out of ${totalHabitsCount} active routines.
- **Recommendation:** 1-2 high-impact technical recommendations for the next session.

Strictly adhere to the exact numbers. Keep under 130 words.`
          : `GitLytics AI: Write a weekly developer productivity summary for ${username}.
Metrics: Commits today: ${actualCommitsToday}, Tasks done today: ${actualTasksDone}, Pending tasks: ${actualTasksPending}, Habits logged: ${actualHabitsDone}.
Output ONLY the final report (no preamble, no analysis, under 180 words):
- **Velocity:** Code delivery & commit pace analysis based on ${actualCommitsToday} commits.
- **Habits:** Consistency and routine execution based on ${actualHabitsDone} habits.
- **Top Achievement:** Key milestone or technical win.
- **Next Week Focus:** Strategic engineering priorities.`;

      const apiKey = await getApiKeyForUser(req, user.id);
      const aiContent = await callOpenRouter(
        [
          {
            role: "system",
            content:
              "You are GitLytics AI, an encouraging developer productivity assistant. Output only the requested final report with zero reasoning, preamble, or word count commentary.",
          },
          { role: "user", content: prompt },
        ],
        1200,
        0.2,
        apiKey
      );

      const finalContent = aiContent || buildFallbackReport(type, {
        commitsToday: actualCommitsToday,
        tasksDone: actualTasksDone,
        tasksPending: actualTasksPending,
        habitsDone: actualHabitsDone,
        totalHabits: totalHabitsCount,
      });

      const { data: saved, error: saveErr } = await supabase
        .from("ai_reports")
        .upsert(
          {
            user_id: user.id,
            type,
            report_date: today,
            content: finalContent,
            metadata: {
              commits_today: actualCommitsToday,
              tasks_done: actualTasksDone,
              tasks_todo: actualTasksPending,
              habits_logged: actualHabitsDone,
              habits_total: totalHabitsCount,
            },
          },
          { onConflict: "user_id,type,report_date" }
        )
        .select("id, user_id, type, report_date, content, metadata, created_at")
        .single();

      if (saveErr) {
        console.error("Save report error:", saveErr.message);
        return new Response(
          JSON.stringify({ error: "Failed to save report" }),
          { status: 500, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(JSON.stringify({ report: saved }), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      return handleAiError(err);
    }
  }

  return new Response(JSON.stringify({ error: "Not Found" }), {
    status: 404,
    headers: { "Content-Type": "application/json" },
  });
}
