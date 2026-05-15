'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { mockApi } from '@/lib/mockApi';
import Link from 'next/link';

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

  const [repo, setRepo] = useState<Repository | null>(null);
  const [contents, setContents] = useState<RepoFileItem[]>([]);
  const [treeTruncated, setTreeTruncated] = useState(false);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [fileLoading, setFileLoading] = useState(false);

  // Load repo data
  useEffect(() => {
    const r = mockApi.getRepo(repoId);
    if (r) {
      setRepo(r as unknown as Repository);
    }
  }, [repoId]);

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
          <button
            onClick={openInChat}
            className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium rounded-xl transition-all hover:shadow-lg hover:shadow-purple-500/20 shrink-0"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
            Open in Chat
          </button>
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
            <div className="flex flex-col items-center justify-center h-full text-center px-6">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500/10 to-indigo-500/10 flex items-center justify-center mb-4">
                <svg className="w-8 h-8 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                </svg>
              </div>
              <h3 className="text-sm font-medium text-zinc-300 mb-1">Select a file to view</h3>
              <p className="text-xs text-zinc-500 max-w-xs">
                Click on a file in the sidebar to view its contents, or use &quot;Open in Chat&quot; to ask AI questions about this repository.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
