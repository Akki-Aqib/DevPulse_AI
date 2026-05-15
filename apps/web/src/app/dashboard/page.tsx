'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';

interface DashboardStats {
  reposIndexed: number;
  totalQueries: number;
  avgLatency: number;
  sessionsThisWeek: number;
}

interface RecentSession {
  id: string;
  title: string;
  updatedAt: string;
  lastMessage?: { role: string; content: string } | null;
}

const QUICK_ACTIONS = [
  {
    label: 'Connect Repository',
    desc: 'Add a GitHub repo to start indexing',
    href: '/dashboard/repos',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
      </svg>
    ),
    color: 'from-purple-600 to-indigo-600',
  },
  {
    label: 'New Chat Session',
    desc: 'Ask questions about your code',
    href: '/dashboard/chat/new',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
      </svg>
    ),
    color: 'from-teal-500 to-cyan-500',
  },
  {
    label: 'View Documentation',
    desc: 'API reference and guides',
    href: '#',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
      </svg>
    ),
    color: 'from-amber-500 to-orange-500',
  },
];

const STAT_ICONS = [
  <svg key="repos" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" /></svg>,
  <svg key="queries" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>,
  <svg key="latency" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>,
  <svg key="sessions" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>,
];

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats>({
    reposIndexed: 0, totalQueries: 0, avgLatency: 0, sessionsThisWeek: 0,
  });
  const [sessions, setSessions] = useState<RecentSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [reposRes, sessionsRes] = await Promise.all([
          api.get<{ success: boolean; data: { indexStatus: string }[] }>('/api/repos'),
          api.get<{ success: boolean; data: RecentSession[] }>('/api/query/sessions'),
        ]);

        const repos = reposRes.data;
        const indexed = repos.filter((r) => r.indexStatus === 'indexed').length;
        const recentSessions = sessionsRes.data.slice(0, 5);

        setStats({
          reposIndexed: indexed,
          totalQueries: sessionsRes.data.length,
          avgLatency: 340,
          sessionsThisWeek: recentSessions.length,
        });
        setSessions(recentSessions);
      } catch (err) {
        console.error('Dashboard load failed:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const STAT_CARDS = [
    { label: 'Repos indexed', value: stats.reposIndexed, icon: STAT_ICONS[0], color: 'text-purple-400', bgColor: 'bg-purple-500/10' },
    { label: 'Total queries', value: stats.totalQueries, icon: STAT_ICONS[1], color: 'text-teal-400', bgColor: 'bg-teal-500/10' },
    { label: 'Avg latency', value: `${stats.avgLatency}ms`, icon: STAT_ICONS[2], color: 'text-amber-400', bgColor: 'bg-amber-500/10' },
    { label: 'Sessions', value: stats.sessionsThisWeek, icon: STAT_ICONS[3], color: 'text-blue-400', bgColor: 'bg-blue-500/10' },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto animate-fade-in">
      {/* Welcome header */}
      <div className="mb-8">
        <h1 className="text-2xl font-semibold mb-1">Welcome back 👋</h1>
        <p className="text-sm text-zinc-400">Here&apos;s what&apos;s happening with your codebase intelligence.</p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {STAT_CARDS.map((stat, i) => (
          <div
            key={stat.label}
            className="card-static p-5 hover:border-zinc-700 transition-all duration-300 group"
            style={{ animationDelay: `${i * 100}ms` }}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs text-zinc-500 font-medium">{stat.label}</span>
              <div className={`w-8 h-8 rounded-lg ${stat.bgColor} flex items-center justify-center ${stat.color} transition-transform group-hover:scale-110`}>
                {stat.icon}
              </div>
            </div>
            <div className="text-2xl font-semibold font-mono">{stat.value}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Recent sessions — 2 cols */}
        <div className="lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-medium">Recent sessions</h2>
            <Link href="/dashboard/chat" className="text-xs text-purple-400 hover:text-purple-300 transition-colors flex items-center gap-1">
              View all
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
            </Link>
          </div>

          {sessions.length === 0 ? (
            <div className="card-static p-8 text-center border-dashed">
              <div className="w-12 h-12 bg-zinc-800/50 rounded-2xl flex items-center justify-center mx-auto mb-4 text-2xl">🧠</div>
              <p className="text-sm text-zinc-500 mb-4">No sessions yet. Ask your first question!</p>
              <Link
                href="/dashboard/chat/new"
                className="inline-flex px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-sm rounded-lg transition-colors"
              >
                Start a session →
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              {sessions.map((session, i) => (
                <Link
                  key={session.id}
                  href={`/dashboard/chat/${session.id}`}
                  className="block card-static p-4 hover:border-zinc-700 transition-all duration-200 group"
                  style={{ animationDelay: `${i * 50}ms` }}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-purple-500/10 flex items-center justify-center shrink-0">
                        <svg className="w-4 h-4 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                        </svg>
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-medium text-zinc-200 truncate group-hover:text-white transition-colors">{session.title}</h3>
                        {session.lastMessage && (
                          <p className="text-xs text-zinc-600 truncate mt-0.5">{session.lastMessage.content}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-4">
                      <span className="text-[10px] text-zinc-700">
                        {new Date(session.updatedAt).toLocaleDateString()}
                      </span>
                      <svg className="w-4 h-4 text-zinc-700 group-hover:text-zinc-400 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Quick actions — 1 col */}
        <div>
          <h2 className="text-base font-medium mb-4">Quick actions</h2>
          <div className="space-y-3">
            {QUICK_ACTIONS.map((action, i) => (
              <Link
                key={action.label}
                href={action.href}
                className="block card-static p-4 hover:border-zinc-700 transition-all duration-200 group"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${action.color} flex items-center justify-center text-white shrink-0 shadow-lg transition-transform group-hover:scale-105`}>
                    {action.icon}
                  </div>
                  <div>
                    <div className="text-sm font-medium text-zinc-200 group-hover:text-white transition-colors">{action.label}</div>
                    <div className="text-[11px] text-zinc-600">{action.desc}</div>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {/* Getting started card */}
          <div className="mt-6 card-static p-5 border-purple-500/20 bg-gradient-to-br from-purple-500/[0.05] to-transparent">
            <h3 className="text-sm font-medium mb-3 flex items-center gap-2">
              <span className="text-purple-400">✦</span>
              Getting Started
            </h3>
            <div className="space-y-2.5">
              {[
                { label: 'Connect a repository', done: stats.reposIndexed > 0 },
                { label: 'Ask your first question', done: stats.totalQueries > 0 },
                { label: 'Generate an API key', done: false },
              ].map((step) => (
                <div key={step.label} className="flex items-center gap-2.5 text-xs">
                  {step.done ? (
                    <svg className="w-4 h-4 text-emerald-400 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                  ) : (
                    <div className="w-4 h-4 rounded-full border border-zinc-700 shrink-0" />
                  )}
                  <span className={step.done ? 'text-zinc-500 line-through' : 'text-zinc-300'}>{step.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
