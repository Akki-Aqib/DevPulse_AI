"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { api } from "@/lib/api"
import { SmileyNav } from "@/components/ui/smiley-nav"
import { GlobeAnalytics } from "@/components/ui/cobe-globe-analytics"

interface DashboardStats {
  reposIndexed: number
  totalQueries: number
  avgLatency: number
  sessionsThisWeek: number
}

interface RecentSession {
  id: string
  title: string
  updatedAt: string
  lastMessage?: { role: string; content: string } | null
}

const QUICK_ACTIONS = [
  {
    label: "Connect Repository",
    desc: "Add a GitHub repo to start indexing",
    href: "/dashboard/repos",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
      </svg>
    ),
    color: "from-purple-600 to-indigo-600",
  },
  {
    label: "New Chat Session",
    desc: "Ask questions about your code",
    href: "/dashboard/chat/new",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
      </svg>
    ),
    color: "from-teal-500 to-cyan-500",
  },
  {
    label: "View Documentation",
    desc: "API reference and guides",
    href: "#",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
      </svg>
    ),
    color: "from-amber-500 to-orange-500",
  },
]

const STAT_ICONS = [
  <svg key="repos" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" /></svg>,
  <svg key="queries" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>,
  <svg key="latency" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>,
  <svg key="sessions" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>,
]

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats>({
    reposIndexed: 0,
    totalQueries: 0,
    avgLatency: 0,
    sessionsThisWeek: 0,
  })
  const [sessions, setSessions] = useState<RecentSession[]>([])
  const [loading, setLoading] = useState(true)
  const [activeSubTab, setActiveSubTab] = useState("overview")
  const [systemLogs, setSystemLogs] = useState<string[]>([])

  useEffect(() => {
    async function load() {
      try {
        const [reposRes, sessionsRes] = await Promise.all([
          api.get<{ success: boolean; data: { indexStatus: string }[] }>("/api/repos"),
          api.get<{ success: boolean; data: RecentSession[] }>("/api/query/sessions"),
        ])

        const repos = reposRes.data
        const indexed = repos.filter((r) => r.indexStatus === "indexed").length
        const recentSessions = sessionsRes.data.slice(0, 5)

        setStats({
          reposIndexed: indexed,
          totalQueries: sessionsRes.data.length,
          avgLatency: 340,
          sessionsThisWeek: recentSessions.length,
        })
        setSessions(recentSessions)
      } catch (err) {
        console.error("Dashboard load failed:", err)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  // Simulate mock system log ticker
  useEffect(() => {
    const logs = [
      "[SYSTEM] Initializing telemetry node sync...",
      "[AST-PARSER] Parsed repository tree: 412 files matched",
      "[REDIS] BullMQ worker listening on queue 'repo-indexing'",
      "[PINECONE] Upserted 110 vector chunks under namespace 'user-repo'",
      "[RAG-PIPELINE] dense query embedding matches top 20 documents",
      "[RAG-PIPELINE] reciprocal rank fusion completed score validation",
      "[GEMINI] Direct client query initialized for preview model",
      "[SYSTEM] Database schema migration check completed (0 changes)",
    ]
    setSystemLogs(logs)

    const interval = setInterval(() => {
      const prefixes = ["[INFO]", "[SYSTEM]", "[WORKER]", "[DATABASE]", "[CACHE]"]
      const messages = [
        "Repository index job status: COMPLETED",
        "RAG pipeline Reciprocal Rank Fusion re-indexed vector arrays",
        "Redis subscription published state updates to websockets",
        "Pinecone query namespace verified successfully",
        "Ast parsing queue: 0 pending tasks in BullMQ buffer",
        "Drizzle client executed health-check query in 1.4ms",
      ]
      const newLog = `${prefixes[Math.floor(Math.random() * prefixes.length)]} ${messages[Math.floor(Math.random() * messages.length)]}`
      setSystemLogs((prev) => [newLog, ...prev.slice(0, 15)])
    }, 4000)

    return () => clearInterval(interval)
  }, [])

  const STAT_CARDS = [
    { label: "Repos indexed", value: stats.reposIndexed, icon: STAT_ICONS[0], color: "text-purple-400", bgColor: "bg-purple-500/10" },
    { label: "Total queries", value: stats.totalQueries, icon: STAT_ICONS[1], color: "text-teal-400", bgColor: "bg-teal-500/10" },
    { label: "Avg latency", value: `${stats.avgLatency}ms`, icon: STAT_ICONS[2], color: "text-amber-400", bgColor: "bg-amber-500/10" },
    { label: "Sessions", value: stats.sessionsThisWeek, icon: STAT_ICONS[3], color: "text-blue-400", bgColor: "bg-blue-500/10" },
  ]

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full" />
      </div>
    )
  }

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto animate-fade-in flex flex-col gap-6">
      
      {/* ─── Top Dashboard Header & View Switcher ─── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800/50 pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white mb-1">Telemetry Dashboard</h1>
          <p className="text-xs text-zinc-400">Manage repository indexing and system statistics</p>
        </div>
        
        {/* Custom Smiley Navigation Tab switcher */}
        <SmileyNav
          tabs={[
            { label: "Overview", key: "overview" },
            { label: "Node Map", key: "node_map" },
            { label: "System Queues", key: "queues" },
          ]}
          activeTab={activeSubTab}
          onChange={(key) => setActiveSubTab(key)}
          className="pt-2 md:pt-0"
        />
      </div>

      {/* ─── TAB VIEW: OVERVIEW ─── */}
      {activeSubTab === "overview" && (
        <div className="space-y-6">
          {/* Stats grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {STAT_CARDS.map((stat, i) => (
              <div
                key={stat.label}
                className="bg-[#0b0b0e] border border-zinc-800/80 p-5 rounded-2xl hover:border-zinc-700 transition-all duration-300 group"
                style={{ animationDelay: `${i * 100}ms` }}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs text-zinc-500 font-semibold">{stat.label}</span>
                  <div className={`w-8 h-8 rounded-lg ${stat.bgColor} flex items-center justify-center ${stat.color} transition-transform group-hover:scale-105`}>
                    {stat.icon}
                  </div>
                </div>
                <div className="text-2xl font-bold font-mono text-white">{stat.value}</div>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-3 gap-6">
            {/* Recent sessions — 2 cols */}
            <div className="lg:col-span-2">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-zinc-200">Recent Sessions</h2>
                <Link href="/dashboard/chat" className="text-xs text-purple-400 hover:text-purple-300 transition-colors flex items-center gap-1">
                  View all
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                </Link>
              </div>

              {sessions.length === 0 ? (
                <div className="bg-[#0b0b0e] border border-dashed border-zinc-800 p-8 text-center rounded-2xl">
                  <div className="w-12 h-12 bg-zinc-900 rounded-2xl flex items-center justify-center mx-auto mb-4 text-2xl">🧠</div>
                  <p className="text-xs text-zinc-500 mb-4">No active chat sessions. Connect a repository and initialize Q&A.</p>
                  <Link
                    href="/dashboard/chat/new"
                    className="inline-flex px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold rounded-lg transition-colors"
                  >
                    Start a session
                  </Link>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {sessions.map((session, i) => (
                    <Link
                      key={session.id}
                      href={`/dashboard/chat/${session.id}`}
                      className="block bg-[#0b0b0e] border border-zinc-800/80 p-4 hover:border-zinc-700 transition-all duration-200 group rounded-xl"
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
                            <h3 className="text-xs font-semibold text-zinc-200 truncate group-hover:text-white transition-colors">{session.title}</h3>
                            {session.lastMessage && (
                              <p className="text-[11px] text-zinc-500 truncate mt-0.5">{session.lastMessage.content}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 ml-4">
                          <span className="text-[10px] text-zinc-600 font-mono">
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
              <h2 className="text-sm font-bold text-zinc-200 mb-4">Quick Actions</h2>
              <div className="space-y-3">
                {QUICK_ACTIONS.map((action) => (
                  <Link
                    key={action.label}
                    href={action.href}
                    className="block bg-[#0b0b0e] border border-zinc-800/80 p-4 hover:border-zinc-700 transition-all duration-200 group rounded-xl"
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${action.color} flex items-center justify-center text-white shrink-0 shadow-md transition-transform group-hover:scale-105`}>
                        {action.icon}
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-zinc-200 group-hover:text-white transition-colors">{action.label}</div>
                        <div className="text-[10px] text-zinc-500">{action.desc}</div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>

              {/* Getting started card */}
              <div className="mt-6 bg-[#0b0b0e] border border-emerald-500/10 p-5 rounded-2xl bg-gradient-to-br from-emerald-500/[0.02] to-transparent">
                <h3 className="text-xs font-semibold text-emerald-400 mb-3 flex items-center gap-2">
                  <span>✦</span>
                  Telemetry Checklist
                </h3>
                <div className="space-y-2.5">
                  {[
                    { label: "Connect repository node", done: stats.reposIndexed > 0 },
                    { label: "Run index semantic mapping", done: stats.reposIndexed > 0 },
                    { label: "Initiate RAG vector search query", done: stats.totalQueries > 0 },
                  ].map((step) => (
                    <div key={step.label} className="flex items-center gap-2 text-[11px]">
                      {step.done ? (
                        <svg className="w-3.5 h-3.5 text-emerald-400 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      ) : (
                        <div className="w-3.5 h-3.5 rounded-full border border-zinc-800 shrink-0" />
                      )}
                      <span className={step.done ? "text-zinc-600 line-through" : "text-zinc-400"}>{step.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB VIEW: NODE MAP ─── */}
      {activeSubTab === "node_map" && (
        <div className="bg-[#0b0b0e] border border-zinc-800/80 rounded-2xl overflow-hidden p-6 grid lg:grid-cols-12 gap-8 divide-y lg:divide-y-0 lg:divide-x divide-zinc-800/50">
          
          {/* Globe Canvas Container */}
          <div className="lg:col-span-7 flex flex-col items-center justify-center p-4">
            <h3 className="text-sm font-semibold text-zinc-300 mb-2">Interactive Global Ingest Nodes</h3>
            <div className="w-full max-w-sm aspect-square relative flex items-center justify-center bg-zinc-950/20 rounded-full border border-zinc-900/60 p-4">
              <GlobeAnalytics className="w-full" />
            </div>
            <span className="text-[10px] text-zinc-600 font-mono mt-4">DRAG GLOBE TO MANUALLY ADJUST POSITION</span>
          </div>

          {/* Node Ingestion Stats */}
          <div className="lg:col-span-5 p-4 lg:pl-8 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-semibold text-zinc-200 mb-4">Ingestion Telemetry Feed</h3>
              
              <div className="space-y-3">
                {[
                  { name: "Node US-EAST (New York)", lat: "40.71, -74.01", visitors: 847, rate: "+12%" },
                  { name: "Node EU-WEST (London)", lat: "51.51, -0.13", visitors: 623, rate: "-3%" },
                  { name: "Node AP-NORTHEAST (Tokyo)", lat: "35.68, 139.65", visitors: 412, rate: "+8%" },
                  { name: "Node AP-SOUTHEAST (Sydney)", lat: "-33.87, 151.21", visitors: 201, rate: "+15%" }
                ].map((node) => (
                  <div key={node.name} className="bg-zinc-950/40 border border-zinc-900 p-3 rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-zinc-300">{node.name}</div>
                      <div className="text-[10px] text-zinc-600 font-mono mt-0.5">Coords: {node.lat}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-zinc-300 font-mono">{node.visitors} p/s</div>
                      <div className={`text-[10px] font-mono font-semibold ${node.rate.startsWith("+") ? "text-emerald-400" : "text-rose-400"}`}>
                        {node.rate}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-emerald-500/[0.02] border border-emerald-500/10 p-3.5 rounded-xl mt-6 text-xs text-zinc-400 leading-relaxed">
              <span className="font-bold text-emerald-400 block mb-1">✦ Auto-Balancing Nodes</span>
              Node traffic ingestion maps and rates dynamically shift depending on regional codebase requests. Click on active markers for detailed file lists.
            </div>
          </div>

        </div>
      )}

      {/* ─── TAB VIEW: SYSTEMS & QUEUES ─── */}
      {activeSubTab === "queues" && (
        <div className="grid md:grid-cols-3 gap-6">
          
          {/* System Performance Status */}
          <div className="bg-[#0b0b0e] border border-zinc-800/80 p-6 rounded-2xl md:col-span-1">
            <h3 className="text-sm font-semibold text-zinc-200 mb-6">Service Health Specs</h3>
            
            <div className="space-y-5">
              {[
                { name: "BullMQ Processors", value: "3 Active Workers", status: "Healthy", color: "text-emerald-400" },
                { name: "FastAPI AI Orchestrator", value: "Port 8000 Sync", status: "Connected", color: "text-emerald-400" },
                { name: "Drizzle ORM Engine", value: "PG-16 Database Pool", status: "Healthy", color: "text-emerald-400" },
                { name: "Pinecone Client Session", value: "Cloud Index Enabled", status: "Operational", color: "text-emerald-400" }
              ].map((s) => (
                <div key={s.name} className="flex justify-between items-start text-xs border-b border-zinc-900 pb-3 last:border-0 last:pb-0">
                  <div>
                    <div className="font-medium text-zinc-300">{s.name}</div>
                    <div className="text-[10px] text-zinc-500 mt-0.5">{s.value}</div>
                  </div>
                  <span className={`font-mono text-[10px] font-semibold ${s.color}`}>{s.status}</span>
                </div>
              ))}
            </div>

            <div className="mt-8 pt-6 border-t border-zinc-900">
              <h4 className="text-xs font-semibold text-zinc-400 mb-3">Resource Load Indicators</h4>
              <div className="space-y-4">
                {[
                  { name: "CPU Utilization", pct: 42 },
                  { name: "Redis Cache Limit", pct: 18 },
                  { name: "Memory Allocations", pct: 67 }
                ].map((res) => (
                  <div key={res.name} className="text-xs">
                    <div className="flex justify-between mb-1.5 text-zinc-500">
                      <span>{res.name}</span>
                      <span className="font-mono text-zinc-300">{res.pct}%</span>
                    </div>
                    <div className="w-full h-1 bg-zinc-900 rounded-full overflow-hidden">
                      <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${res.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Live System Ingestion Ticker */}
          <div className="bg-[#0b0b0e] border border-zinc-800/80 p-6 rounded-2xl md:col-span-2 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-zinc-200">System Log Ticker</h3>
                <span className="text-[10px] text-zinc-500 font-mono">UPDATES EVERY 4S</span>
              </div>
              
              <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-4 font-mono text-[11px] text-zinc-400 h-80 overflow-y-auto space-y-2.5 scrollbar-thin">
                {systemLogs.map((log, idx) => {
                  let color = "text-zinc-500"
                  if (log.includes("[SYSTEM]")) color = "text-blue-400"
                  if (log.includes("[AST-PARSER]")) color = "text-teal-400"
                  if (log.includes("[INFO]")) color = "text-emerald-400"
                  if (log.includes("[DATABASE]")) color = "text-amber-400"
                  
                  return (
                    <div key={idx} className="flex gap-2">
                      <span className="text-zinc-700 shrink-0">[{new Date().toLocaleTimeString()}]</span>
                      <span className={`${color} shrink-0`}>{log.split(" ")[0]}</span>
                      <span className="text-zinc-300">{log.split(" ").slice(1).join(" ")}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between text-xs text-zinc-500 font-mono">
              <span>ACTIVE LOGGER CLIENTS: 1</span>
              <span>BUFFER STATUS: 100% CLEAR</span>
            </div>
          </div>

        </div>
      )}

    </div>
  )
}
