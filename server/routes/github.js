import express from 'express';
const router = express.Router();

// Helper to make authenticated GitHub requests
async function githubFetch(url, token) {
  const res = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'DevFlow-App'
    }
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`GitHub API error: ${res.status} - ${err}`);
  }
  return res.json();
}

// 1. Get authenticated user profile details
router.get('/profile', async (req, res) => {
  const token = req.headers['x-provider-token'];
  if (!token) {
    return res.status(400).json({ error: 'GitHub provider token (x-provider-token) is required.' });
  }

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
    res.status(500).json({ error: err.message });
  }
});

// 2. Get list of user repositories
router.get('/repos', async (req, res) => {
  const token = req.headers['x-provider-token'];
  if (!token) {
    return res.status(400).json({ error: 'GitHub provider token (x-provider-token) is required.' });
  }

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
    res.status(500).json({ error: err.message });
  }
});

// 3. Get commit history for a specific repository
router.get('/commits', async (req, res) => {
  const token = req.headers['x-provider-token'];
  const repoFullName = req.query.repo; // e.g. "owner/repo"
  
  if (!token) {
    return res.status(400).json({ error: 'GitHub provider token (x-provider-token) is required.' });
  }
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
    res.status(500).json({ error: err.message });
  }
});

// 4. Get comprehensive dashboard stats & activity feed
router.get('/dashboard', async (req, res) => {
  const token = req.headers['x-provider-token'];
  if (!token) {
    return res.status(400).json({ error: 'GitHub provider token (x-provider-token) is required.' });
  }

  try {
    // A. Fetch profile to get username
    const profile = await githubFetch('https://api.github.com/user', token);
    const username = profile.login;

    // B. Fetch repos & events in parallel
    const [repos, events] = await Promise.all([
      githubFetch('https://api.github.com/user/repos?sort=updated&per_page=30', token),
      githubFetch(`https://api.github.com/users/${username}/events?per_page=30`, token)
    ]);

    // C. Calculate dashboard metrics
    let commitsToday = 0;
    const todayStr = new Date().toISOString().split('T')[0];

    // Filter commits pushed today
    events.forEach(event => {
      if (event.type === 'PushEvent' && event.created_at.startsWith(todayStr)) {
        commitsToday += event.payload.commits ? event.payload.commits.length : 0;
      }
    });

    // Count open PRs from repos
    let openPRs = 0;
    // We can list recent pull requests or events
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
        let repo = event.repo.name;
        let time = 'Recent';

        // simple time formatting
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

        return {
          type: event.type,
          text,
          repo,
          time
        };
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
    res.status(500).json({ error: err.message });
  }
});

// 5. Get commit heatmap data — daily commit counts for the last 16 weeks
router.get('/heatmap', async (req, res) => {
  const token = req.headers['x-provider-token'];
  if (!token) {
    return res.status(400).json({ error: 'GitHub provider token (x-provider-token) is required.' });
  }

  try {
    const profile = await githubFetch('https://api.github.com/user', token);
    const username = profile.login;

    // Fetch up to 300 events (GitHub max is 10 pages × 30)
    const pages = await Promise.allSettled([
      githubFetch(`https://api.github.com/users/${username}/events?per_page=100&page=1`, token),
      githubFetch(`https://api.github.com/users/${username}/events?per_page=100&page=2`, token),
      githubFetch(`https://api.github.com/users/${username}/events?per_page=100&page=3`, token),
    ]);

    const events = pages.flatMap((p) => (p.status === 'fulfilled' ? p.value : []));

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
    today.setHours(0, 0, 0, 0);

    for (let i = 111; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = d.toISOString().split('T')[0];
      grid.push({ date: key, count: commitMap[key] || 0 });
    }

    res.json({ grid, username });
  } catch (err) {
    console.error('Error fetching heatmap data:', err);
    res.status(500).json({ error: err.message });
  }
});

export default router;

