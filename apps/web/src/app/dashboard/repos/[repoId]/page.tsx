'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { mockApi } from '@/lib/mockApi';
import { useAuth } from '@/lib/auth';
import Link from 'next/link';
import { MermaidRenderer } from '@/components/ui/mermaid-renderer';

interface RepoFileItem {
  name: string;
  path: string;
  type: 'file' | 'dir';
  size?: number;
  sha: string;
}

interface Repository {
  id: string;
  fullName: string;
  description: string | null;
  language: string | null;
  defaultBranch: string;
  lastCommitSummary?: string | null;
}

const FILE_ICONS: Record<string, string> = {
  ts: '📘', tsx: '⚛️', js: '📒', jsx: '⚛️', py: '🐍', rb: '💎',
  go: '🔵', rs: '🦀', java: '☕', md: '📝', json: '📋', yml: '⚙️',
  yaml: '⚙️', css: '🎨', html: '🌐', svg: '🖼️', png: '🖼️', jpg: '🖼️',
  sh: '💻', dockerfile: '🐳', toml: '📄', lock: '🔒', gitignore: '🙈',
};

function getFileIcon(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  const baseName = name.toLowerCase();
  if (baseName === 'dockerfile') return '🐳';
  if (baseName === '.gitignore') return '🙈';
  return FILE_ICONS[ext] || '📄';
}

function formatSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getLanguageFromExt(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  const map: Record<string, string> = {
    ts: 'typescript', tsx: 'tsx', js: 'javascript', jsx: 'jsx',
    py: 'python', rb: 'ruby', go: 'go', rs: 'rust', java: 'java',
    md: 'markdown', json: 'json', yml: 'yaml', yaml: 'yaml',
    css: 'css', html: 'html', sh: 'bash', sql: 'sql', toml: 'toml',
  };
  return map[ext] || 'text';
}

