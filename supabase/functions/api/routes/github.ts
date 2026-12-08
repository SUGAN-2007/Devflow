import { requireProviderToken, getOptionalUser } from "../middleware/auth.ts";
import { syncCommits } from "../services/ragIngestionService.ts";

async function githubFetch(url: string, token: string) {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github.v3+json",
      "User-Agent": "GitLytics-App",
    },
  });
  if (!res.ok) {
    const err = await res.text();
    if (res.status === 403 || res.status === 429) {
      const resetTime = res.headers.get("x-ratelimit-reset");
      const resetDate = resetTime
        ? new Date(parseInt(resetTime, 10) * 1000).toLocaleTimeString()
        : "shortly";
      throw new Error(`GitHub API rate limit reached. Resets at ${resetDate}.`);
    }
    throw new Error(`GitHub API error: ${res.status} - ${err}`);
  }
  return res.json();
}

export async function handleGitHubRoute(req: Request, path: string): Promise<Response> {
  const token = requireProviderToken(req);
  const url = new URL(req.url);

  // 1. Profile: GET /api/github/profile or /github/profile
  if (path === "/profile" && req.method === "GET") {
    try {
      const profile = await githubFetch("https://api.github.com/user", token);
      let userEmail = profile.email;
      if (!userEmail && token) {
        try {
          const emails = await githubFetch("https://api.github.com/user/emails", token);
          if (Array.isArray(emails)) {
            const primary = emails.find((e: any) => e.primary && e.verified) || emails.find((e: any) => e.primary) || emails[0];
            if (primary?.email) userEmail = primary.email;
          }
        } catch (e: any) {
          console.warn("Could not fetch user/emails from GitHub:", e.message);
        }
      }
      if (!userEmail) {
        const optionalUser = await getOptionalUser(req);
        if (optionalUser?.email) userEmail = optionalUser.email;
      }
      return new Response(
        JSON.stringify({
          username: profile.login,
          name: profile.name,
          avatar: profile.avatar_url,
          bio: profile.bio,
          email: userEmail || null,
          followers: profile.followers,
          public_repos: profile.public_repos,
          profile_url: profile.html_url,
        }),
        { headers: { "Content-Type": "application/json" } }
      );
    } catch (err: any) {
      console.error("Error fetching GitHub profile:", err);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // 2. Repos: GET /api/github/repos or /github/repos
  if (path === "/repos" && req.method === "GET") {
    try {
      const repos = await githubFetch(
        "https://api.github.com/user/repos?sort=updated&per_page=50",
        token
      );
      const formatted = (repos || []).map((repo: any) => ({
        id: repo.id,
        name: repo.name,
        full_name: repo.full_name,
        description: repo.description,
        private: repo.private,
        stars: repo.stargazers_count,
        language: repo.language,
        url: repo.html_url,
        updated_at: repo.updated_at,
      }));
      return new Response(JSON.stringify(formatted), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error fetching GitHub repos:", err);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // 3. Commits: GET /api/github/commits or /github/commits
  if (path === "/commits" && req.method === "GET") {
    const repoFullName = url.searchParams.get("repo");
    if (!repoFullName) {
      return new Response(
        JSON.stringify({ error: 'Query parameter "repo" is required.' }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    try {
      const commits = await githubFetch(
        `https://api.github.com/repos/${repoFullName}/commits?per_page=30`,
        token
      );
      const formatted = (commits || []).map((c: any) => ({
        sha: c.sha,
        message: c.commit.message,
        author: c.commit.author.name,
        email: c.commit.author.email,
        date: c.commit.author.date,
        avatar: c.author ? c.author.avatar_url : null,
        url: c.html_url,
      }));

      // Non-blocking RAG sync if authenticated
      const user = await getOptionalUser(req);
      if (user) {
        syncCommits(user.id, formatted, repoFullName).catch((e) =>
          console.warn("[RAG] Commit index failed:", e.message)
        );
      }

      return new Response(JSON.stringify(formatted), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error(`Error fetching commits for ${repoFullName}:`, err);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // 4. Dashboard Stats: GET /api/github/dashboard or /github/dashboard
  if (path === "/dashboard" && req.method === "GET") {
    try {
      const profile = await githubFetch("https://api.github.com/user", token);
      const username = profile.login;

      const [repos, userEvents] = await Promise.all([
        githubFetch("https://api.github.com/user/repos?sort=updated&per_page=30", token).catch(() => []),
        githubFetch(`https://api.github.com/users/${username}/events?per_page=50`, token).catch(() => []),
      ]);

      const topRepos = (repos || []).slice(0, 10);
      const repoCommitsPromises = topRepos.map((repo: any) =>
        githubFetch(`https://api.github.com/repos/${repo.full_name}/commits?per_page=20`, token)
          .then((commits: any) =>
            Array.isArray(commits)
              ? commits.map((c: any) => ({
                sha: c.sha,
                message: c.commit?.message || "Commit",
                author: c.author?.login || c.commit?.author?.name || "",
                date: c.commit?.author?.date || c.commit?.committer?.date || "",
                repo: repo.full_name,
              }))
              : []
          )
          .catch(() => [])
      );

      const repoEventsPromises = topRepos.slice(0, 5).map((repo: any) =>
        githubFetch(`https://api.github.com/repos/${repo.full_name}/events?per_page=30`, token).catch(() => [])
      );

      const [repoCommitsLists, repoEventsLists] = await Promise.all([
        Promise.all(repoCommitsPromises),
        Promise.all(repoEventsPromises),
      ]);

      const allDirectCommits = repoCommitsLists.flat();
      const allEvents = [...(userEvents || []), ...repoEventsLists.flat()];
      const uniqueEventsMap = new Map();
      allEvents.forEach((e: any) => {
        if (e && e.id) {
          uniqueEventsMap.set(e.id, e);
        }
      });

      const events = Array.from(uniqueEventsMap.values()).sort(
        (a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

      const now = new Date();
      const todayUtcStr = now.toISOString().split("T")[0];
      const todayLocalYear = now.getFullYear();
      const todayLocalMonth = String(now.getMonth() + 1).padStart(2, "0");
      const todayLocalDate = String(now.getDate()).padStart(2, "0");
      const todayLocalStr = `${todayLocalYear}-${todayLocalMonth}-${todayLocalDate}`;

      const countedCommitShas = new Set();
      let commitsToday = 0;

      allDirectCommits.forEach((c: any) => {
        if (!c.date || countedCommitShas.has(c.sha)) return;
        const cDateUtc = c.date.split("T")[0];
        const cDateObj = new Date(c.date);
        const cLocalStr = `${cDateObj.getFullYear()}-${String(cDateObj.getMonth() + 1).padStart(2, "0")}-${String(cDateObj.getDate()).padStart(2, "0")}`;
        const isUserAuthor =
          !c.author ||
          c.author.toLowerCase() === username.toLowerCase() ||
          c.author.toLowerCase().includes(username.toLowerCase());

        if (isUserAuthor && (cDateUtc === todayUtcStr || cLocalStr === todayLocalStr)) {
          countedCommitShas.add(c.sha);
          commitsToday++;
        }
      });

      events.forEach((event: any) => {
        if (event.type === "PushEvent") {
          const evDate = event.created_at ? event.created_at.split("T")[0] : "";
          if (evDate === todayUtcStr || evDate === todayLocalStr) {
            if (Array.isArray(event.payload?.commits)) {
              event.payload.commits.forEach((c: any) => {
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

      let openPRs = 0;
      events.forEach((event: any) => {
        if (event.type === "PullRequestEvent" && event.payload?.action === "opened") {
          openPRs++;
        }
      });

      const activityItems: any[] = [];
      allDirectCommits.slice(0, 10).forEach((c: any) => {
        if (!c.date) return;
        const diffMs = now.getTime() - new Date(c.date).getTime();
        const diffMins = Math.floor(diffMs / 60000);
        let time = "Recent";
        if (diffMins < 60) time = `${Math.max(diffMins, 1)}m ago`;
        else {
          const diffHrs = Math.floor(diffMins / 60);
          if (diffHrs < 24) time = `${diffHrs}h ago`;
          else time = `${Math.floor(diffHrs / 24)}d ago`;
        }

        activityItems.push({
          type: "PushEvent",
          text: `Committed "${c.message.slice(0, 40)}" to`,
          repo: c.repo,
          time,
          timestamp: new Date(c.date).getTime(),
        });
      });

      events
        .filter((event: any) => ["WatchEvent", "IssuesEvent", "PullRequestEvent"].includes(event.type))
        .forEach((event: any) => {
          const repo = event.repo?.name || "repo";
          const diffMs = now.getTime() - new Date(event.created_at).getTime();
          const diffMins = Math.floor(diffMs / 60000);
          let time = "Recent";
          if (diffMins < 60) time = `${Math.max(diffMins, 1)}m ago`;
          else {
            const diffHrs = Math.floor(diffMins / 60);
            if (diffHrs < 24) time = `${diffHrs}h ago`;
            else time = `${Math.floor(diffHrs / 24)}d ago`;
          }

          let text = "";
          if (event.type === "WatchEvent") {
            text = "Starred repository";
          } else if (event.type === "IssuesEvent") {
            text = `${event.payload?.action === "opened" ? "Opened" : "Closed"} issue #${event.payload?.issue?.number || ""}: ${(event.payload?.issue?.title || "").slice(0, 30)}... on`;
          } else if (event.type === "PullRequestEvent") {
            text = `${event.payload?.action === "opened" ? "Opened" : "Merged"} PR #${event.payload?.number || ""} on`;
          }

          activityItems.push({
            type: event.type,
            text,
            repo,
            time,
            timestamp: new Date(event.created_at).getTime(),
          });
        });

      const formattedActivity = activityItems
        .sort((a, b) => b.timestamp - a.timestamp)
        .slice(0, 10)
        .map(({ type, text, repo, time }) => ({ type, text, repo, time }));

      return new Response(
        JSON.stringify({
          profile: {
            name: profile.name || profile.login,
            username: profile.login,
            avatar: profile.avatar_url,
            email: profile.email,
          },
          stats: {
            commitsToday,
            openPRs,
            totalRepos: profile.public_repos || (repos ? repos.length : 0),
            followers: profile.followers || 0,
          },
          activity: formattedActivity,
        }),
        { headers: { "Content-Type": "application/json" } }
      );
    } catch (err: any) {
      console.error("Error fetching dashboard stats:", err);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // 5. Heatmap: GET /api/github/heatmap or /github/heatmap
  if (path === "/heatmap" && req.method === "GET") {
    try {
      const profile = await githubFetch("https://api.github.com/user", token);
      const username = profile.login;

      const [repos, p1, p2, p3] = await Promise.all([
        githubFetch("https://api.github.com/user/repos?sort=updated&per_page=30", token).catch(() => []),
        githubFetch(`https://api.github.com/users/${username}/events?per_page=100&page=1`, token).catch(() => []),
        githubFetch(`https://api.github.com/users/${username}/events?per_page=100&page=2`, token).catch(() => []),
        githubFetch(`https://api.github.com/users/${username}/events?per_page=100&page=3`, token).catch(() => []),
      ]);

      const userEvents = [...(p1 || []), ...(p2 || []), ...(p3 || [])];
      const topRepos = (repos || []).slice(0, 10);
      const repoCommitsPromises = topRepos.map((repo: any) =>
        githubFetch(`https://api.github.com/repos/${repo.full_name}/commits?per_page=50`, token)
          .then((commits: any) =>
            Array.isArray(commits)
              ? commits.map((c: any) => ({
                sha: c.sha,
                date: c.commit?.author?.date || c.commit?.committer?.date || "",
                author: c.author?.login || c.commit?.author?.name || "",
              }))
              : []
          )
          .catch(() => [])
      );

      const repoEventsPromises = topRepos.slice(0, 5).map((repo: any) =>
        githubFetch(`https://api.github.com/repos/${repo.full_name}/events?per_page=100`, token).catch(() => [])
      );

      const [repoCommitsLists, repoEventsLists] = await Promise.all([
        Promise.all(repoCommitsPromises),
        Promise.all(repoEventsPromises),
      ]);

      const allDirectCommits = repoCommitsLists.flat();
      const allEvents = [...userEvents, ...repoEventsLists.flat()];

      const commitMap: Record<string, number> = {};
      const recordedShas = new Set();

      allDirectCommits.forEach((c: any) => {
        if (!c.date || recordedShas.has(c.sha)) return;
        const isUser =
          !c.author ||
          c.author.toLowerCase() === username.toLowerCase() ||
          c.author.toLowerCase().includes(username.toLowerCase());
        if (isUser) {
          recordedShas.add(c.sha);
          const day = c.date.split("T")[0];
          commitMap[day] = (commitMap[day] || 0) + 1;
        }
      });

      allEvents.forEach((event: any) => {
        if (event.type === "PushEvent") {
          const day = event.created_at ? event.created_at.split("T")[0] : "";
          if (!day) return;
          if (Array.isArray(event.payload?.commits)) {
            event.payload.commits.forEach((c: any) => {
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

      const grid: { date: string; count: number }[] = [];
      const today = new Date();
      const utcToday = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));

      for (let i = 363; i >= 0; i--) {
        const d = new Date(utcToday);
        d.setUTCDate(utcToday.getUTCDate() - i);
        const key = d.toISOString().split("T")[0];
        grid.push({ date: key, count: commitMap[key] || 0 });
      }

      return new Response(JSON.stringify({ grid, username }), {
        headers: { "Content-Type": "application/json" },
      });
    } catch (err: any) {
      console.error("Error fetching heatmap data:", err);
      return new Response(JSON.stringify({ error: err.message || "Internal server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  return new Response(JSON.stringify({ error: "Not Found" }), {
    status: 404,
    headers: { "Content-Type": "application/json" },
  });
}
