import { useAuth } from "./auth";
import { mockApi, searchGitHubRepos as searchGH, fetchGitHubUserRepos } from "./mockApi";

const BASE = process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:4000";
const DEMO_MODE = true;

class ApiClient {
  private async request<T>(
    path:    string,
    options: RequestInit = {},
  ): Promise<T> {
    // ─── Demo mode: intercept all API calls ───────────────
    if (DEMO_MODE) {
      return this.mockRequest<T>(path, options);
    }

    const { accessToken, refresh, clear } = useAuth.getState();

    const makeRequest = async (token: string | null) => {
      return fetch(`${BASE}${path}`, {
        ...options,
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...options.headers,
        },
      });
    };

    let res = await makeRequest(accessToken);

    if (res.status === 401) {
      const refreshed = await refresh();
      if (refreshed) {
        const newToken = useAuth.getState().accessToken;
        res = await makeRequest(newToken);
      } else {
        clear();
        throw new Error("Session expired");
      }
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: { message: "Request failed" } }));
      throw new Error((err as { error: { message: string } }).error.message);
    }

    return res.json() as Promise<T>;
  }

  private async mockRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
    // Simulate network delay
    await new Promise(r => setTimeout(r, 100 + Math.random() * 200));

    const method = (options.method ?? 'GET').toUpperCase();
    const body = options.body ? JSON.parse(options.body as string) : null;

    // ─── Repos ──────────────────────────
    if (path === '/api/repos' && method === 'GET') {
      return { success: true, data: mockApi.getRepos() } as T;
    }

    if (path.match(/^\/api\/repos\/[^/]+$/) && method === 'GET') {
      const id = path.split('/').pop()!;
      const repo = mockApi.getRepo(id);
      return { success: true, data: repo ? { ...repo, latestJob: repo.latestJob } : null } as T;
    }

    if (path === '/api/repos' && method === 'POST') {
      const repo = mockApi.connectRepo(body);
      return { success: true, data: { repository: repo, jobId: 'job-mock' } } as T;
    }

    if (path.match(/^\/api\/repos\/connect-url$/) && method === 'POST') {
      const repo = mockApi.connectRepoByUrl(body.url);
      if (!repo) return { success: false, error: 'Invalid GitHub URL' } as T;
      return { success: true, data: { repository: repo } } as T;
    }

    if (path.match(/^\/api\/repos\/search/) && method === 'GET') {
      const qMatch = path.match(/q=([^&]+)/);
      const query = qMatch ? decodeURIComponent(qMatch[1]) : '';
      const results = await mockApi.searchGitHubRepos(query);
      return { success: true, data: results } as T;
    }

    if (path.match(/^\/api\/repos\/github-repos$/) && method === 'GET') {
      const results = await mockApi.fetchUserRepos();
      return { success: true, data: results } as T;
    }

    if (path.match(/^\/api\/repos\/[^/]+\/graph$/) && method === 'GET') {
      const id = path.split('/')[3]!;
      const data = mockApi.getRepoGraph(id);
      return { success: true, data } as T;
    }

    if (path.match(/^\/api\/repos\/[^/]+\/diagram$/) && method === 'GET') {
      const id = path.split('/')[3]!;
      const diagram = mockApi.getRepoDiagram(id);
      return { success: true, diagram } as T;
    }

    if (path.match(/^\/api\/repos\/[^/]+\/review-pr$/) && method === 'POST') {
      return { success: true, jobId: "review-job-mock" } as T;
    }

    if (path.match(/^\/api\/repos\/[^/]+\/tour$/) && method === 'GET') {
      const id = path.split('/')[3]!;
      const tour = mockApi.getRepoTour(id);
      return { success: true, tour } as T;
    }

    if (path.match(/^\/api\/repos\/[^/]+\/health$/) && method === 'GET') {
      const id = path.split('/')[3]!;
      const data = mockApi.getRepoHealth(id);
      return { success: true, data } as T;
    }

    if (path.match(/^\/api\/query\/usage$/) && method === 'GET') {
      const data = mockApi.getQueryUsage();
      return { success: true, data } as T;
    }

    if (path.match(/^\/api\/repos\/[^/]+\/sync$/) && method === 'POST') {
      const id = path.split('/')[3]!;
      mockApi.syncRepo(id);
      return { success: true, data: { jobId: 'job-mock', jobType: 'full_index' } } as T;
    }

    if (path.match(/^\/api\/repos\/[^/]+$/) && method === 'DELETE') {
      const id = path.split('/').pop()!;
      mockApi.deleteRepo(id);
      return { success: true, data: { deleted: true } } as T;
    }

    // ─── Repo File Browser ──────────────
    if (path.match(/^\/api\/repos\/contents/) && method === 'GET') {
      const token = mockApi.getUser()?.githubToken;
      const res = await fetch(path, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      return (await res.json()) as T;
    }

    if (path.match(/^\/api\/repos\/file/) && method === 'GET') {
      const token = mockApi.getUser()?.githubToken;
      const res = await fetch(path, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      return (await res.json()) as T;
    }

    if (path.match(/^\/api\/repos\/tree/) && method === 'GET') {
      const token = mockApi.getUser()?.githubToken;
      const res = await fetch(path, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      return (await res.json()) as T;
    }

    // ─── Sessions ───────────────────────
    if (path === '/api/query/sessions' && method === 'GET') {
      return { success: true, data: mockApi.getSessions() } as T;
    }

    if (path.match(/^\/api\/query\/sessions\/[^/]+\/messages$/) && method === 'GET') {
      const sessionId = path.split('/')[4]!;
      return { success: true, data: mockApi.getMessages(sessionId) } as T;
    }

    // ─── Settings ───────────────────────
    if (path === '/api/auth/api-key' && method === 'POST') {
      const key = mockApi.generateApiKey();
      return { success: true, data: { key } } as T;
    }

    if (path === '/api/auth/account' && method === 'DELETE') {
      mockApi.deleteAccount();
      return { success: true } as T;
    }

    return { success: true, data: {} } as T;
  }

  get<T>(path: string)                    { return this.request<T>(path); }
  post<T>(path: string, body?: unknown)   { return this.request<T>(path, { method: "POST",   body: JSON.stringify(body) }); }
  put<T>(path: string, body?: unknown)    { return this.request<T>(path, { method: "PUT",    body: JSON.stringify(body) }); }
  delete<T>(path: string)                 { return this.request<T>(path, { method: "DELETE" }); }
}

export const api = new ApiClient();