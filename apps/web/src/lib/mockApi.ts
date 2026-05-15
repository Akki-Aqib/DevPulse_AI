// ─── Mock API Layer ─────────────────────────────────────────────
// Provides a complete mock backend for demo mode.
// All data persists in localStorage so the demo survives refreshes.
// GitHub API calls are REAL — they hit api.github.com directly.

const STORAGE_KEY = 'devpulse_demo';

export interface MockUser {
  id: string;
  fullName: string;
  username: string;
  email: string | null;
  password?: string;
  avatarUrl: string | null;
  githubUsername: string | null;
  githubToken: string | null;
  createdAt: string;
}

export interface MockRepo {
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
  defaultBranch: string;
  stars: number;
  ownerAvatar: string | null;
  latestJob: {
    progress: number;
    processedItems: number;
    totalItems: number | null;
    errorMessage: string | null;
    status: string;
  } | null;
}

export interface MockSession {
  id: string;
  title: string;
  repositoryId: string;
  repoFullName: string;
  updatedAt: string;
  lastMessage: { role: string; content: string } | null;
}

export interface MockMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: Array<{ file: string; lines: string; function: string; language: string }>;
  tokensUsed: number;
  latencyMs: number;
  createdAt: string;
}

export interface GitHubRepoResult {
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

export interface RepoFileItem {
  name: string;
  path: string;
  type: 'file' | 'dir';
  size?: number;
  sha: string;
}

interface DemoState {
  user: MockUser | null;
  repos: MockRepo[];
  sessions: MockSession[];
  messages: Record<string, MockMessage[]>;
  apiKey: string | null;
  preferences: { responseLength: string; codeTheme: string };
}

// ─── State Management ──────────────────────────────────────────

function getState(): DemoState {
  if (typeof window === 'undefined') {
    return { user: null, repos: [], sessions: [], messages: {}, apiKey: null, preferences: { responseLength: 'balanced', codeTheme: 'github-dark' } };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as DemoState;
  } catch { /* ignore */ }
  return { user: null, repos: [], sessions: [], messages: {}, apiKey: null, preferences: { responseLength: 'balanced', codeTheme: 'github-dark' } };
}

function setState(state: DemoState): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// ─── GitHub API Helpers (REAL API CALLS) ────────────────────────

const GITHUB_API = 'https://api.github.com';

function githubHeaders(token?: string | null): Record<string, string> {
  const h: Record<string, string> = {
    'Accept': 'application/vnd.github.v3+json',
  };
  if (token) h['Authorization'] = `Bearer ${token}`;
  return h;
}

export async function fetchGitHubUserRepos(username: string, token?: string | null): Promise<GitHubRepoResult[]> {
  try {
    const res = await fetch(`${GITHUB_API}/users/${username}/repos?per_page=100&sort=updated`, {
      headers: githubHeaders(token),
    });
    if (!res.ok) throw new Error(`GitHub API error: ${res.status}`);
    const data = await res.json() as Array<Record<string, unknown>>;
    return data.map((r) => ({
      githubRepoId: String(r['id']),
      fullName: r['full_name'] as string,
      name: r['name'] as string,
      description: (r['description'] as string) || null,
      isPrivate: r['private'] as boolean,
      language: (r['language'] as string) || null,
      defaultBranch: (r['default_branch'] as string) || 'main',
      stars: (r['stargazers_count'] as number) || 0,
      ownerAvatar: ((r['owner'] as Record<string, unknown>)?.['avatar_url'] as string) || '',
    }));
  } catch (err) {
    console.error('Failed to fetch GitHub repos:', err);
    return [];
  }
}

export async function searchGitHubRepos(query: string, token?: string | null): Promise<GitHubRepoResult[]> {
  try {
    const res = await fetch(`${GITHUB_API}/search/repositories?q=${encodeURIComponent(query)}&per_page=10`, {
      headers: githubHeaders(token),
    });
    if (!res.ok) throw new Error(`GitHub search error: ${res.status}`);
    const data = await res.json() as { items: Array<Record<string, unknown>> };
    return (data.items || []).map((r) => ({
      githubRepoId: String(r['id']),
      fullName: r['full_name'] as string,
      name: r['name'] as string,
      description: (r['description'] as string) || null,
      isPrivate: r['private'] as boolean,
      language: (r['language'] as string) || null,
      defaultBranch: (r['default_branch'] as string) || 'main',
      stars: (r['stargazers_count'] as number) || 0,
      ownerAvatar: ((r['owner'] as Record<string, unknown>)?.['avatar_url'] as string) || '',
    }));
  } catch (err) {
    console.error('Failed to search GitHub repos:', err);
    return [];
  }
}

export async function fetchRepoContents(owner: string, repo: string, path: string = '', token?: string | null, ref?: string | null): Promise<RepoFileItem[]> {
  if (typeof window !== 'undefined') {
    try {
      const q = new URLSearchParams({ owner, repo });
      if (path) q.set('path', path);
      if (ref) q.set('ref', ref);
      const res = await fetch(`/api/repos/contents?${q}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const json = (await res.json()) as { data?: RepoFileItem[] };
      return Array.isArray(json.data) ? json.data : [];
    } catch (err) {
      console.error('Failed to fetch repo contents:', err);
      return [];
    }
  }
  try {
    const url = path
      ? `${GITHUB_API}/repos/${owner}/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`
      : `${GITHUB_API}/repos/${owner}/${repo}/contents`;
    const res = await fetch(url, { headers: githubHeaders(token) });
    if (!res.ok) throw new Error(`GitHub contents error: ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return (data as Array<Record<string, unknown>>).map((item) => ({
      name: item['name'] as string,
      path: item['path'] as string,
      type: item['type'] === 'dir' ? 'dir' as const : 'file' as const,
      size: item['size'] as number | undefined,
      sha: item['sha'] as string,
    })).sort((a, b) => {
      if (a.type === 'dir' && b.type !== 'dir') return -1;
      if (a.type !== 'dir' && b.type === 'dir') return 1;
      return a.name.localeCompare(b.name);
    });
  } catch (err) {
    console.error('Failed to fetch repo contents:', err);
    return [];
  }
}

export async function fetchFileContent(owner: string, repo: string, path: string, token?: string | null, ref?: string | null): Promise<string> {
  if (typeof window !== 'undefined') {
    try {
      const q = new URLSearchParams({ owner, repo, path });
      if (ref) q.set('ref', ref);
      const res = await fetch(`/api/repos/file?${q}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const json = (await res.json()) as { data?: { content?: string } };
      return json.data?.content ?? '// Error loading file content';
    } catch (err) {
      console.error('Failed to fetch file content:', err);
      return '// Error loading file content';
    }
  }
  try {
    const encoded = path.split('/').map(encodeURIComponent).join('/');
    const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/contents/${encoded}`, {
      headers: {
        ...githubHeaders(token),
        'Accept': 'application/vnd.github.v3.raw',
      },
    });
    if (!res.ok) throw new Error(`GitHub file error: ${res.status}`);
    return await res.text();
  } catch (err) {
    console.error('Failed to fetch file content:', err);
    return '// Error loading file content';
  }
}

export async function fetchRepoTree(owner: string, repo: string, branch: string = 'main', token?: string | null): Promise<RepoFileItem[]> {
  if (typeof window !== 'undefined') {
    try {
      const q = new URLSearchParams({ owner, repo, branch });
      const res = await fetch(`/api/repos/tree?${q}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const json = (await res.json()) as { data?: RepoFileItem[] };
      return Array.isArray(json.data) ? json.data : [];
    } catch (err) {
      console.error('Failed to fetch repo tree:', err);
      return [];
    }
  }
  try {
    const res = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`, {
      headers: githubHeaders(token),
    });
    if (!res.ok) throw new Error(`GitHub tree error: ${res.status}`);
    const data = await res.json() as { tree: Array<Record<string, unknown>> };
    return (data.tree || [])
      .filter((item) => item['type'] === 'blob' || item['type'] === 'tree')
      .map((item) => ({
        name: (item['path'] as string).split('/').pop() || '',
        path: item['path'] as string,
        type: item['type'] === 'tree' ? 'dir' as const : 'file' as const,
        size: item['size'] as number | undefined,
        sha: item['sha'] as string,
      }));
  } catch (err) {
    console.error('Failed to fetch repo tree:', err);
    return [];
  }
}

// ─── Parse GitHub URL ──────────────────────────────────────────

export function parseGitHubUrl(url: string): { owner: string; repo: string } | null {
  // Handle formats: https://github.com/owner/repo, github.com/owner/repo, owner/repo
  const cleaned = url.replace(/\.git$/, '').trim();
  const patterns = [
    /github\.com\/([^\/]+)\/([^\/]+)/,
    /^([^\/]+)\/([^\/]+)$/,
  ];
  for (const pattern of patterns) {
    const match = cleaned.match(pattern);
    if (match) return { owner: match[1]!, repo: match[2]! };
  }
  return null;
}

// ─── Mock API Functions ─────────────────────────────────────────

export const mockApi = {
  // ─── Auth ─────────────────────────────────────────────
  signUp(fullName: string, email: string, password: string): MockUser {
    const user: MockUser = {
      id: `user-${Date.now()}`,
      fullName,
      username: email.split('@')[0] || fullName.toLowerCase().replace(/\s+/g, ''),
      email,
      password,
      avatarUrl: null,
      githubUsername: null,
      githubToken: null,
      createdAt: new Date().toISOString(),
    };
    const state = getState();
    state.user = user;
    setState(state);
    if (typeof window !== 'undefined') {
      localStorage.setItem('devpulse_demo_session', 'true');
    }
    return user;
  },

  connectGitHub(githubUsername: string, githubToken?: string): MockUser | null {
    const state = getState();
    if (!state.user) return null;
    state.user.githubUsername = githubUsername;
    state.user.githubToken = githubToken || null;
    state.user.username = githubUsername;
    state.user.avatarUrl = `https://github.com/${githubUsername}.png`;
    setState(state);
    return state.user;
  },

  login(): MockUser | null {
    const state = getState();
    if (state.user) {
      if (typeof window !== 'undefined') {
        localStorage.setItem('devpulse_demo_session', 'true');
      }
      return state.user;
    }
    return null;
  },

  loginWithCredentials(email: string, password: string): MockUser | null {
    const state = getState();
    if (state.user && state.user.email === email && state.user.password === password) {
      if (typeof window !== 'undefined') {
        localStorage.setItem('devpulse_demo_session', 'true');
      }
      return state.user;
    }
    return null;
  },

  logout(): void {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem('devpulse_demo_session');
    }
  },

  isLoggedIn(): boolean {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('devpulse_demo_session') === 'true';
  },

  getUser(): MockUser | null {
    const state = getState();
    return state.user;
  },

  // ─── Repos ────────────────────────────────────────────
  getRepos(): MockRepo[] {
    return getState().repos;
  },

  getRepo(id: string): MockRepo | null {
    return getState().repos.find(r => r.id === id) ?? null;
  },

  async searchGitHubRepos(q: string): Promise<GitHubRepoResult[]> {
    const state = getState();
    const token = state.user?.githubToken;
    // First try user's repos, then fallback to search
    if (state.user?.githubUsername) {
      const userRepos = await fetchGitHubUserRepos(state.user.githubUsername, token);
      const lower = q.toLowerCase();
      const filtered = userRepos.filter(r =>
        r.fullName.toLowerCase().includes(lower) ||
        r.name.toLowerCase().includes(lower) ||
        (r.description?.toLowerCase().includes(lower) ?? false)
      );
      if (filtered.length > 0) return filtered;
    }
    return await searchGitHubRepos(q, token);
  },

  async fetchUserRepos(): Promise<GitHubRepoResult[]> {
    const state = getState();
    if (!state.user?.githubUsername) return [];
    return await fetchGitHubUserRepos(state.user.githubUsername, state.user.githubToken);
  },

  connectRepo(repo: { githubRepoId: string; fullName: string; description: string | null; defaultBranch: string; isPrivate: boolean; language: string | null; stars?: number; ownerAvatar?: string }): MockRepo {
    const state = getState();
    // Check if already connected
    const existing = state.repos.find(r => r.fullName === repo.fullName);
    if (existing) return existing;

    const newRepo: MockRepo = {
      id: `repo-${Date.now()}`,
      fullName: repo.fullName,
      description: repo.description,
      language: repo.language,
      isPrivate: repo.isPrivate,
      indexStatus: 'indexing',
      totalChunks: 0,
      totalFiles: 0,
      lastIndexedAt: null,
      updatedAt: new Date().toISOString(),
      defaultBranch: repo.defaultBranch || 'main',
      stars: repo.stars || 0,
      ownerAvatar: repo.ownerAvatar || null,
      latestJob: {
        progress: 0,
        processedItems: 0,
        totalItems: 250,
        errorMessage: null,
        status: 'processing',
      },
    };
    state.repos.unshift(newRepo);
    setState(state);

    // Simulate indexing progress
    simulateIndexing(newRepo.id);

    return newRepo;
  },

  connectRepoByUrl(url: string): MockRepo | null {
    const parsed = parseGitHubUrl(url);
    if (!parsed) return null;
    return this.connectRepo({
      githubRepoId: `url-${Date.now()}`,
      fullName: `${parsed.owner}/${parsed.repo}`,
      description: null,
      defaultBranch: 'main',
      isPrivate: false,
      language: null,
    });
  },

  syncRepo(repoId: string): void {
    const state = getState();
    const repo = state.repos.find(r => r.id === repoId);
    if (!repo) return;
    repo.indexStatus = 'indexing';
    repo.latestJob = { progress: 0, processedItems: 0, totalItems: repo.totalFiles || 200, errorMessage: null, status: 'processing' };
    setState(state);
    simulateIndexing(repoId);
  },

  deleteRepo(repoId: string): void {
    const state = getState();
    state.repos = state.repos.filter(r => r.id !== repoId);
    state.sessions = state.sessions.filter(s => s.repositoryId !== repoId);
    setState(state);
  },

  // ─── Sessions ─────────────────────────────────────────
  getSessions(): MockSession[] {
    return getState().sessions;
  },

  getMessages(sessionId: string): MockMessage[] {
    return getState().messages[sessionId] ?? [];
  },

  createSession(repositoryId: string, title: string, repoFullName?: string): MockSession {
    const state = getState();
    const repo = state.repos.find(r => r.id === repositoryId);
    const session: MockSession = {
      id: `session-${Date.now()}`,
      title,
      repositoryId,
      repoFullName: repoFullName || repo?.fullName || 'Unknown',
      updatedAt: new Date().toISOString(),
      lastMessage: null,
    };
    state.sessions.unshift(session);
    state.messages[session.id] = [];
    setState(state);
    return session;
  },

  addMessage(sessionId: string, message: Omit<MockMessage, 'id' | 'createdAt'>): MockMessage {
    const state = getState();
    const msg: MockMessage = {
      ...message,
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    if (!state.messages[sessionId]) state.messages[sessionId] = [];
    state.messages[sessionId]!.push(msg);

    // Update session preview
    const session = state.sessions.find(s => s.id === sessionId);
    if (session) {
      session.lastMessage = { role: msg.role, content: msg.content.slice(0, 120) };
      session.updatedAt = msg.createdAt;
    }

    setState(state);
    return msg;
  },

  // ─── Settings ─────────────────────────────────────────
  generateApiKey(): string {
    const state = getState();
    const key = `dp_${Array.from({ length: 40 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('')}`;
    state.apiKey = key;
    setState(state);
    return key;
  },

  getPreferences() {
    return getState().preferences;
  },

  setPreferences(prefs: { responseLength?: string; codeTheme?: string }) {
    const state = getState();
    state.preferences = { ...state.preferences, ...prefs };
    setState(state);
  },

  deleteAccount(): void {
    this.logout();
  },
};

// ─── Simulate Indexing ─────────────────────────────────────────

function simulateIndexing(repoId: string) {
  let progress = 0;
  const interval = setInterval(() => {
    progress += Math.floor(Math.random() * 15) + 5;
    if (progress >= 100) progress = 100;

    const state = getState();
    const repo = state.repos.find(r => r.id === repoId);
    if (!repo) { clearInterval(interval); return; }

    const total = repo.latestJob?.totalItems ?? 250;
    repo.latestJob = {
      progress,
      processedItems: Math.floor((progress / 100) * total),
      totalItems: total,
      errorMessage: null,
      status: progress >= 100 ? 'completed' : 'processing',
    };

    if (progress >= 100) {
      repo.indexStatus = 'indexed';
      repo.totalChunks = Math.floor(total * 2.3);
      repo.totalFiles = total;
      repo.lastIndexedAt = new Date().toISOString();
      repo.latestJob = null;
      clearInterval(interval);
    }

    setState(state);
  }, 800);
}
