import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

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
  try {
    const profile = await githubFetch('https://api.github.com/user', token);
    res.json({
      username: profile.login,
      name: profile.name,
      avatar: profile.avatar_url,
      bio: profile.bio,
      email: profile.email,
      followers: profile.followers,
      public_repos: profile.public_repos,
      profile_url: profile.html_url
    });
  } catch (err) {
    console.error('Error fetching GitHub profile:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 2. Get list of user repositories
router.get('/repos', async (req, res) => {
  const token = req.providerToken;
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
    res.json(formatted);
  } catch (err) {
    console.error('Error fetching GitHub repos:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 3. Get commit history for a specific repository
router.get('/commits', async (req, res) => {
  const token = req.providerToken;
  const repoFullName = req.query.repo; // e.g. "owner/repo"

  if (!repoFullName) {
    return res.status(400).json({ error: 'Query parameter "repo" is required.' });
  }

  try {
    const commits = await githubFetch(`https://api.github.com/repos/${repoFullName}/commits?per_page=30`, token);
    const formatted = commits.map(c => ({
      sha: c.sha,
      message: c.commit.message,
      author: c.commit.author.name,
      email: c.commit.author.email,
      date: c.commit.author.date,
      avatar: c.author ? c.author.avatar_url : null,
      url: c.html_url
    }));
    res.json(formatted);
  } catch (err) {
    console.error(`Error fetching commits for ${repoFullName}:`, err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 4. Get comprehensive dashboard stats & activity feed
router.get('/dashboard', async (req, res) => {
  const token = req.providerToken;
  try {
    // A. Fetch profile to get username
    const profile = await githubFetch('https://api.github.com/user', token);
    const username = profile.login;

    // B. Fetch repos & user events in parallel
    const [repos, userEvents] = await Promise.all([
      githubFetch('https://api.github.com/user/repos?sort=updated&per_page=30', token),
      githubFetch(`https://api.github.com/users/${username}/events?per_page=30`, token)
    ]);

    // Fetch repository events for the top 3 most recently updated repositories
    const repoEventsPromises = repos.slice(0, 3).map(repo =>
      githubFetch(`https://api.github.com/repos/${repo.full_name}/events?per_page=30`, token)
        .catch(err => {
          console.error(`Error fetching events for repo ${repo.full_name}:`, err.message);
          return [];
        })
    );

    const repoEventsLists = await Promise.all(repoEventsPromises);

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

    // C. Calculate dashboard metrics
    let commitsToday = 0;
    const todayStr = new Date().toISOString().split('T')[0];

    // Only write debug log when DEBUG=true is set in .env
    if (DEBUG) {
      try {
        const debugData = {
          timestamp: new Date().toISOString(),
          username,
          reposCount: repos.length,
          userEventsCount: userEvents.length,
          repoEventsListsLengths: repoEventsLists.map(l => l.length),
          totalEventsCombined: allEvents.length,
          uniqueEventsCount: events.length,
          first5Events: events.slice(0, 5).map(e => ({
            id: e.id, type: e.type, repo: e.repo?.name,
            actor: e.actor?.login, created_at: e.created_at
          })),
          todayStr
        };
        fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
        fs.appendFileSync(LOG_FILE, JSON.stringify(debugData, null, 2) + '\n---\n');
      } catch (fsErr) {
        console.error('Failed to write debug log:', fsErr.message);
      }
    }

    // Filter commits pushed today
    events.forEach(event => {
      if (event.type === 'PushEvent' && event.created_at.startsWith(todayStr)) {
        commitsToday += event.payload.commits ? event.payload.commits.length : 0;
      }
    });

    // Count open PRs from events
    let openPRs = 0;
    events.forEach(event => {
      if (event.type === 'PullRequestEvent' && event.payload.action === 'opened') {
        openPRs++;
      }
    });

    // Formulate dynamic activity feed
    const formattedActivity = events
      .filter(event => ['PushEvent', 'WatchEvent', 'IssuesEvent', 'PullRequestEvent'].includes(event.type))
      .map(event => {
        let text = '';
        const repo = event.repo.name;
        let time = 'Recent';

        const diffMs = new Date() - new Date(event.created_at);
        const diffMins = Math.floor(diffMs / 60000);
        if (diffMins < 60) time = `${diffMins}m ago`;
        else {
          const diffHrs = Math.floor(diffMins / 60);
          if (diffHrs < 24) time = `${diffHrs}h ago`;
          else time = `${Math.floor(diffHrs / 24)}d ago`;
        }

        if (event.type === 'PushEvent') {
          const count = event.payload.commits ? event.payload.commits.length : 1;
          text = `Pushed ${count} commit${count > 1 ? 's' : ''} to`;
        } else if (event.type === 'WatchEvent') {
          text = 'Starred repository';
        } else if (event.type === 'IssuesEvent') {
          text = `${event.payload.action === 'opened' ? 'Opened' : 'Closed'} issue #${event.payload.issue.number}: ${event.payload.issue.title.slice(0, 30)}... on`;
        } else if (event.type === 'PullRequestEvent') {
          text = `${event.payload.action === 'opened' ? 'Opened' : 'Merged'} PR #${event.payload.number} on`;
        }

        return { type: event.type, text, repo, time };
      })
      .slice(0, 8);

    res.json({
      profile: {
        name: profile.name || profile.login,
        username: profile.login,
        avatar: profile.avatar_url,
        email: profile.email
      },
      stats: {
        commitsToday,
        openPRs,
        totalRepos: profile.public_repos,
        followers: profile.followers
      },
      activity: formattedActivity
    });
  } catch (err) {
    console.error('Error fetching dashboard stats:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 5. Get commit heatmap data — daily commit counts for the last 16 weeks
router.get('/heatmap', async (req, res) => {
  const token = req.providerToken;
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

    const repoEventsPromises = repos.slice(0, 3).map(repo =>
      githubFetch(`https://api.github.com/repos/${repo.full_name}/events?per_page=100`, token)
        .catch(err => {
          console.error(`Error fetching events for repo ${repo.full_name}:`, err.message);
          return [];
        })
    );

    const repoEventsLists = await Promise.all(repoEventsPromises);

    const allEvents = [...userEvents, ...repoEventsLists.flat()];
    const uniqueEventsMap = new Map();
    allEvents.forEach(e => {
      if (e && e.id) {
        uniqueEventsMap.set(e.id, e);
      }
    });

    const events = Array.from(uniqueEventsMap.values());

    // Build a map: 'YYYY-MM-DD' → commit count
    const commitMap = {};
    events.forEach((event) => {
      if (event.type === 'PushEvent') {
        const day = event.created_at.split('T')[0];
        const count = event.payload.commits ? event.payload.commits.length : 1;
        commitMap[day] = (commitMap[day] || 0) + count;
      }
    });

    // Build 16-week grid (112 days), starting from today going back
    const grid = [];
    const today = new Date();
    const utcToday = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));

    for (let i = 111; i >= 0; i--) {
      const d = new Date(utcToday);
      d.setUTCDate(utcToday.getUTCDate() - i);
      const key = d.toISOString().split('T')[0];
      grid.push({ date: key, count: commitMap[key] || 0 });
    }

    res.json({ grid, username });
  } catch (err) {
    console.error('Error fetching heatmap data:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
