'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useStream } from '@/hooks/useStream';
import { MessageBubble } from '@/components/chat/MessageBubble';
import { ChatInput } from '@/components/chat/ChatInput';
import { mockApi, fetchRepoTree, fetchFileContent } from '@/lib/mockApi';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: Array<{ file: string; lines: string; function: string; language: string }>;
  latencyMs?: number;
  createdAt: string;
}

interface Session {
  id: string;
  title: string;
  repositoryId: string;
  repoFullName?: string;
  updatedAt: string;
}

type SessionsResponse = { success: boolean; data: Array<Session & { lastMessage?: { role: string; content: string } | null }> };
type MessagesResponse = { success: boolean; data: Message[] };
type ReposResponse = { success: boolean; data: Array<{ id: string; fullName: string; indexStatus: string; defaultBranch?: string }> };

export default function ChatPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionId = params?.sessionId as string | undefined;
  const isNewSession = sessionId === 'new';
  const { accessToken, user } = useAuth();

  const [sessions, setSessions] = useState<Array<Session & { lastMessage?: { role: string; content: string } | null }>>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [repos, setRepos] = useState<Array<{ id: string; fullName: string; defaultBranch?: string }>>([]);
  const [selectedRepo, setSelectedRepo] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [repoFileList, setRepoFileList] = useState<string[]>([]);
  const [repoContext, setRepoContext] = useState<string>('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { content, sources, isStreaming, latencyMs, error, stream, reset } = useStream();

  // Check for repoId from URL params
  useEffect(() => {
    const urlRepoId = searchParams?.get('repoId');
    if (urlRepoId) {
      setSelectedRepo(urlRepoId);
    }
  }, [searchParams]);

  // Load sessions and repos
  useEffect(() => {
    async function load() {
      try {
        const [sessRes, repoRes] = await Promise.all([
          api.get<SessionsResponse>('/api/query/sessions'),
          api.get<ReposResponse>('/api/repos'),
        ]);
        setSessions(sessRes.data);
        const indexedRepos = repoRes.data.filter((r) => r.indexStatus === 'indexed');
        setRepos(indexedRepos);
        if (indexedRepos.length > 0 && !selectedRepo) {
          setSelectedRepo(indexedRepos[0]!.id);
        }
      } catch (err) {
        console.error('Failed to load:', err);
      }
    }
    load();
  }, []);

  // Load repo file list when repo changes (for AI context)
  useEffect(() => {
    async function loadRepoFiles() {
      if (!selectedRepo) return;
      const repo = repos.find(r => r.id === selectedRepo) || mockApi.getRepo(selectedRepo);
      if (!repo) return;

      const fullName = repo.fullName;
      const [owner, repoName] = fullName.split('/');
      if (!owner || !repoName) return;

      try {
        const token = user?.githubToken || null;
        const tree = await fetchRepoTree(owner, repoName, 'main', token);
        const fileNames = tree.filter(f => f.type === 'file').map(f => f.path);
        setRepoFileList(fileNames);

        // Load a few key files for context
        const keyFiles = fileNames.filter(f =>
          f.match(/readme\.md|package\.json|index\.(ts|js|py)|main\.(ts|js|py)|app\.(ts|js|py)/i)
        ).slice(0, 3);

        let contextStr = '';
        for (const filePath of keyFiles) {
          try {
            const content = await fetchFileContent(owner, repoName, filePath, token);
            contextStr += `\n--- ${filePath} ---\n${content.slice(0, 2000)}\n`;
          } catch { /* skip */ }
        }
        setRepoContext(contextStr);
      } catch (err) {
        console.error('Failed to load repo tree:', err);
      }
    }
    loadRepoFiles();
  }, [selectedRepo, repos, user?.githubToken]);

  // Load messages when session changes
  useEffect(() => {
    if (!sessionId || isNewSession) {
      setMessages([]);
      setActiveSession(null);
      return;
    }
    async function loadMessages() {
      try {
        const res = await api.get<MessagesResponse>(`/api/query/sessions/${sessionId}/messages`);
        setMessages(res.data);
        const session = sessions.find((s) => s.id === sessionId);
        if (session) {
          setActiveSession(session);
          setSelectedRepo(session.repositoryId);
        }
      } catch (err) {
        console.error('Failed to load messages:', err);
      }
    }
    loadMessages();
  }, [sessionId, sessions]);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, content]);

  const handleSend = useCallback(
    async (question: string) => {
      const repoId = activeSession?.repositoryId ?? selectedRepo;
      if (!repoId) return;

      // Get repo info
      const repo = repos.find(r => r.id === repoId) || mockApi.getRepo(repoId);
      const repoName = repo?.fullName || '';

      // Build conversation history
      const history = messages.map(m => ({ role: m.role, content: m.content }));

      // Add user message to UI immediately
      const userMsg: Message = {
        id: `temp-${Date.now()}`,
        role: 'user',
        content: question,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      reset();

      // Stream the response with repo context
      await stream(
        question,
        repoId,
        isNewSession ? undefined : sessionId,
        accessToken ?? undefined,
        repoContext,
        repoName,
        repoFileList,
        history,
      );
    },
    [activeSession, selectedRepo, sessionId, isNewSession, accessToken, stream, reset, repoContext, repoFileList, messages, repos],
  );

  // When streaming completes, add assistant message
  useEffect(() => {
    if (!isStreaming && content && latencyMs > 0) {
      const assistantMsg: Message = {
        id: `temp-ai-${Date.now()}`,
        role: 'assistant',
        content,
        sources,
        latencyMs,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      reset();
    }
  }, [isStreaming, content, sources, latencyMs, reset]);

  const filteredSessions = sessions.filter((s) =>
    s.title.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const selectedRepoName = repos.find(r => r.id === selectedRepo)?.fullName || mockApi.getRepo(selectedRepo)?.fullName;

  return (
    <div className="flex h-full">
      {/* Session sidebar */}
      <div className="w-72 border-r border-zinc-800/60 flex-col shrink-0 hidden md:flex bg-[#0a0a0c]">
        {/* Search */}
        <div className="p-3 border-b border-zinc-800/60">
          <div className="relative">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Search sessions..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-zinc-900/50 border border-zinc-800/60 rounded-lg text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-700 transition-colors"
            />
          </div>
        </div>

        {/* Session list */}
        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {filteredSessions.map((session) => (
            <button
              key={session.id}
              onClick={() => router.push(`/dashboard/chat/${session.id}`)}
              className={`w-full block p-3 rounded-xl text-left transition-all duration-200 ${
                session.id === sessionId
                  ? 'bg-white/[0.06] text-white'
                  : 'text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-200'
              }`}
            >
              <div className="text-xs font-medium truncate">{session.title}</div>
              {session.repoFullName && (
                <div className="text-[10px] text-purple-400/60 truncate mt-0.5 font-mono">
                  {session.repoFullName}
                </div>
              )}
              {session.lastMessage && (
                <div className="text-[10px] text-zinc-600 truncate mt-0.5">
                  {session.lastMessage.content}
                </div>
              )}
              <div className="text-[10px] text-zinc-700 mt-1">
                {new Date(session.updatedAt).toLocaleDateString()}
              </div>
            </button>
          ))}
          {filteredSessions.length === 0 && (
            <div className="text-center py-8 text-xs text-zinc-600">No sessions found</div>
          )}
        </div>

        {/* New session */}
        <div className="p-3 border-t border-zinc-800/60">
          <button
            onClick={() => router.push('/dashboard/chat/new')}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 bg-purple-600 hover:bg-purple-500 text-white text-xs font-medium rounded-xl transition-all hover:shadow-lg hover:shadow-purple-500/20"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            New session
          </button>
        </div>
      </div>

      {/* Chat area */}
      <div className="flex-1 flex flex-col">
        {/* Repo selector for new sessions */}
        {isNewSession && repos.length > 0 && (
          <div className="px-6 py-3 border-b border-zinc-800/60 bg-zinc-900/30">
            <div className="flex items-center gap-3">
              <span className="text-xs text-zinc-500">Repository:</span>
              <select
                value={selectedRepo}
                onChange={(e) => setSelectedRepo(e.target.value)}
                className="bg-zinc-800/50 border border-zinc-700 text-xs text-white rounded-lg px-3 py-1.5 focus:outline-none focus:border-purple-500/50"
              >
                {repos.map((r) => (
                  <option key={r.id} value={r.id}>{r.fullName}</option>
                ))}
              </select>
              {repoFileList.length > 0 && (
                <span className="text-[10px] text-zinc-600">
                  {repoFileList.length} files loaded for context
                </span>
              )}
            </div>
          </div>
        )}

        {/* Active session repo info */}
        {activeSession && selectedRepoName && (
          <div className="px-6 py-2.5 border-b border-zinc-800/60 bg-zinc-900/20">
            <div className="flex items-center gap-2">
              <span className="text-[11px] px-2.5 py-1 bg-purple-500/10 text-purple-400 rounded-lg font-mono border border-purple-500/10">
                📁 {selectedRepoName}
              </span>
              {repoFileList.length > 0 && (
                <span className="text-[10px] text-zinc-600">
                  {repoFileList.length} files indexed
                </span>
              )}
            </div>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6">
          {messages.length === 0 && !isStreaming ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500/10 to-indigo-500/10 flex items-center justify-center mb-4">
                <svg className="w-8 h-8 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                </svg>
              </div>
              <h2 className="text-lg font-medium text-zinc-300 mb-2">Ask anything about your codebase</h2>
              <p className="text-sm text-zinc-500 max-w-md mb-6">
                {selectedRepoName
                  ? `DevPulse AI will analyze ${selectedRepoName} and answer your questions.`
                  : 'Select a repository and ask about architecture, functions, patterns, or bugs.'}
              </p>
              <div className="flex flex-wrap gap-2 justify-center max-w-lg">
                {[
                  'What is the project structure?',
                  'Explain the main components',
                  'How does the data flow work?',
                  'List all API endpoints',
                ].map((q) => (
                  <button
                    key={q}
                    onClick={() => handleSend(q)}
                    className="text-xs px-3 py-2 bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-400 hover:text-white hover:border-zinc-700 transition-all"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg) => (
                <MessageBubble
                  key={msg.id}
                  role={msg.role}
                  content={msg.content}
                  sources={msg.sources}
                  latencyMs={msg.latencyMs}
                />
              ))}
              {/* Streaming message */}
              {isStreaming && (
                <MessageBubble
                  role="assistant"
                  content={content}
                  isStreaming={true}
                />
              )}
              {error && (
                <div className="text-sm text-red-400 bg-red-500/10 rounded-xl p-4 mb-4 border border-red-500/20 flex items-center gap-2">
                  <svg className="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
                  {error}
                </div>
              )}
              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {/* Input */}
        <ChatInput
          onSubmit={handleSend}
          isStreaming={isStreaming}
          repoName={selectedRepoName}
        />
      </div>
    </div>
  );
}