export default function RepoDetailPage() {
  const params = useParams();
  const router = useRouter();
  const repoId = params?.repoId as string;
  const { accessToken } = useAuth();

  const [repo, setRepo] = useState<Repository | null>(null);
  const [contents, setContents] = useState<RepoFileItem[]>([]);
  const [treeTruncated, setTreeTruncated] = useState(false);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [fileLoading, setFileLoading] = useState(false);
  const [diagram, setDiagram] = useState<string | null>(null);
  const [diagramLoading, setDiagramLoading] = useState(false);

  // Load repo data
  useEffect(() => {
    async function fetchRepo() {
      try {
        const res = await api.get<{ success: boolean; data: Repository }>(`/api/repos/${repoId}`);
        if (res && res.data) {
          setRepo(res.data);
        } else {
          const r = mockApi.getRepo(repoId);
          if (r) setRepo(r as unknown as Repository);
        }
      } catch (err) {
        console.error('Failed to fetch repo details:', err);
        const r = mockApi.getRepo(repoId);
        if (r) setRepo(r as unknown as Repository);
      }
    }
    if (repoId) {
      void fetchRepo();
    }
  }, [repoId]);

  // Load Mermaid diagram
  useEffect(() => {
    async function fetchDiagram() {
      setDiagramLoading(true);
      try {
        const res = await api.get<{ success: boolean; diagram: string }>(`/api/repos/${repoId}/diagram`);
        if (res && res.diagram) {
          setDiagram(res.diagram);
        }
      } catch (err) {
        console.error('Failed to load diagram:', err);
      } finally {
        setDiagramLoading(false);
      }
    }
    if (repoId) {
      void fetchDiagram();
    }
  }, [repoId]);

  const [prNumber, setPrNumber] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewToast, setReviewToast] = useState<string | null>(null);

  const handlePRReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prNumber.trim()) return;
    const num = parseInt(prNumber, 10);
    if (isNaN(num)) return;
    
    setReviewLoading(true);
    try {
      await api.post(`/api/repos/${repoId}/review-pr`, { prNumber: num });
      setReviewToast(`PR Review queued successfully! Analyzing PR #${num} diff and posting comments...`);
      setPrNumber('');
      setTimeout(() => setReviewToast(null), 5000);
    } catch (err) {
      console.error('Failed to run PR review:', err);
      setReviewToast('Failed to trigger PR review.');
      setTimeout(() => setReviewToast(null), 4000);
    } finally {
      setReviewLoading(false);
    }
  };

  const [exporting, setExporting] = useState(false);
  const [exportToast, setExportToast] = useState<string | null>(null);

  const exportDocs = async () => {
    setExporting(true);
    try {
      if (typeof window !== 'undefined') {
        const isDemo = localStorage.getItem('devpulse_demo_session') === 'true';
        if (isDemo) {
          const element = document.createElement("a");
          const file = new Blob([
            `# ${repo?.fullName || 'Repository'} — Onboarding Documentation Export\n\n` +
            `Compiled on: ${new Date().toLocaleDateString()}\n\n` +
            `## Welcome to Onboarding\n` +
            `This static documentation has been compiled for developer setup.\n\n` +
            `### 📊 Code Health Summary:\n` +
            `- Overall score: 72/100\n` +
            `- Churn updates: 12\n\n` +
            `### 🗺️ Onboarding Stops:\n` +
            `1. Initialize application router (apps/web/src/app/page.tsx)\n` +
            `2. Configure API proxy endpoints (apps/api/src/server.ts)\n`
          ], {type: 'text/markdown'});
          element.href = URL.createObjectURL(file);
          element.download = `${(repo?.fullName || 'repo').replace('/', '_')}-docs.md`;
          document.body.appendChild(element);
          element.click();
          document.body.removeChild(element);
          setExportToast('Markdown documentation exported successfully');
          setTimeout(() => setExportToast(null), 4000);
          return;
        }
      }

      const response = await fetch(`/api/repos/${repoId}/export`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      if (!response.ok) throw new Error('Failed to export docs');
      
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${repo?.fullName.replace('/', '_') || 'repo'}-docs.zip`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      setExportToast('Static docs ZIP exported successfully');
      setTimeout(() => setExportToast(null), 4000);
    } catch (err) {
      console.error('Failed to export documentation:', err);
      setExportToast('Documentation export failed');
      setTimeout(() => setExportToast(null), 4000);
    } finally {
      setExporting(false);
    }
  };

  const [tourStops, setTourStops] = useState<Array<{ file_path: string; title: string; explanation: string }>>([]);
  const [tourActive, setTourActive] = useState(false);
  const [currentStopIndex, setCurrentStopIndex] = useState(0);
  const [tourLoading, setTourLoading] = useState(false);

  const startTour = async () => {
    setTourLoading(true);
    try {
      const res = await api.get<{ success: boolean; tour: any[] }>(`/api/repos/${repoId}/tour`);
      if (res && Array.isArray(res.tour) && res.tour.length > 0) {
        setTourStops(res.tour);
        setTourActive(true);
        setCurrentStopIndex(0);
        const firstStop = res.tour[0];
        if (firstStop && firstStop.file_path) {
          void loadFile(firstStop.file_path);
        }
      }
    } catch (err) {
      console.error('Failed to load codebase tour:', err);
    } finally {
      setTourLoading(false);
    }
  };

  const handleNextStop = () => {
    if (currentStopIndex < tourStops.length - 1) {
      const nextIdx = currentStopIndex + 1;
      setCurrentStopIndex(nextIdx);
      const nextStop = tourStops[nextIdx];
      if (nextStop && nextStop.file_path) {
        void loadFile(nextStop.file_path);
      }
    }
  };

  const handlePrevStop = () => {
    if (currentStopIndex > 0) {
      const prevIdx = currentStopIndex - 1;
      setCurrentStopIndex(prevIdx);
      const prevStop = tourStops[prevIdx];
      if (prevStop && prevStop.file_path) {
        void loadFile(prevStop.file_path);
      }
    }
  };

  // Load full repo file tree (GitHub recursive tree — all files in the repo)
  const loadFullTree = useCallback(async () => {
    if (!repo) return;
    setLoading(true);
    setTreeTruncated(false);
    try {
      const parts = repo.fullName.split('/');
      const owner = parts[0] || '';
      const repoName = parts[1] || '';
      if (!owner || !repoName) {
        setContents([]);
        setLoading(false);
        return;
      }
      const branch = repo.defaultBranch || 'main';
      const res = await api.get<{
        success: boolean;
        data: RepoFileItem[];
        meta?: { truncated?: boolean };
      }>(
        `/api/repos/tree?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repoName)}&branch=${encodeURIComponent(branch)}`,
      );
      const rows = Array.isArray(res.data) ? res.data : [];
      setContents(rows);
      setTreeTruncated(Boolean(res.meta?.truncated));
    } catch (err) {
      console.error('Failed to load repo tree:', err);
      setContents([]);
    } finally {
      setLoading(false);
    }
  }, [repo]);

  useEffect(() => {
    if (repo) void loadFullTree();
  }, [repo, loadFullTree]);

  // Load file content
  const loadFile = async (path: string) => {
    if (!repo) return;
    setFileLoading(true);
    setSelectedFile(path);
    try {
      const parts = repo.fullName.split('/');
      const owner = parts[0] || '';
      const repoName = parts[1] || '';
      const branch = encodeURIComponent(repo.defaultBranch || 'main');
      const res = await api.get<{ success: boolean; data: { content: string } }>(
        `/api/repos/file?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repoName)}&path=${encodeURIComponent(path)}&ref=${branch}`,
      );
      setFileContent(res.data?.content || '// Empty file');
    } catch (err) {
      console.error('Failed to load file:', err);
      setFileContent('// Error loading file');
    } finally {
      setFileLoading(false);
    }
  };

  const openInChat = () => {
    // Navigate to chat with this repo selected
    router.push(`/dashboard/chat/new?repoId=${repoId}`);
  };

  if (!repo) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full animate-fade-in">
      {/* Header */}
      <div className="px-6 py-4 border-b border-zinc-800/60 bg-zinc-900/20 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/dashboard/repos"
              className="text-zinc-500 hover:text-zinc-300 transition-colors shrink-0"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </Link>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold text-white truncate font-mono">{repo.fullName}</h1>
              {repo.description && (
                <p className="text-xs text-zinc-500 truncate mt-0.5">{repo.description}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={`/dashboard/repos/${repoId}/graph`}
              className="flex items-center gap-2 px-4 py-2 border border-zinc-800 bg-[#09090b]/40 hover:bg-zinc-900/50 text-zinc-300 text-sm font-medium rounded-xl transition-all"
            >
              <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z" />
              </svg>
              View Graph
            </Link>
            <button
              onClick={openInChat}
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium rounded-xl transition-all hover:shadow-lg hover:shadow-purple-500/20"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
              Open in Chat
            </button>
          </div>
        </div>

        {/* Repo tree summary */}
        <div className="flex items-center gap-2 mt-3 text-xs text-zinc-500 flex-wrap">
          <span className="text-zinc-400 font-mono">branch: {repo.defaultBranch || 'main'}</span>
          <span className="text-zinc-700">·</span>
          <span>{contents.length} file{contents.length === 1 ? '' : 's'} in repo</span>
          {treeTruncated && (
            <span className="text-amber-500/90">· Tree truncated by GitHub — list may be incomplete</span>
          )}
        </div>
      </div>

      {/* Content area */}
      <div className="flex flex-1 overflow-hidden">
        {/* File tree */}
        <div className="w-80 border-r border-zinc-800/60 flex flex-col shrink-0 bg-[#0a0a0c]">
          {/* File list — full recursive tree */}
          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <div className="animate-spin w-5 h-5 border-2 border-purple-500 border-t-transparent rounded-full" />
              </div>
            ) : contents.length === 0 ? (
              <div className="text-center py-12 px-3 text-xs text-zinc-600 space-y-2">
                <p>No files loaded.</p>
                <p className="text-zinc-500">
                  Connect GitHub in login with a token for private repos, or check the branch name matches your default branch on GitHub.
                </p>
              </div>
            ) : (
              <div className="py-1">
                {contents.map((item) => (
                  <button
                    key={item.path}
                    onClick={() => {
                      if (item.type === 'dir') {
                        return;
                      }
                      void loadFile(item.path);
                    }}
                    className={`w-full flex items-center gap-2.5 px-4 py-2 text-left text-xs transition-all hover:bg-white/[0.04] group ${
                      selectedFile === item.path ? 'bg-purple-500/10 text-purple-300' : 'text-zinc-300'
                    }`}
                  >
                    <span className="text-sm shrink-0">{getFileIcon(item.name)}</span>
                    <span className="truncate font-mono text-left" title={item.path}>
                      {item.path}
                    </span>
                    {item.size !== undefined && item.type === 'file' && (
                      <span className="ml-auto text-[10px] text-zinc-600 shrink-0">
                        {formatSize(item.size)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* File count */}
          <div className="px-4 py-2.5 border-t border-zinc-800/40 text-[10px] text-zinc-600">
            {contents.length} file{contents.length === 1 ? '' : 's'} listed
          </div>
        </div>

        {/* File viewer */}
        <div className="flex-1 flex flex-col overflow-hidden bg-[#09090b]">
          {selectedFile ? (
            <>
              {/* File header */}
              <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-800/60 bg-zinc-900/30 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm">{getFileIcon(selectedFile)}</span>
                  <span className="text-xs text-zinc-300 font-mono truncate">{selectedFile}</span>
                  <span className="text-[10px] px-1.5 py-0.5 bg-zinc-800 text-zinc-500 rounded">
                    {getLanguageFromExt(selectedFile)}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => {
                      if (fileContent) navigator.clipboard.writeText(fileContent);
                    }}
                    className="text-[10px] text-zinc-500 hover:text-zinc-300 transition-colors flex items-center gap-1 px-2 py-1 rounded-md hover:bg-white/[0.05]"
                  >
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    Copy
                  </button>
                </div>
              </div>

              {/* File content */}
              {tourActive && tourStops[currentStopIndex] && (
                <div className="bg-[#0b0b0e] border-b border-zinc-800 p-5 space-y-3 shrink-0">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-purple-400">Onboarding Tour — Stop {currentStopIndex + 1} of {tourStops.length}</span>
                    <button
                      onClick={() => {
                        setTourActive(false);
                        setSelectedFile(null);
                      }}
                      className="text-zinc-500 hover:text-white"
                    >
                      End Tour
                    </button>
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">{tourStops[currentStopIndex].title}</h4>
                    <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{tourStops[currentStopIndex].explanation}</p>
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <div className="flex gap-2">
                      <button
                        onClick={handlePrevStop}
                        disabled={currentStopIndex === 0}
                        className="px-3 py-1 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 disabled:opacity-30 disabled:hover:bg-zinc-900 text-zinc-300 text-xs font-semibold rounded-lg"
                      >
                        ← Back
                      </button>
                      <button
                        onClick={handleNextStop}
                        disabled={currentStopIndex === tourStops.length - 1}
                        className="px-3 py-1 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 disabled:opacity-30 disabled:hover:bg-zinc-900 text-zinc-300 text-xs font-semibold rounded-lg"
                      >
                        Next →
                      </button>
                    </div>
                    <button
                      onClick={() => {
                        const file = tourStops[currentStopIndex].file_path;
                        const query = `Explain how the code in ${file} works.`;
                        router.push(`/dashboard/chat/new?repoId=${repoId}&q=${encodeURIComponent(query)}`);
                      }}
                      className="px-3 py-1 bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold rounded-lg"
                    >
                      Ask AI about this stop
                    </button>
                  </div>
                </div>
              )}

              <div className="flex-1 overflow-auto">
                {fileLoading ? (
                  <div className="flex items-center justify-center py-20">
                    <div className="animate-spin w-5 h-5 border-2 border-purple-500 border-t-transparent rounded-full" />
                  </div>
                ) : (
                  <pre className="p-5 text-xs font-mono leading-relaxed text-zinc-300">
                    <code>
                      {fileContent?.split('\n').map((line, i) => (
                        <div key={i} className="flex hover:bg-white/[0.02] group">
                          <span className="select-none text-zinc-700 text-right w-10 shrink-0 pr-4 group-hover:text-zinc-500">
                            {i + 1}
                          </span>
                          <span className="flex-1 whitespace-pre-wrap break-all">{line || ' '}</span>
                        </div>
                      ))}
                    </code>
                  </pre>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 overflow-auto p-8 w-full max-w-4xl mx-auto space-y-6">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-base font-bold text-white">Repository Overview</h2>
                  <p className="text-xs text-zinc-500 mt-1">Select a file from the explorer sidebar to view its code, or explore the architectural structure below.</p>
                </div>
                <div className="flex gap-2">
                  <Link
                    href={`/dashboard/repos/${repoId}/health`}
                    className="px-4 py-2 border border-zinc-800 bg-[#09090b]/40 hover:bg-zinc-900/50 text-zinc-300 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5"
                  >
                    <span>📊</span> Code Health
                  </Link>
                  <button
                    onClick={startTour}
                    disabled={tourLoading}
                    className="px-4 py-2 border border-zinc-800 bg-[#09090b]/40 hover:bg-zinc-900/50 text-zinc-300 text-xs font-bold rounded-xl transition-all"
                  >
                    {tourLoading ? "Loading Tour..." : "🚀 Start Codebase Tour"}
                  </button>
                  <button
                    onClick={exportDocs}
                    disabled={exporting}
                    className="px-4 py-2 border border-zinc-800 bg-purple-600/10 hover:bg-purple-600/20 text-purple-400 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <span>📦</span> {exporting ? "Exporting..." : "Export Static Docs"}
                  </button>
                </div>
              </div>

              {exportToast && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] rounded-lg font-mono leading-normal">
                  ✓ {exportToast}
                </div>
              )}

              {/* PR Review Form Card */}
              <div className="bg-[#0b0b0e] border border-zinc-800/80 rounded-2xl p-6 shadow-xl space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-400 text-sm">🤖</div>
                  <div>
                    <h3 className="text-xs font-semibold text-white">Automated PR Review Agent</h3>
                    <p className="text-[10px] text-zinc-500 mt-0.5">Submit a Pull Request number to run static code analysis, locate bugs, and post inline comments to GitHub.</p>
                  </div>
                </div>

                <form onSubmit={handlePRReview} className="flex gap-2">
                  <input
                    type="number"
                    value={prNumber}
                    onChange={(e) => setPrNumber(e.target.value)}
                    placeholder="Enter PR Number (e.g. 1)"
                    className="flex-1 bg-zinc-950/60 border border-zinc-900 rounded-xl px-4 py-2 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-purple-500/40"
                  />
                  <button
                    type="submit"
                    disabled={reviewLoading || !prNumber.trim()}
                    className="px-5 py-2 bg-purple-600 hover:bg-purple-500 disabled:bg-zinc-900 disabled:text-zinc-600 text-white text-xs font-bold rounded-xl shadow-lg transition-all"
                  >
                    {reviewLoading ? "Reviewing..." : "Run AI Review"}
                  </button>
                </form>

                {reviewToast && (
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] rounded-lg font-mono leading-normal">
                    ✓ {reviewToast}
                  </div>
                )}
              </div>

              {/* Commit Summaries Card */}
              {repo?.lastCommitSummary && (
                <div className="bg-[#0b0b0e] border border-zinc-800/80 rounded-2xl p-6 shadow-xl space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-400 text-sm">📝</div>
                    <div>
                      <h3 className="text-xs font-semibold text-white">Latest Synced Changes Summary</h3>
                      <p className="text-[9px] text-zinc-500 mt-0.5">Semantic AI summary of commit logs indexed during the last sync cycle.</p>
                    </div>
                  </div>
                  <div className="text-xs text-zinc-300 bg-zinc-950/40 border border-zinc-900/60 rounded-xl p-4 leading-relaxed font-sans">
                    {repo.lastCommitSummary}
                  </div>
                </div>
              )}

              {diagramLoading ? (
                <div className="bg-zinc-950/40 border border-zinc-900 rounded-xl p-12 text-center text-xs text-zinc-500 font-mono animate-pulse">
                  Analyzing codebase modules and composing Mermaid diagram...
                </div>
              ) : diagram ? (
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Architecture Diagram</h3>
                  <MermaidRenderer chart={diagram} />
                </div>
              ) : (
                <div className="bg-zinc-950/40 border border-zinc-900 rounded-xl p-8 text-center text-xs text-zinc-500 font-mono">
                  No architecture diagram available. Connect & sync a repository to compile one.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
