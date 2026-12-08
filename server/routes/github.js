import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { syncCommits } from '../services/ragIngestionService.js';
import { getCache, setCache } from '../services/cacheService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Resolve log file path relative to this file, regardless of OS
const LOG_FILE = path.join(__dirname, '..', 'logs', 'debug.log');
const DEBUG = process.env.DEBUG === 'true';

const router = express.Router();

// Helper to make authenticated GitHub requests
// token is always req.providerToken, injected by requireToken middleware in server.js
async function githubFetch(url, token) {
  const res = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'GitLytics-App'
    }
  });
  if (!res.ok) {
    const err = await res.text();
    if (res.status === 403 || res.status === 429) {
      const resetTime = res.headers.get('x-ratelimit-reset');
      const resetDate = resetTime ? new Date(parseInt(resetTime, 10) * 1000).toLocaleTimeString() : 'shortly';
      throw new Error(`GitHub API rate limit reached. Resets at ${resetDate}.`);
    }
    throw new Error(`GitHub API error: ${res.status} - ${err}`);
  }
  return res.json();
}

// 1. Get authenticated user profile details
router.get('/profile', async (req, res) => {
  const token = req.providerToken;
  const userId = req.user?.id || 'anon';
  const cacheKey = `github_profile_${userId}`;
  const cached = getCache(cacheKey);
  if (cached) return res.json(cached);

  try {
    const profile = await githubFetch('https://api.github.com/user', token);
    const formatted = {
      username: profile.login,
      name: profile.name,
      avatar: profile.avatar_url,
      bio: profile.bio,
      email: profile.email,
      followers: profile.followers,
      public_repos: profile.public_repos,
      profile_url: profile.html_url
    };
    setCache(cacheKey, formatted, 600);
    res.json(formatted);
  } catch (err) {
    console.error('Error fetching GitHub profile:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 2. Get list of user repositories
router.get('/repos', async (req, res) => {
  const token = req.providerToken;
  const userId = req.user?.id || 'anon';
  const cacheKey = `github_repos_${userId}`;
  const cached = getCache(cacheKey);
  if (cached) return res.json(cached);

  try {
    const repos = await githubFetch('https://api.github.com/user/repos?sort=updated&per_page=50', token);
    const formatted = repos.map(repo => ({
      id: repo.id,
      name: repo.name,
      full_name: repo.full_name,
      description: repo.description,
      private: repo.private,
      stars: repo.stargazers_count,
      language: repo.language,
      url: repo.html_url,
      updated_at: repo.updated_at
    }));
    setCache(cacheKey, formatted, 600);
    res.json(formatted);
  } catch (err) {
    console.error('Error fetching GitHub repos:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 3. Get commit history for a specific repository
router.get('/commits', async (req, res) => {
  const token = req.providerToken;
  const userId = req.user?.id || 'anon';
  const repoFullName = req.query.repo; // e.g. "owner/repo"

  if (!repoFullName || typeof repoFullName !== 'string' || !/^[\w.-]+\/[\w.-]+$/.test(repoFullName)) {
    return res.status(400).json({ error: 'Query parameter "repo" must be a valid owner/repo.' });
  }

  const cacheKey = `github_commits_${userId}_${repoFullName}`;
  const cached = getCache(cacheKey);
  if (cached) return res.json(cached);

  try {
    const commits = await githubFetch(`https://api.github.com/repos/${repoFullName}/commits?per_page=30`, token);
    const formatted = commits.map(c => ({
      sha:     c.sha,
      message: c.commit.message,
      author:  c.commit.author.name,
      email:   c.commit.author.email,
      date:    c.commit.author.date,
      avatar:  c.author ? c.author.avatar_url : null,
      url:     c.html_url
    }));
    // Silently index commits into RAG — non-blocking, reuses already-fetched data
    syncCommits(req.user?.id || 'anon', formatted, repoFullName).catch(e => console.warn('[RAG] Commit index failed:', e.message));
    setCache(cacheKey, formatted, 300);
    res.json(formatted);
  } catch (err) {
    console.error(`Error fetching commits for ${repoFullName}:`, err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 4. Get comprehensive dashboard stats & activity feed
router.get('/dashboard', async (req, res) => {
  const token = req.providerToken;
  const userId = req.user?.id || 'anon';
  const cacheKey = `github_dashboard_${userId}`;
  const cached = getCache(cacheKey);
  if (cached) return res.json(cached);

  try {
    // A. Fetch profile to get username
    const profile = await githubFetch('https://api.github.com/user', token);
    const username = profile.login;

    // B. Fetch repos & user events in parallel
    const [repos, userEvents] = await Promise.all([
      githubFetch('https://api.github.com/user/repos?sort=updated&per_page=30', token).catch(() => []),
      githubFetch(`https://api.github.com/users/${username}/events?per_page=50`, token).catch(() => [])
    ]);

    // C. Fetch recent direct commits from the top 10 most recently updated repositories
    const topRepos = repos.slice(0, 10);
    const repoCommitsPromises = topRepos.map(repo =>
      githubFetch(`https://api.github.com/repos/${repo.full_name}/commits?per_page=20`, token)
        .then(commits => Array.isArray(commits) ? commits.map(c => ({
          sha: c.sha,
          message: c.commit?.message || 'Commit',
          author: c.author?.login || c.commit?.author?.name || '',
          date: c.commit?.author?.date || c.commit?.committer?.date || '',
          repo: repo.full_name,
        })) : [])
        .catch(() => [])
    );

    // Fetch repository events
    const repoEventsPromises = topRepos.slice(0, 5).map(repo =>
      githubFetch(`https://api.github.com/repos/${repo.full_name}/events?per_page=30`, token)
        .catch(() => [])
    );

    const [repoCommitsLists, repoEventsLists] = await Promise.all([
      Promise.all(repoCommitsPromises),
      Promise.all(repoEventsPromises)
    ]);

    const allDirectCommits = repoCommitsLists.flat();

    // Combine user events and repository events, removing duplicates by ID
    const allEvents = [...userEvents, ...repoEventsLists.flat()];
    const uniqueEventsMap = new Map();
    allEvents.forEach(e => {
      if (e && e.id) {
        uniqueEventsMap.set(e.id, e);
      }
    });

    const events = Array.from(uniqueEventsMap.values())
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    // D. Calculate today's date in UTC and local timezone
    const now = new Date();
    const todayUtcStr = now.toISOString().split('T')[0];
    const todayLocalYear = now.getFullYear();
    const todayLocalMonth = String(now.getMonth() + 1).padStart(2, '0');
    const todayLocalDate = String(now.getDate()).padStart(2, '0');
    const todayLocalStr = `${todayLocalYear}-${todayLocalMonth}-${todayLocalDate}`;

    const countedCommitShas = new Set();
    let commitsToday = 0;

    // 1. Check direct repository commits first (most accurate)
    allDirectCommits.forEach(c => {
      if (!c.date || countedCommitShas.has(c.sha)) return;
      const cDateUtc = c.date.split('T')[0];
      const cDateObj = new Date(c.date);
      const cLocalStr = `${cDateObj.getFullYear()}-${String(cDateObj.getMonth() + 1).padStart(2, '0')}-${String(cDateObj.getDate()).padStart(2, '0')}`;

      // Check author match
      const isUserAuthor = !c.author || c.author.toLowerCase() === username.toLowerCase() || c.author.toLowerCase().includes(username.toLowerCase());

      if (isUserAuthor && (cDateUtc === todayUtcStr || cLocalStr === todayLocalStr)) {
        countedCommitShas.add(c.sha);
        commitsToday++;
      }
    });

    // 2. Also check GitHub events for any additional PushEvents
    events.forEach(event => {
      if (event.type === 'PushEvent') {
        const evDate = event.created_at ? event.created_at.split('T')[0] : '';
        if (evDate === todayUtcStr || evDate === todayLocalStr) {
          if (Array.isArray(event.payload?.commits)) {
            event.payload.commits.forEach(c => {
              if (c.sha && !countedCommitShas.has(c.sha)) {
                countedCommitShas.add(c.sha);
                commitsToday++;
              }
            });
          } else if (event.payload?.size && event.payload.size > 0 && commitsToday === 0) {
            commitsToday += event.payload.size;
          }
        }
      }
    });

    // Count open PRs from events
    let openPRs = 0;
    events.forEach(event => {
      if (event.type === 'PullRequestEvent' && event.payload.action === 'opened') {
        openPRs++;
      }
    });

    // E. Formulate dynamic activity feed
    const activityItems = [];

    // Add direct commits to activity if recent
    allDirectCommits.slice(0, 10).forEach(c => {
      if (!c.date) return;
      const diffMs = now - new Date(c.date);
      const diffMins = Math.floor(diffMs / 60000);
      let time = 'Recent';
      if (diffMins < 60) time = `${Math.max(diffMins, 1)}m ago`;
      else {
        const diffHrs = Math.floor(diffMins / 60);
        if (diffHrs < 24) time = `${diffHrs}h ago`;
        else time = `${Math.floor(diffHrs / 24)}d ago`;
      }

      activityItems.push({
        type: 'PushEvent',
        text: `Committed "${c.message.slice(0, 40)}" to`,
        repo: c.repo,
        time,
        timestamp: new Date(c.date).getTime()
      });
    });

    // Add other event types (Stars, Issues, PRs)
    events
      .filter(event => ['WatchEvent', 'IssuesEvent', 'PullRequestEvent'].includes(event.type))
      .forEach(event => {
        const repo = event.repo?.name || 'repo';
        const diffMs = now - new Date(event.created_at);
        const diffMins = Math.floor(diffMs / 60000);
        let time = 'Recent';
        if (diffMins < 60) time = `${Math.max(diffMins, 1)}m ago`;
        else {
          const diffHrs = Math.floor(diffMins / 60);
          if (diffHrs < 24) time = `${diffHrs}h ago`;
          else time = `${Math.floor(diffHrs / 24)}d ago`;
        }

        let text = '';
        if (event.type === 'WatchEvent') {
          text = 'Starred repository';
        } else if (event.type === 'IssuesEvent') {
          text = `${event.payload.action === 'opened' ? 'Opened' : 'Closed'} issue #${event.payload.issue?.number || ''}: ${(event.payload.issue?.title || '').slice(0, 30)}... on`;
        } else if (event.type === 'PullRequestEvent') {
          text = `${event.payload.action === 'opened' ? 'Opened' : 'Merged'} PR #${event.payload.number || ''} on`;
        }

        activityItems.push({
          type: event.type,
          text,
          repo,
          time,
          timestamp: new Date(event.created_at).getTime()
        });
      });

    // Sort combined activity by newest first
    const formattedActivity = activityItems
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 10)
      .map(({ type, text, repo, time }) => ({ type, text, repo, time }));

    const result = {
      profile: {
        name: profile.name || profile.login,
        username: profile.login,
        avatar: profile.avatar_url,
        email: profile.email
      },
      stats: {
        commitsToday,
        openPRs,
        totalRepos: profile.public_repos || repos.length,
        followers: profile.followers || 0
      },
      activity: formattedActivity
    };

    setCache(cacheKey, result, 300);
    res.json(result);
  } catch (err) {
    console.error('Error fetching dashboard stats:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 5. Get commit heatmap data — daily commit counts for the last 16 weeks
router.get('/heatmap', async (req, res) => {
  const token = req.providerToken;
  const userId = req.user?.id || 'anon';
  const cacheKey = `github_heatmap_${userId}`;
  const cached = getCache(cacheKey);
  if (cached) return res.json(cached);

  try {
    const profile = await githubFetch('https://api.github.com/user', token);
    const username = profile.login;

    const [repos, pages] = await Promise.all([
      githubFetch('https://api.github.com/user/repos?sort=updated&per_page=30', token).catch(() => []),
      Promise.allSettled([
        githubFetch(`https://api.github.com/users/${username}/events?per_page=100&page=1`, token),
        githubFetch(`https://api.github.com/users/${username}/events?per_page=100&page=2`, token),
        githubFetch(`https://api.github.com/users/${username}/events?per_page=100&page=3`, token),
      ])
    ]);

    const userEvents = pages.flatMap((p) => (p.status === 'fulfilled' ? p.value : []));

    // Fetch direct commit history from top 10 repos to build comprehensive heatmap
    const topRepos = repos.slice(0, 10);
    const repoCommitsPromises = topRepos.map(repo =>
      githubFetch(`https://api.github.com/repos/${repo.full_name}/commits?per_page=50`, token)
        .then(commits => Array.isArray(commits) ? commits.map(c => ({
          sha: c.sha,
          date: c.commit?.author?.date || c.commit?.committer?.date || '',
          author: c.author?.login || c.commit?.author?.name || ''
        })) : [])
        .catch(() => [])
    );

    const repoEventsPromises = topRepos.slice(0, 5).map(repo =>
      githubFetch(`https://api.github.com/repos/${repo.full_name}/events?per_page=100`, token)
        .catch(() => [])
    );

    const [repoCommitsLists, repoEventsLists] = await Promise.all([
      Promise.all(repoCommitsPromises),
      Promise.all(repoEventsPromises)
    ]);

    const allDirectCommits = repoCommitsLists.flat();
    const allEvents = [...userEvents, ...repoEventsLists.flat()];

    // Build a map: 'YYYY-MM-DD' → commit count
    const commitMap = {};
    const recordedShas = new Set();

    // 1. Process direct commits
    allDirectCommits.forEach(c => {
      if (!c.date || recordedShas.has(c.sha)) return;
      const isUser = !c.author || c.author.toLowerCase() === username.toLowerCase() || c.author.toLowerCase().includes(username.toLowerCase());
      if (isUser) {
        recordedShas.add(c.sha);
        const day = c.date.split('T')[0];
        commitMap[day] = (commitMap[day] || 0) + 1;
      }
    });

    // 2. Process events
    allEvents.forEach(event => {
      if (event.type === 'PushEvent') {
        const day = event.created_at ? event.created_at.split('T')[0] : '';
        if (!day) return;
        if (Array.isArray(event.payload?.commits)) {
          event.payload.commits.forEach(c => {
            if (c.sha && !recordedShas.has(c.sha)) {
              recordedShas.add(c.sha);
              commitMap[day] = (commitMap[day] || 0) + 1;
            }
          });
        } else if (!commitMap[day]) {
          commitMap[day] = (commitMap[day] || 0) + (event.payload?.size || 1);
        }
      }
    });

    // Build 52-week grid (364 days), starting from today going back
    const grid = [];
    const today = new Date();
    const utcToday = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));

    for (let i = 363; i >= 0; i--) {
      const d = new Date(utcToday);
      d.setUTCDate(utcToday.getUTCDate() - i);
      const key = d.toISOString().split('T')[0];
      grid.push({ date: key, count: commitMap[key] || 0 });
    }

    const result = { grid, username };
    setCache(cacheKey, result, 3600);
    res.json(result);
  } catch (err) {
    console.error('Error fetching heatmap data:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
