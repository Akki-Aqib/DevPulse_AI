'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ConnectRepoModal } from '@/components/repos/ConnectRepoModal';
import { parseGitHubProfileUrl } from '@/lib/mockApi';

interface Repository {
  id: string;
  fullName: string;
  description: string | null;
  language: string | null;
  isPrivate: boolean;
  indexStatus: 'pending' | 'indexing' | 'indexed' | 'failed' | 'stale';
  totalChunks: number;
  totalFiles: number;
  lastIndexedAt: string | null;
  updatedAt: string;
  stars: number;
  ownerAvatar: string | null;
  latestJob?: {
    progress: number;
    processedItems: number;
    totalItems: number | null;
    errorMessage: string | null;
    status: string;
  } | null;
}

type ApiResponse = { success: boolean; data: Repository[] };
type SingleRepoResponse = { success: boolean; data: Repository & { latestJob: Repository['latestJob'] } };

const STATUS_CONFIG = {
  pending:  { label: 'Pending',  color: 'bg-zinc-500/15 text-zinc-400', dot: 'bg-zinc-400' },
  indexing: { label: 'Indexing', color: 'bg-blue-500/15 text-blue-400', dot: 'bg-blue-400 animate-pulse' },
  indexed:  { label: 'Indexed',  color: 'bg-emerald-500/15 text-emerald-400', dot: 'bg-emerald-400' },
  failed:   { label: 'Failed',   color: 'bg-red-500/15 text-red-400', dot: 'bg-red-400' },
  stale:    { label: 'Stale',    color: 'bg-amber-500/15 text-amber-400', dot: 'bg-amber-400' },
} as const;

const LANG_COLORS: Record<string, string> = {
  TypeScript: '#3178c6', JavaScript: '#f1e05a', Python: '#3572A5', Rust: '#dea584',
  Go: '#00ADD8', Java: '#b07219', Ruby: '#701516', 'C++': '#f34b7d', C: '#555555',
};

