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
  lastCommitSummary?: string | null;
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

export function parseGitHubProfileUrl(url: string): string | null {
  const cleaned = url.replace(/\/$/, '').replace(/\.git$/, '').trim();
  
  // Pattern 1: https://github.com/username
  const fullUrlPattern = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([a-zA-Z0-9-]+)$/i;
  const match = cleaned.match(fullUrlPattern);
  if (match && match[1]) {
    const reservedWords = ['features', 'pulls', 'explore', 'notifications', 'search', 'settings', 'trending', 'marketplace', 'organizations'];
    if (!reservedWords.includes(match[1].toLowerCase())) {
      return match[1];
    }
  }
  
  // Pattern 2: just a username (no slashes, no dots, length >= 1)
  const usernamePattern = /^[a-zA-Z0-9-]+$/;
  if (usernamePattern.test(cleaned)) {
    return cleaned;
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

  getRepoGraph(repoId: string) {
    const nodes = [
      { id: "apps/web/src/app/page.tsx", label: "page.tsx", type: "file", language: "typescript" },
      { id: "apps/web/src/app/page.tsx:LandingPage", label: "LandingPage", type: "function", file: "apps/web/src/app/page.tsx", line_start: 71, line_end: 500 },
      { id: "apps/web/src/components/ui/smiley-nav.tsx", label: "smiley-nav.tsx", type: "file", language: "typescript" },
      { id: "apps/web/src/components/ui/smiley-nav.tsx:SmileyNav", label: "SmileyNav", type: "function", file: "apps/web/src/components/ui/smiley-nav.tsx", line_start: 18, line_end: 110 },
      { id: "apps/web/src/components/ui/cobe-globe-analytics.tsx", label: "cobe-globe-analytics.tsx", type: "file", language: "typescript" },
      { id: "apps/web/src/components/ui/cobe-globe-analytics.tsx:GlobeAnalytics", label: "GlobeAnalytics", type: "function", file: "apps/web/src/components/ui/cobe-globe-analytics.tsx", line_start: 35, line_end: 190 },
      
      { id: "apps/api/src/server.ts", label: "server.ts", type: "file", language: "typescript" },
      { id: "apps/api/src/app.ts", label: "app.ts", type: "file", language: "typescript" },
      { id: "apps/api/src/routes/repositories.ts", label: "repositories.ts", type: "file", language: "typescript" },
      { id: "apps/api/src/workers/indexing.worker.ts", label: "indexing.worker.ts", type: "file", language: "typescript" },
      
      { id: "apps/ai/app/main.py", label: "main.py", type: "file", language: "python" },
      { id: "apps/ai/app/routers/index.py", label: "index.py", type: "file", language: "python" },
      { id: "apps/ai/app/routers/query.py", label: "query.py", type: "file", language: "python" },
      { id: "apps/ai/app/routers/graph.py", label: "graph.py", type: "file", language: "python" },
      { id: "apps/ai/app/services/chunker.py", label: "chunker.py", type: "file", language: "python" },
      { id: "apps/ai/app/services/imports_parser.py", label: "imports_parser.py", type: "file", language: "python" },
    ];

    const edges = [
      { id: "web_page_to_smiley_nav", source: "apps/web/src/app/page.tsx", target: "apps/web/src/components/ui/smiley-nav.tsx", type: "import" },
      { id: "web_page_to_cobe_globe", source: "apps/web/src/app/page.tsx", target: "apps/web/src/components/ui/cobe-globe-analytics.tsx", type: "import" },
      
      { id: "web_page_contains_landing", source: "apps/web/src/app/page.tsx", target: "apps/web/src/app/page.tsx:LandingPage", type: "contains" },
      { id: "smiley_nav_contains_smiley", source: "apps/web/src/components/ui/smiley-nav.tsx", target: "apps/web/src/components/ui/smiley-nav.tsx:SmileyNav", type: "contains" },
      { id: "cobe_globe_contains_globe", source: "apps/web/src/components/ui/cobe-globe-analytics.tsx", target: "apps/web/src/components/ui/cobe-globe-analytics.tsx:GlobeAnalytics", type: "contains" },
      
      { id: "api_server_to_app", source: "apps/api/src/server.ts", target: "apps/api/src/app.ts", type: "import" },
      { id: "api_app_to_repos_route", source: "apps/api/src/app.ts", target: "apps/api/src/routes/repositories.ts", type: "import" },
      { id: "api_worker_to_ai_service", source: "apps/api/src/workers/indexing.worker.ts", target: "apps/ai/app/routers/index.py", type: "import" },
      
      { id: "ai_main_to_index_route", source: "apps/ai/app/main.py", target: "apps/ai/app/routers/index.py", type: "import" },
      { id: "ai_main_to_query_route", source: "apps/ai/app/main.py", target: "apps/ai/app/routers/query.py", type: "import" },
      { id: "ai_main_to_graph_route", source: "apps/ai/app/main.py", target: "apps/ai/app/routers/graph.py", type: "import" },
      { id: "ai_index_route_to_chunker", source: "apps/ai/app/routers/index.py", target: "apps/ai/app/services/chunker.py", type: "import" },
      { id: "ai_index_route_to_parser", source: "apps/ai/app/routers/index.py", target: "apps/ai/app/services/imports_parser.py", type: "import" },
      { id: "ai_graph_route_to_parser", source: "apps/ai/app/routers/graph.py", target: "apps/ai/app/services/imports_parser.py", type: "import" },
    ];

    return { nodes, edges };
  },

  getRepoDiagram(repoId: string) {
    return `graph TD
    subgraph Web App [Next.js Web Client]
        page[page.tsx] --> smiley[smiley-nav.tsx]
        page --> globe[cobe-globe-analytics.tsx]
    end
    
    subgraph Express API [Main API Server]
        server[server.ts] --> app[app.ts]
        app --> routes[repositories.ts]
        worker[indexing.worker.ts]
    end
    
    subgraph AI Service [FastAPI & LLM Ingestion]
        main[main.py] --> idx[index.py]
        main --> query[query.py]
        main --> graph[graph.py]
        idx --> Chunker[chunker.py]
        idx --> Parser[imports_parser.py]
        graph --> Parser
    end

    Web App -- HTTP / WS --> Express API
    Express API -- HTTP --> AI Service
    Express API -- BullMQ Jobs --> worker`;
  },

  getRepoTour(repoId: string) {
    return [
      {
        file_path: "apps/web/src/app/page.tsx",
        title: "1. Main Landing Page & Interactive Showcase",
        explanation: "This Next.js page renders the user-facing home portal of DevPulse AI. It includes the dynamic Cobe 3D Globe Analytics panel and the Interactive Playground that lets prospective users test-drive RAG retrieval, AST parsing, and AES cypher encryption directly on the client."
      },
      {
        file_path: "apps/api/src/server.ts",
        title: "2. Express API Server Initialization",
        explanation: "The core bootstrap file of the backend application. It establishes connections to the Postgres pool database and Redis event brokers, initializes the custom WebSocket server, and fires up the BullMQ indexing and PR-review queue workers to process async tasks."
      },
      {
        file_path: "apps/api/src/workers/indexing.worker.ts",
        title: "3. Asynchronous Codebase Indexing Worker",
        explanation: "Handles background compilation. Downloads repository directories recursively via the GitHub Tree API, filters out build/dependency assets, sends source files to the AI chunking service, updates processing progress in real-time, and generates codebase Mermaid diagrams upon completion."
      },
      {
        file_path: "apps/ai/app/routers/query.py",
        title: "4. FastAPI RAG Pipeline Endpoint",
        explanation: "Orchestrates the 6-stage hybrid retrieval query loop. Receives questions, vectorizes them, performs dense vector matching in Pinecone, merges sparse BM25 scores via Reciprocal Rank Fusion, builds the AST structural context blocks, and returns cited streaming LLM answers."
      }
    ];
  },

  getRepoHealth(repoId: string) {
    return {
      score: 82,
      files: [
        {
          file_path: "apps/api/src/routes/repositories.ts",
          language: "typescript",
          complexity_score: 58,
          test_score: 30,
          churn_score: 90,
          total_score: 53,
          symbols_count: 24,
          lines_count: 441
        },
        {
          file_path: "apps/api/src/workers/indexing.worker.ts",
          language: "typescript",
          complexity_score: 62,
          test_score: 30,
          churn_score: 85,
          total_score: 57,
          symbols_count: 18,
          lines_count: 396
        },
        {
          file_path: "apps/ai/app/routers/query.py",
          language: "python",
          complexity_score: 70,
          test_score: 100,
          churn_score: 65,
          total_score: 81,
          symbols_count: 8,
          lines_count: 236
        },
        {
          file_path: "apps/web/src/app/page.tsx",
          language: "typescript",
          complexity_score: 85,
          test_score: 100,
          churn_score: 80,
          total_score: 90,
          symbols_count: 4,
          lines_count: 120
        }
      ]
    };
  },

  getQueryUsage() {
    return {
      totalQueries: 42,
      totalTokens: 84500,
      totalPromptTokens: 54000,
      totalCompletionTokens: 30500,
      totalCost: 0.7275,
      breakdown: {
        "gpt-4o": {
          queries: 32,
          tokens: 72000,
          cost: 0.675
        },
        "gpt-3.5-turbo": {
          queries: 10,
          tokens: 12500,
          cost: 0.0525
        }
      }
    };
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
      repo.lastCommitSummary = 'Integrated codebase visualizer graph router, registered pr-review BullMQ workers, and configured Mermaid renderer component for live architecture previews.';
      clearInterval(interval);
    }

    setState(state);
  }, 800);
}
