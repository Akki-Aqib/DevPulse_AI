'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

interface GitHubRepoResult {
  githubRepoId: string;
  fullName: string;
  name: string;
  description: string | null;
  isPrivate: boolean;
  language: string | null;
  defaultBranch: string;
  stars: number;
  ownerAvatar: string;
}

import { fetchGitHubUserRepos, parseGitHubProfileUrl } from '@/lib/mockApi';

interface Props {
  onClose: () => void;
  onConnected: () => void;
  initialQuery?: string;
}

type SearchResponse = { success: boolean; data: GitHubRepoResult[] };

const LANG_COLORS: Record<string, string> = {
  TypeScript: '#3178c6', JavaScript: '#f1e05a', Python: '#3572A5', Rust: '#dea584',
  Go: '#00ADD8', Java: '#b07219', Ruby: '#701516',
};

export function ConnectRepoModal({ onClose, onConnected, initialQuery }: Props) {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'search' | 'url'>('search');
  const [query, setQuery] = useState(initialQuery && !parseGitHubProfileUrl(initialQuery) ? initialQuery : '');
  const [repoUrl, setRepoUrl] = useState('');
  const [results, setResults] = useState<GitHubRepoResult[]>([]);
  const [userRepos, setUserRepos] = useState<GitHubRepoResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingUserRepos, setLoadingUserRepos] = useState(false);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    inputRef.current?.focus();
  }, [activeTab]);

  // Load profile or default user repos on mount
  useEffect(() => {
    if (initialQuery) {
      const profileUser = parseGitHubProfileUrl(initialQuery);
      if (profileUser) {
        setActiveTab('search');
        loadProfileRepos(profileUser);
        return;
      }
    }
    if (user?.githubUsername) {
      loadUserRepos();
    }
  }, [user?.githubUsername, initialQuery]);

  const loadProfileRepos = async (username: string) => {
    setLoading(true);
    setError(null);
    try {
      const token = user?.githubToken;
      const repos = await fetchGitHubUserRepos(username, token);
      if (repos && repos.length > 0) {
        setResults(repos);
        setQuery(username);
      } else {
        setError(`No repositories found for user @${username}`);
        setResults([]);
      }
    } catch (err) {
      setError(`Failed to fetch repositories for user @${username}`);
    } finally {
      setLoading(false);
    }
  };

  const loadUserRepos = async () => {
    setLoadingUserRepos(true);
    try {
      const res = await api.get<SearchResponse>('/api/repos/github-repos');
      setUserRepos(res.data);
    } catch (err) {
      console.error('Failed to load user repos:', err);
    } finally {
      setLoadingUserRepos(false);
    }
  };

  const searchRepos = useCallback(async (q: string) => {
    if (q.length < 2) {
      setResults([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<SearchResponse>(`/api/repos/search?q=${encodeURIComponent(q)}`);
      setResults(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => searchRepos(query), 400);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query, searchRepos]);

  const handleConnect = async (repo: GitHubRepoResult) => {
    setConnecting(repo.githubRepoId);
    setError(null);
    try {
      await api.post('/api/repos', {
        githubRepoId: repo.githubRepoId,
        fullName: repo.fullName,
        description: repo.description,
        defaultBranch: repo.defaultBranch,
        isPrivate: repo.isPrivate,
        language: repo.language,
        stars: repo.stars,
        ownerAvatar: repo.ownerAvatar,
      });
      onConnected();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect');
      setConnecting(null);
    }
  };

  const handleConnectUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoUrl.trim()) return;
    setConnecting('url');
    setError(null);
    try {
      const url = repoUrl.trim();
      const profileUser = parseGitHubProfileUrl(url);
      if (profileUser) {
        setActiveTab('search');
        setRepoUrl('');
        setConnecting(null);
        loadProfileRepos(profileUser);
        return;
      }

      const res = await api.post<{ success: boolean }>('/api/repos/connect-url', { url });
      if (res.success) {
        onConnected();
      } else {
        setError('Invalid GitHub URL. Use format: github.com/owner/repo');
        setConnecting(null);
      }
    } catch {
      setError('Failed to connect repository');
      setConnecting(null);
    }
  };

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const displayRepos = query.length >= 2 ? results : userRepos;
  const isLoadingDisplay = query.length >= 2 ? loading : loadingUserRepos;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div
        className="relative bg-[#09090b]/90 backdrop-blur-xl border border-zinc-800 rounded-3xl w-full max-w-lg mx-4 shadow-[0_0_50px_-12px_rgba(139,92,246,0.35)] animate-scale-in overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Connect GitHub repository"
      >
        {/* Glowing visual accent line */}
        <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-purple-500 to-transparent" />

        <div className="p-6 border-b border-zinc-800/40">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">Connect Repository</h2>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                {user?.githubUsername
                  ? `Showing repos for @${user.githubUsername}`
                  : 'Search and connect GitHub repositories'}
              </p>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center rounded-xl text-zinc-500 hover:text-white hover:bg-white/[0.05] border border-transparent hover:border-zinc-800 transition-all"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Tabs */}
          <div className="flex gap-1.5 p-1 bg-zinc-950/80 border border-zinc-900/60 rounded-xl mb-5">
            <button
              onClick={() => setActiveTab('search')}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'search'
                  ? 'bg-purple-600/10 text-purple-400 border border-purple-500/20'
                  : 'text-zinc-500 hover:text-zinc-300 border border-transparent'
              }`}
            >
              🔍 Search Repos
            </button>
            <button
              onClick={() => setActiveTab('url')}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'url'
                  ? 'bg-purple-600/10 text-purple-400 border border-purple-500/20'
                  : 'text-zinc-500 hover:text-zinc-300 border border-transparent'
              }`}
            >
              🔗 Paste URL
            </button>
          </div>

          {activeTab === 'search' ? (
            <div className="relative">
              <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-650" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                ref={inputRef}
                type="text"
                placeholder="Search repositories..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full pl-11 pr-4 py-2.5 bg-zinc-950/60 border border-zinc-850 rounded-xl text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-purple-500/40 focus:shadow-[0_0_0_3px_rgba(139,92,246,0.08)] transition-all font-sans"
              />
            </div>
          ) : (
            <form onSubmit={handleConnectUrl} className="flex gap-2">
              <input
                ref={inputRef}
                type="text"
                placeholder="https://github.com/owner/repo"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                className="flex-1 px-4 py-2.5 bg-zinc-950/60 border border-zinc-850 rounded-xl text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-purple-500/40 focus:shadow-[0_0_0_3px_rgba(139,92,246,0.08)] transition-all font-mono"
              />
              <button
                type="submit"
                disabled={!repoUrl.trim() || connecting === 'url'}
                className="px-5 py-2.5 bg-purple-600 hover:bg-purple-500 disabled:bg-zinc-900 disabled:text-zinc-650 text-white text-xs font-semibold rounded-xl hover:shadow-lg hover:shadow-purple-500/20 transition-all shrink-0"
              >
                {connecting === 'url' ? (
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : 'Connect'}
              </button>
            </form>
          )}
        </div>

        {activeTab === 'search' && (
          <div className="max-h-80 overflow-y-auto p-2">
            {error && (
              <div className="p-3 text-sm text-red-400 bg-red-500/10 rounded-xl m-2 border border-red-500/20 flex items-center gap-2">
                <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
                {error}
              </div>
            )}

            {isLoadingDisplay ? (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin w-5 h-5 border-2 border-purple-500 border-t-transparent rounded-full" />
              </div>
            ) : displayRepos.length === 0 ? (
              <div className="text-center py-8">
                <div className="w-10 h-10 bg-zinc-800/50 rounded-xl flex items-center justify-center mx-auto mb-3">
                  <svg className="w-5 h-5 text-zinc-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
                <p className="text-sm text-zinc-500">
                  {query.length >= 2 ? 'No repositories found.' : user?.githubUsername ? 'Loading your repos...' : 'Type to search GitHub repos.'}
                </p>
              </div>
            ) : (
              <div className="space-y-0.5">
                {!query && userRepos.length > 0 && (
                  <div className="px-3 py-1.5 text-[10px] text-zinc-600 uppercase tracking-wider font-medium">
                    Your GitHub Repositories
                  </div>
                )}
                {displayRepos.map((repo) => {
                  const langColor = LANG_COLORS[repo.language ?? ''] ?? '#71717a';
                  return (
                    <button
                      key={repo.githubRepoId}
                      onClick={() => handleConnect(repo)}
                      disabled={connecting !== null}
                      className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/[0.04] transition-all text-left disabled:opacity-50 group"
                    >
                      <img
                        src={repo.ownerAvatar}
                        alt=""
                        className="w-9 h-9 rounded-full bg-zinc-800 ring-2 ring-zinc-800"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-white font-medium truncate font-mono group-hover:text-purple-300 transition-colors">
                            {repo.fullName}
                          </span>
                          {repo.isPrivate && (
                            <span className="text-[9px] px-1.5 py-0.5 bg-zinc-800 text-zinc-400 rounded shrink-0 flex items-center gap-0.5">
                              <svg className="w-2 h-2" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" /></svg>
                              Private
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 mt-0.5 text-xs text-zinc-500">
                          {repo.language && (
                            <span className="flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: langColor }} />
                              {repo.language}
                            </span>
                          )}
                          <span>⭐ {repo.stars}</span>
                          {repo.description && (
                            <span className="truncate">{repo.description}</span>
                          )}
                        </div>
                      </div>
                      {connecting === repo.githubRepoId ? (
                        <div className="animate-spin w-4 h-4 border-2 border-purple-500 border-t-transparent rounded-full shrink-0" />
                      ) : (
                        <span className="text-xs text-purple-400 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                          Connect
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
