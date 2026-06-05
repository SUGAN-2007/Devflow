import express from 'express';
const router = express.Router();

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

// Free model — no cost, good quality for dev summaries
const MODEL = 'nvidia/nemotron-3-super-120b-a12b:free';

async function callOpenRouter(messages) {
  const apiKey = process.env.OPENROUTER_API_KEY;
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
      max_tokens: 300,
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
router.post('/summary', async (req, res) => {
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

    const analysis = await callOpenRouter(messages);
    res.json({ analysis, model: MODEL });
  } catch (err) {
    console.error('Commit analysis error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

export default router;
