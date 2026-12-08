import { useState, useEffect, useCallback } from 'react';
import { GitBranch, GitCommit, Star, ExternalLink, RefreshCw, GitFork, User, FolderGit2, ShieldCheck, Mail, CheckCircle2 } from 'lucide-react';
import axios from 'axios';
import TopBar from '../components/TopBar';
import { useSWR, useUserId, getCacheKey } from '../hooks/useSWR';
import { store, resolveUrl } from '../store';
import { supabase } from '../supabase';
import SyncIndicator from '../components/SyncIndicator';
import LoadingSkeleton from '../components/LoadingSkeleton';

export default function GitHubAnalytics() {
  const userId = useUserId();
  const cacheKey = getCacheKey(userId, 'github');
  const providerToken = localStorage.getItem('provider_token') || '';

  const [selectedRepo, setSelectedRepo] = useState(null);
  const [commits, setCommits] = useState([]);
  const [commitsLoading, setCommitsLoading] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailToast, setEmailToast] = useState(null);

  const fetchGitHubAll = useCallback(async () => {
    const token = localStorage.getItem('provider_token') || '';
    if (!token) throw new Error('GitHub provider token is missing');

    const [profileRes, reposRes] = await Promise.all([
      axios.get(resolveUrl('/api/github/profile'), {
        headers: { 'x-provider-token': token }
      }),
      axios.get(resolveUrl('/api/github/repos'), {
        headers: { 'x-provider-token': token }
      })
    ]);

    return {
      profile: profileRes.data,
      repos: reposRes.data || []
    };
  }, []);

  const { data: githubData, loading, updating, syncError, error: swrError, refresh } = useSWR(
    cacheKey,
    fetchGitHubAll,
    { ttl: 15 * 60 * 1000 } // 15 minutes
  );

  const profile = githubData?.profile || null;
  const repos = githubData?.repos || [];
  const error = !providerToken ? 'GitHub provider token is missing. Please log in with GitHub to retrieve real-time statistics.' : (swrError ? (swrError.response?.data?.error || swrError.message) : null);

  useEffect(() => {
    if (repos.length > 0 && !selectedRepo) {
      setSelectedRepo(repos[0]);
    }
  }, [repos, selectedRepo]);

  useEffect(() => {
    const fetchCommits = async () => {
      if (!selectedRepo || !providerToken) return;
      try {
        setCommitsLoading(true);
        const res = await axios.get(resolveUrl(`/api/github/commits?repo=${selectedRepo.full_name}`), {
          headers: { 'x-provider-token': providerToken }
        });
        setCommits(res.data);
      } catch (err) {
        console.error('Error fetching commits:', err);
      } finally {
        setCommitsLoading(false);
      }
    };

    fetchCommits();
  }, [selectedRepo, providerToken]);

  const handleSendEmailReport = async () => {
    setSendingEmail(true);
    try {
      let summaryText = store.getAiSummary();
      if (!summaryText) {
        const settings = await store.apiGet('/api/settings').catch(() => ({}));
        summaryText = settings?.ai_summary || '';
      }

      const userRes = await supabase.auth.getUser();
      const targetEmail = profile?.email || userRes?.data?.user?.email;
      if (!targetEmail) {
        setEmailToast('No email address found for your account.');
        setTimeout(() => setEmailToast(null), 4000);
        return;
      }

      const usernameCandidate = profile?.name || profile?.username || userRes?.data?.user?.user_metadata?.full_name || userRes?.data?.user?.user_metadata?.preferred_username || (targetEmail ? targetEmail.split('@')[0] : 'Developer');
      const headers = await store.getHeaders();
      const res = await axios.post(resolveUrl('/api/email/send-github-report'), {
        username: usernameCandidate,
        profile,
        repos,
        commits,
        summary: summaryText,
        recipientEmail: targetEmail
      }, { headers });
      if (res.data?.success) {
        setEmailToast(`GitHub activity report sent to ${targetEmail}!`);
        setTimeout(() => setEmailToast(null), 4000);
      }
    } catch (err) {
      console.error('Error sending report email:', err);
      setEmailToast('Failed to send email report.');
      setTimeout(() => setEmailToast(null), 4000);
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#000000] text-[#e2e8f0]">
      <SyncIndicator updating={updating} syncError={syncError} />
      <TopBar
        title="GitHub Analytics"
        subtitle="Real-time contribution timelines, repository statuses, and analytics"
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={handleSendEmailReport}
              disabled={sendingEmail}
              className="btn-secondary flex items-center gap-2 text-xs py-2 px-3 border border-[#A5D6A7]/30 bg-[#A5D6A7]/10 text-[#A5D6A7] hover:bg-[#A5D6A7]/20 cursor-pointer"
              title={profile?.email ? `Send report email to ${profile.email}` : "Send report email"}
            >
              <Mail size={14} className={sendingEmail ? 'animate-spin' : ''} />
              <span>{sendingEmail ? 'Sending...' : 'Email Report'}</span>
            </button>
            <button
              onClick={() => refresh()}
              disabled={updating}
              className="btn-primary flex items-center gap-2 transition-all duration-300 disabled:opacity-50 text-xs py-2 px-3"
            >
              <RefreshCw size={14} className={updating ? 'animate-spin' : ''} />
              Sync Dashboard
            </button>
          </div>
        }
      />

      {emailToast && (
        <div className="px-8 pt-3">
          <div className="px-4 py-2.5 rounded-xl text-xs flex items-center gap-2 font-medium bg-[#A5D6A7]/15 border border-[#A5D6A7]/30 text-[#A5D6A7]">
            <CheckCircle2 size={14} />
            <span>{emailToast}</span>
          </div>
        </div>
      )}

      {loading && !githubData && !error ? (
        <LoadingSkeleton />
      ) : (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-4 sm:space-y-6">
          {/* Error State */}
          {error && (
            <div className="card border border-[#EF9A9A]/20 bg-[#EF9A9A]/5 p-6 rounded-2xl flex flex-col items-center justify-center text-center max-w-2xl mx-auto">
              <ShieldCheck size={40} className="text-[#EF9A9A] mb-3" />
              <h3 className="text-base font-semibold text-white mb-2">Authentication Scopes Required</h3>
              <p className="text-sm text-[#94a3b8] mb-4">{error}</p>
              <button
                onClick={() => window.location.href = '/login'}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#0D0D0F] bg-white hover:bg-slate-200 transition-colors"
              >
                Re-authorize GitHub
              </button>
            </div>
          )}

          {!error && (
            <>
            {/* Upper Stats grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {[
                { label: 'Followers', value: profile?.followers || '0', color: 'var(--color-accent-cyan)', icon: User },
                { label: 'Public Repositories', value: profile?.public_repos || '0', color: 'var(--color-accent-purple)', icon: FolderGit2 },
                { label: 'Selected Repo Stars', value: selectedRepo?.stars || '0', color: 'var(--color-accent-orange)', icon: Star },
                { label: 'Active Repo language', value: selectedRepo?.language || 'None', color: 'var(--color-accent-green)', icon: GitBranch },
              ].map((s) => {
                const Icon = s.icon;
                return (
                  <div key={s.label} className="card relative overflow-hidden" style={{ boxShadow: '0 0 0 1px #27272B', padding: '16px sm:padding:20px' }}>
                    <div className="absolute top-0 left-0 right-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${s.color}, transparent)` }} />
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="text-xs" style={{ color: '#64748b' }}>{s.label}</p>
                        <p className="text-2xl font-bold text-white mt-2.5">{s.value}</p>
                      </div>
                      <div className="p-2 rounded-lg" style={{ background: `color-mix(in srgb, ${s.color} 10%, transparent)`, color: s.color }}>
                        <Icon size={16} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Profile Overview Card */}
            {profile && (
              <div className="card relative overflow-hidden flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 sm:p-6 rounded-2xl gap-4" style={{ boxShadow: '0 0 0 1px #27272B', background: 'rgba(22, 22, 25, 0.5)' }}>
                <div className="absolute top-0 left-0 right-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, var(--color-cyan), transparent)' }} />
                <div className="flex items-center gap-4 sm:gap-5">
                  <img src={profile.avatar} alt="Avatar" className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border border-white/[0.08] shadow-lg" />
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base sm:text-lg font-bold text-white leading-none">{profile.name || profile.username}</h2>
                      <span className="text-xs text-[#64748b]">@{profile.username}</span>
                    </div>
                    <p className="text-xs text-[#94a3b8] mt-2 max-w-lg">{profile.bio || 'Developer dashboard active.'}</p>
                  </div>
                </div>
                <a
                  href={profile.profile_url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border border-white/[0.06] bg-[#161619] text-[#cbd5e1] hover:bg-[#1C1C20] transition-colors self-stretch sm:self-auto justify-center"
                >
                  <ExternalLink size={12} />
                  View GitHub Profile
                </a>
              </div>
            )}

            {/* Core Analytics: Left Repo List, Right Commit Timeline */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
              {/* Left Column: Repository selector */}
              <div className="col-span-1 lg:col-span-5 space-y-3.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748b] px-1">Your Repositories</h3>
                <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                  {repos.map((r) => {
                    const isActive = selectedRepo?.id === r.id;
                    const accentColor = r.private ? 'var(--color-accent-pink)' : 'var(--color-accent-cyan)';
                    return (
                       <div
                        key={r.id}
                        onClick={() => setSelectedRepo(r)}
                        className={`card relative p-4 rounded-xl cursor-pointer transition-all duration-300 ${
                          isActive ? 'bg-[#161619]/80' : 'bg-transparent hover:bg-[#161619]/30'
                        }`}
                        style={{
                          boxShadow: '0 0 0 1px #27272B',
                          borderLeft: isActive ? `3px solid ${accentColor}` : '3px solid transparent'
                        }}
                      >
                        <div className="flex justify-between items-start">
                          <div>
                            <span className="text-xs font-bold" style={{ color: isActive ? accentColor : '#cbd5e1' }}>{r.name}</span>
                            <p className="text-[11px] text-[#64748b] mt-1 line-clamp-1">{r.description || 'No description provided'}</p>
                          </div>
                          <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full`} style={{ background: `color-mix(in srgb, ${accentColor} 10%, transparent)`, color: accentColor }}>
                            {r.private ? 'Private' : 'Public'}
                          </span>
                        </div>
                        <div className="flex items-center gap-4 mt-3 text-[11px] text-[#64748b]">
                          {r.language && (
                            <span className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full" style={{ background: accentColor }} />
                              {r.language}
                            </span>
                          )}
                          <span className="flex items-center gap-1"><Star size={11} />{r.stars}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Active repository commit logs */}
              <div className="col-span-1 lg:col-span-7 space-y-3.5">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748b]">Commit History</h3>
                  {selectedRepo && (
                    <span className="text-[10px] font-semibold" style={{ color: 'var(--color-accent-cyan)' }}>{selectedRepo.full_name}</span>
                  )}
                </div>

                <div className="card relative p-4 sm:p-6 rounded-2xl" style={{ boxShadow: '0 0 0 1px #27272B', background: 'rgba(22, 22, 25, 0.5)' }}>
                  {commitsLoading ? (
                    <div className="flex flex-col items-center justify-center py-20 gap-2">
                      <RefreshCw size={18} className="animate-spin" style={{ color: 'var(--color-accent-cyan)' }} />
                      <p className="text-[11px] text-[#64748b]">Loading commits timeline...</p>
                    </div>
                  ) : commits.length === 0 ? (
                    <div className="text-center py-20 text-sm text-[#64748b]">
                      No recent commits found for this repository.
                    </div>
                  ) : (
                    <div className="relative pl-6 border-l border-white/[0.06] space-y-6">
                      {commits.map((c, idx) => (
                        <div key={c.sha} className="relative group">
                          {/* Timeline node icon */}
                          <div className="absolute left-[-31px] top-1.5 w-4 h-4 rounded-full border-2 border-[#161619] flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform"
                            style={{ background: 'var(--color-accent-cyan)' }}>
                            <GitCommit size={8} className="text-black" />
                          </div>

                          <div className="flex justify-between items-start gap-4">
                            <div>
                              <p className="text-xs font-semibold text-white transition-colors"
                                style={{ '--hover-color': 'var(--color-accent-cyan)' }}
                                onMouseEnter={(e) => e.currentTarget.style.color = 'var(--color-accent-cyan)'}
                                onMouseLeave={(e) => e.currentTarget.style.color = '#ffffff'}>{c.message}</p>
                              <div className="flex items-center gap-2 mt-2">
                                {c.avatar ? (
                                  <img src={c.avatar} alt="Avatar" className="w-4.5 h-4.5 rounded-full border border-white/[0.1]" />
                                ) : (
                                  <div className="w-4.5 h-4.5 rounded-full bg-slate-800 flex items-center justify-center text-[8px] font-bold">U</div>
                                )}
                                <span className="text-[11px] text-[#94a3b8]">{c.author}</span>
                                <span className="text-[10px] text-[#475569]">·</span>
                                <span className="text-[10px] text-[#64748b]">{new Date(c.date).toLocaleDateString()}</span>
                              </div>
                            </div>
                            
                            <a
                              href={c.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[10px] font-mono px-2 py-0.5 rounded border border-white/[0.04] bg-[#161619] text-[#64748b] transition-all flex-shrink-0"
                              style={{ '--hover-color': 'var(--color-accent-cyan)' }}
                              onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--color-accent-cyan)'; e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--color-accent-cyan) 20%, transparent)'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.color = '#64748b'; e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.04)'; }}
                            >
                              {c.sha.slice(0, 7)}
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
      )}
    </div>
  );
}