export default function ReposPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [repos, setRepos] = useState<Repository[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [modalInitialQuery, setModalInitialQuery] = useState('');
  const [syncing, setSyncing] = useState<Set<string>>(new Set());
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [repoUrl, setRepoUrl] = useState('');
  const [connectingUrl, setConnectingUrl] = useState(false);

  const fetchRepos = useCallback(async () => {
    try {
      const res = await api.get<ApiResponse>('/api/repos');
      setRepos(res.data);
    } catch (err) {
      console.error('Failed to fetch repos:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchRepos(); }, [fetchRepos]);

  // Poll indexing repos every 2 seconds
  useEffect(() => {
    const indexingRepos = repos.filter((r) => r.indexStatus === 'indexing');
    if (indexingRepos.length === 0) return;

    const interval = setInterval(async () => {
      for (const repo of indexingRepos) {
        try {
          const res = await api.get<SingleRepoResponse>(`/api/repos/${repo.id}`);
          setRepos((prev) =>
            prev.map((r) => (r.id === repo.id ? { ...r, ...res.data } : r))
          );
        } catch { /* ignore */ }
      }
    }, 2_000);

    return () => clearInterval(interval);
  }, [repos]);

  const handleSync = async (repoId: string) => {
    setSyncing((s) => new Set(s).add(repoId));
    try {
      await api.post(`/api/repos/${repoId}/sync`, { jobType: 'full_index' });
      showToast('Sync started — indexing in progress');
      await fetchRepos();
    } catch (err) {
      console.error('Sync failed:', err);
    } finally {
      setSyncing((s) => { const n = new Set(s); n.delete(repoId); return n; });
    }
  };

  const handleDelete = async (repoId: string) => {
    if (!confirm('Disconnect this repository? All indexed data will be deleted.')) return;
    try {
      await api.delete(`/api/repos/${repoId}`);
      setRepos((prev) => prev.filter((r) => r.id !== repoId));
      showToast('Repository disconnected');
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  const handleConnected = () => {
    setShowModal(false);
    showToast('Repository connected — indexing started!');
    fetchRepos();
  };

  const handleConnectByUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoUrl.trim()) return;

    const url = repoUrl.trim();
    const profileUser = parseGitHubProfileUrl(url);
    if (profileUser) {
      setModalInitialQuery(url);
      setShowModal(true);
      setRepoUrl('');
      return;
    }

    setConnectingUrl(true);
    try {
      const res = await api.post<{ success: boolean; data?: { repository: Repository }; error?: string }>('/api/repos/connect-url', { url: repoUrl });
      if (res.success) {
        showToast('Repository connected from URL!');
        setRepoUrl('');
        fetchRepos();
      } else {
        showToast('Invalid GitHub URL. Use format: github.com/owner/repo');
      }
    } catch {
      showToast('Failed to connect repository from URL');
    } finally {
      setConnectingUrl(false);
    }
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 max-w-5xl mx-auto animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-white">Repositories</h1>
          <p className="text-sm text-zinc-400 mt-1">
            {user?.githubUsername
              ? `Connected as @${user.githubUsername} — browse and connect your repos.`
              : 'Connect GitHub repos to start querying your codebase with AI.'}
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium rounded-xl transition-all hover:shadow-lg hover:shadow-purple-500/20"
          id="connect-repo-btn"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          Connect repository
        </button>
      </div>

      {/* Connect by URL */}
      <form onSubmit={handleConnectByUrl} className="mb-6">
        <div className="card-static p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500/20 to-cyan-500/20 flex items-center justify-center shrink-0">
            <svg className="w-4 h-4 text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
            </svg>
          </div>
          <input
            type="text"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
            placeholder="Paste GitHub repo URL — e.g. github.com/facebook/react"
            className="flex-1 bg-transparent border-none text-sm text-white placeholder:text-zinc-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!repoUrl.trim() || connectingUrl}
            className="px-4 py-2 bg-teal-600 hover:bg-teal-500 disabled:bg-zinc-800 disabled:text-zinc-600 text-white text-xs font-medium rounded-lg transition-all shrink-0"
          >
            {connectingUrl ? (
              <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : 'Connect'}
          </button>
        </div>
      </form>

      {repos.length === 0 ? (
        <div className="card-static border-dashed p-12 text-center">
          <div className="w-16 h-16 bg-zinc-800/50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-zinc-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-zinc-300 mb-2">No repositories connected</h3>
          <p className="text-sm text-zinc-500 mb-6 max-w-sm mx-auto">
            Connect a GitHub repository to start browsing files and querying your code with AI.
          </p>
          <button
            onClick={() => setShowModal(true)}
            className="px-5 py-2.5 bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium rounded-xl transition-all hover:shadow-lg hover:shadow-purple-500/20"
          >
            Connect your first repo
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {repos.map((repo, i) => {
            const status = STATUS_CONFIG[repo.indexStatus] ?? STATUS_CONFIG.pending;
            const isIndexing = repo.indexStatus === 'indexing';
            const job = repo.latestJob;
            const langColor = LANG_COLORS[repo.language ?? ''] ?? '#71717a';

            return (
              <div
                key={repo.id}
                className="bg-[#0b0b0e]/80 backdrop-blur-xl border border-zinc-800/80 rounded-2xl p-6 shadow-xl hover:border-purple-500/30 hover:shadow-[0_0_30px_-15px_rgba(168,85,247,0.3)] transition-all duration-300 group flex flex-col justify-between h-[210px] relative overflow-hidden"
                style={{ animationDelay: `${i * 50}ms` }}
              >
                {/* Visual glow on hover */}
                <div className="absolute -right-10 -top-10 w-24 h-24 bg-purple-500/10 rounded-full blur-2xl group-hover:bg-purple-500/20 transition-all duration-500" />
                
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {repo.ownerAvatar ? (
                        <img src={repo.ownerAvatar} alt="" className="w-8 h-8 rounded-xl ring-1 ring-zinc-800 shrink-0" />
                      ) : (
                        <div className="w-8 h-8 rounded-xl bg-purple-600/10 flex items-center justify-center text-purple-400 text-xs shrink-0 font-bold">
                          {repo.fullName[0]?.toUpperCase()}
                        </div>
                      )}
                      <h3
                        onClick={() => router.push(`/dashboard/repos/${repo.id}`)}
                        className="text-white font-semibold truncate font-mono text-sm group-hover:text-purple-400 transition-colors cursor-pointer"
                      >
                        {repo.fullName.split('/')[1] || repo.fullName}
                      </h3>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium flex items-center gap-1 shrink-0 ${status.color}`}>
                      <span className={`w-1 h-1 rounded-full ${status.dot}`} />
                      {status.label}
                    </span>
                  </div>

                  {repo.description && (
                    <p className="text-xs text-zinc-500 mb-3 line-clamp-2 pr-6 leading-relaxed">{repo.description}</p>
                  )}
                </div>

                <div>
                  {/* Progress bar for indexing */}
                  {isIndexing && job ? (
                    <div className="mb-4">
                      <div className="flex items-center justify-between text-[10px] text-zinc-400 mb-1">
                        <span className="flex items-center gap-1">
                          <span className="w-2 h-2 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                          Indexing... {job.processedItems}/{job.totalItems ?? '?'} files
                        </span>
                        <span className="font-mono">{job.progress}%</span>
                      </div>
                      <div className="h-1 bg-zinc-850 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-500 to-purple-500 rounded-full transition-all duration-700 progress-shimmer"
                          style={{ width: `${job.progress}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-500 mb-4 font-mono">
                      {repo.language && (
                        <span className="flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: langColor }} />
                          {repo.language}
                        </span>
                      )}
                      {repo.stars > 0 && <span>⭐ {repo.stars}</span>}
                      <span>{repo.totalFiles.toLocaleString()} files</span>
                      <span>{repo.totalChunks.toLocaleString()} chunks</span>
                    </div>
                  )}

                  {/* Actions footer */}
                  <div className="flex items-center justify-between border-t border-zinc-900/60 pt-3.5" onClick={(e) => e.stopPropagation()}>
                    <span className="text-[10px] text-zinc-600 font-mono">
                      {repo.lastIndexedAt ? `Sync: ${new Date(repo.lastIndexedAt).toLocaleDateString()}` : 'Not synced'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => router.push(`/dashboard/repos/${repo.id}`)}
                        className="flex items-center gap-1 px-3 py-1.5 text-[11px] border border-zinc-800 text-zinc-300 rounded-xl hover:bg-zinc-900 hover:text-white transition-all font-medium"
                      >
                        Browse
                      </button>
                      <button
                        onClick={() => handleSync(repo.id)}
                        disabled={isIndexing || syncing.has(repo.id)}
                        className="flex items-center gap-1 px-3 py-1.5 text-[11px] border border-zinc-800 text-zinc-300 rounded-xl hover:bg-zinc-900 hover:text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed font-medium"
                      >
                        <svg className={`w-3 h-3 ${syncing.has(repo.id) ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                        {syncing.has(repo.id) ? 'Syncing...' : 'Sync'}
                      </button>
                      <button
                        onClick={() => handleDelete(repo.id)}
                        className="flex items-center gap-1 px-3 py-1.5 text-[11px] border border-zinc-800 text-red-400/80 rounded-xl hover:bg-red-500/10 hover:border-red-500/20 transition-all font-medium"
                      >
                        Disconnect
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showModal && (
        <ConnectRepoModal
          onClose={() => {
            setShowModal(false);
            setModalInitialQuery('');
          }}
          onConnected={handleConnected}
          initialQuery={modalInitialQuery}
        />
      )}

      {/* Toast */}
      {toastMsg && (
        <div className="toast flex items-center gap-2">
          <svg className="w-4 h-4 text-emerald-400" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
          </svg>
          {toastMsg}
        </div>
      )}
    </div>
  );
}
