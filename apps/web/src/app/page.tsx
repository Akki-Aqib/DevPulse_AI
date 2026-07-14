"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { GlobeAnalytics } from "@/components/ui/cobe-globe-analytics"
import { SmileyNav } from "@/components/ui/smiley-nav"

const FEATURES = [
  {
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
      </svg>
    ),
    title: "Instant Code Comprehension",
    description: "Ask natural language queries about codebases and receive answers backed by AST-level context matching.",
    color: "from-purple-600 to-indigo-600",
    glow: "rgba(139, 92, 246, 0.25)"
  },
  {
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4" />
      </svg>
    ),
    title: "AST-Aware Parsing",
    description: "Tree-sitter compilation translates source code structure, identifying classes, methods, and API definitions.",
    color: "from-teal-500 to-cyan-500",
    glow: "rgba(45, 212, 191, 0.25)"
  },
  {
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
      </svg>
    ),
    title: "Isolated AES Security",
    description: "Code context remains secured. Encrypted OAuth connections with fine-tuned directory access scopes.",
    color: "from-amber-500 to-orange-500",
    glow: "rgba(245, 158, 11, 0.25)"
  },
  {
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 12c0-1.232-.046-2.453-.138-3.662a4.006 4.006 0 00-3.7-3.7 48.678 48.678 0 00-7.324 0 4.006 4.006 0 00-3.7 3.7c-.017.22-.032.441-.046.662M19.5 12l3-3m-3 3l-3-3M4.5 12c0 1.232.046 2.453.138 3.662a4.006 4.006 0 003.7 3.7 48.656 48.656 0 007.324 0 4.006 4.006 0 003.7-3.7c.017-.22.032-.441.046-.662M4.5 12l-3 3m3-3l3-3" />
      </svg>
    ),
    title: "6-Stage Hybrid RAG",
    description: "Combines dense semantic Pinecone searches with sparse keyword BM25 retrieval for exact code location matching.",
    color: "from-blue-500 to-violet-500",
    glow: "rgba(59, 130, 246, 0.25)"
  }
]

export default function RedesignedLandingPage() {
  const [activeTab, setActiveTab] = useState("home")
  const [scrollY, setScrollY] = useState(0)
  
  // Interactive Sandbox Feature States
  const [playgroundTab, setPlaygroundTab] = useState<"rag" | "ast" | "chat" | "security">("chat")
  
  // Chat Simulator State
  const [chatQuestion, setChatQuestion] = useState("")
  const [chatLog, setChatLog] = useState<Array<{ role: "user" | "assistant", text: string, files?: string[] }>>([
    { role: "assistant", text: "Hello! Ask me any questions about the current codebase. Select a sample query to see how the RAG model returns exact citations.", files: [] }
  ])
  const [chatLoading, setChatLoading] = useState(false)

  // Security Simulator state
  const [tokenInput, setTokenInput] = useState("gho_1x9f8u29a83hdj7284ak0192hds")
  const [tokenEncrypted, setTokenEncrypted] = useState("")
  const [encrypting, setEncrypting] = useState(false)

  // AST Simulator Selected Node
  const [selectedASTNode, setSelectedASTNode] = useState<string | null>("class")

  useEffect(() => {
    const handleScroll = () => {
      setScrollY(window.scrollY)
      const sections = ["features", "pricing"]
      let currentSection = "home"
      for (const section of sections) {
        const el = document.getElementById(section)
        if (el && window.scrollY >= el.offsetTop - 120) {
          currentSection = section
        }
      }
      setActiveTab(currentSection)
    }
    window.addEventListener("scroll", handleScroll, { passive: true })
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  const handleNavChange = (key: string) => {
    if (key === "dashboard") {
      window.location.href = "/dashboard"
      return
    }
    setActiveTab(key)
    if (key === "home") {
      window.scrollTo({ top: 0, behavior: "smooth" })
    } else {
      const el = document.getElementById(key)
      if (el) {
        window.scrollTo({ top: el.offsetTop - 80, behavior: "smooth" })
      }
    }
  }

  // Handle Q&A Simulator submit
  const handleChatSimulate = (qText: string) => {
    if (chatLoading || !qText.trim()) return
    setChatLoading(true)
    setChatLog(prev => [...prev, { role: "user", text: qText }])
    
    setTimeout(() => {
      let answer = ""
      let files: string[] = []
      
      if (qText.toLowerCase().includes("auth")) {
        answer = "The repository implements GitHub OAuth flow using custom PKCE validation. Authorization is handled under auth.ts which exchanges the callback code for encrypted session JWTs stored inside httpOnly cookies."
        files = ["apps/api/src/routes/auth.ts:L42-L80", "apps/api/src/services/auth.service.ts:L12"]
      } else if (qText.toLowerCase().includes("rag") || qText.toLowerCase().includes("pipeline")) {
        answer = "Our search executes in 6 stages: 1. Vectorize query. 2. Fetch nearest Pinecone matches. 3. Run sparse BM25 indexing. 4. Blend dense/sparse scores via Reciprocal Rank Fusion. 5. Construct AST block context. 6. Generate GPT-4o cited output."
        files = ["apps/ai/app/services/retriever.py:L142-L180", "apps/ai/app/routers/query.py:L36"]
      } else {
        answer = "Standard file indices loaded successfully. AST parser has mapped classes, imports, and exports for semantic lookups."
        files = ["apps/api/src/workers/indexing.worker.ts:L20"]
      }

      setChatLog(prev => [...prev, { role: "assistant", text: answer, files }])
      setChatQuestion("")
      setChatLoading(false)
    }, 1200)
  }

  // Handle Security simulation
  const handleEncryptSimulate = () => {
    if (encrypting) return
    setEncrypting(true)
    let steps = 0
    const interval = setInterval(() => {
      setTokenEncrypted(() => {
        let text = ""
        const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*"
        for (let i = 0; i < 32; i++) {
          text += chars.charAt(Math.floor(Math.random() * chars.length))
        }
        return text
      })
      steps++
      if (steps > 15) {
        clearInterval(interval)
        setTokenEncrypted("U2FsdGVkX1+Q8f9u3h29a8a7df38fa0c0192hdsUa817fdsa82c16==")
        setEncrypting(false)
      }
    }, 80)
  }

  return (
    <div className="min-h-screen bg-[#060608] text-zinc-100 overflow-x-hidden selection:bg-emerald-500/20 selection:text-emerald-400">
      
      {/* ─── Fixed Floating Smiley Navigation ─── */}
      <div 
        className="fixed top-6 left-0 right-0 z-50 flex justify-center transition-all duration-300"
        style={{
          transform: scrollY > 20 ? "translateY(0)" : "translateY(4px)"
        }}
      >
        <SmileyNav
          tabs={[
            { label: "Home", key: "home" },
            { label: "Features", key: "features" },
            { label: "Pricing", key: "pricing" },
            { label: "Dashboard", key: "dashboard" }
          ]}
          activeTab={activeTab}
          onChange={handleNavChange}
        />
      </div>

      {/* ─── Hero Section ─── */}
      <section className="relative pt-36 pb-20 px-6 max-w-7xl mx-auto flex flex-col items-center">
        {/* Glow Effects */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[500px] bg-emerald-500/[0.04] rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute top-[200px] right-[-200px] w-[400px] h-[400px] bg-purple-600/[0.03] rounded-full blur-[100px] pointer-events-none" />

        <div className="text-center max-w-3xl z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-full text-xs text-emerald-400 mb-6 font-medium animate-fade-in">
            <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
            AST-Level Source Context Analyzer Enabled
          </div>

          <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.1] mb-6 animate-slide-up text-white">
            Codebase Intelligence.
            <br />
            <span className="bg-gradient-to-r from-emerald-400 via-teal-400 to-indigo-400 bg-clip-text text-transparent">
              Visualized Globally in Real-Time
            </span>
          </h1>

          <p className="text-base md:text-lg text-zinc-400 max-w-xl mx-auto mb-8 animate-slide-up" style={{ animationDelay: "100ms" }}>
            Connect your GitHub repositories to parse code structures via custom semantic pipelines, generating immediate visual insights.
          </p>

          <div className="flex gap-4 items-center justify-center animate-slide-up" style={{ animationDelay: "200ms" }}>
            <Link href="/dashboard" className="px-6 py-3 bg-white text-black hover:bg-zinc-100 font-semibold rounded-xl text-xs shadow-lg transition-all duration-200 hover:-translate-y-0.5">
              Launch Dashboard
            </Link>
            <a href="#features-playground" className="px-6 py-3 border border-zinc-800 bg-[#09090b]/40 hover:bg-zinc-900/50 text-zinc-300 font-semibold rounded-xl text-xs transition-all duration-200">
              Interactive Playground
            </a>
          </div>
        </div>

        {/* ─── Real-time Cobe Globe Analytics Panel ─── */}
        <div className="w-full max-w-5xl mt-16 relative z-10 animate-slide-up" style={{ animationDelay: "300ms" }}>
          <div className="bg-[#0b0b0e] border border-zinc-800/80 rounded-2xl overflow-hidden shadow-2xl relative">
            <div className="px-6 py-4 border-b border-zinc-800/60 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-zinc-800" />
                  <div className="w-2.5 h-2.5 rounded-full bg-zinc-800" />
                  <div className="w-2.5 h-2.5 rounded-full bg-zinc-800" />
                </div>
                <span className="text-[11px] text-zinc-500 font-mono ml-2">global_telemetry_live.json</span>
              </div>
              <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md text-[10px] text-emerald-400 font-mono">
                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-ping" />
                LIVE INGESTION
              </div>
            </div>

            <div className="grid lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-zinc-800/60">
              <div className="lg:col-span-4 p-6 flex flex-col justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-200 mb-1">Active Index Nodes</h3>
                  <p className="text-xs text-zinc-500 mb-4">Ingestion activity across clusters</p>

                  <div className="space-y-4">
                    {[
                      { node: "North America West", status: "Active", rate: "1.4k lines/s", color: "bg-emerald-500" },
                      { node: "Europe Central", status: "Active", rate: "940 lines/s", color: "bg-emerald-500" },
                      { node: "Asia Pacific East", status: "Active", rate: "1.8k lines/s", color: "bg-emerald-500" },
                      { node: "South America South", status: "Idle", rate: "0 lines/s", color: "bg-zinc-700" }
                    ].map((item) => (
                      <div key={item.node} className="flex items-center justify-between text-xs bg-zinc-950/40 p-2.5 rounded-lg border border-zinc-900">
                        <div className="flex items-center gap-2">
                          <span className={`w-1.5 h-1.5 rounded-full ${item.color}`} />
                          <span className="font-medium text-zinc-300">{item.node}</span>
                        </div>
                        <span className="font-mono text-zinc-500">{item.rate}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-zinc-900">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-zinc-500">Global API Usage</span>
                    <span className="text-zinc-300 font-mono">82% Limit</span>
                  </div>
                  <div className="w-full h-1 bg-zinc-900 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: "82%" }} />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 p-6 flex items-center justify-center bg-zinc-950/20 relative overflow-hidden">
                <div className="w-full max-w-sm aspect-square relative flex items-center justify-center">
                  <GlobeAnalytics className="w-full max-w-xs md:max-w-sm" />
                </div>
              </div>

              <div className="lg:col-span-3 p-6 flex flex-col justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-200 mb-1">RAG Latency</h3>
                  <p className="text-xs text-zinc-500 mb-3">Pinecone vector search time</p>
                  <div className="text-3xl font-mono font-bold text-white mb-4">340<span className="text-sm text-zinc-500">ms</span></div>
                  
                  <h3 className="text-sm font-semibold text-zinc-200 mb-1">File Ast Blocks</h3>
                  <p className="text-xs text-zinc-500 mb-3">Tree-sitter structures isolated</p>
                  <div className="text-3xl font-mono font-bold text-white">41,208</div>
                </div>

                <div className="mt-6 pt-4 border-t border-zinc-900 text-center">
                  <span className="text-[10px] text-zinc-600 font-mono">DRAG TO ROTATE GLOBE</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── INTERACTIVE PLAYGROUND: FEATURE IMPLEMENTATIONS ─── */}
      <section id="features-playground" className="py-24 px-6 border-t border-zinc-900 relative">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <span className="text-xs font-semibold text-teal-400 uppercase tracking-widest">Interactive Telemetry</span>
            <h2 className="text-3xl font-bold mt-2 text-white">Core Technology Playground</h2>
            <p className="text-xs text-zinc-400 mt-2 max-w-md mx-auto">Click on the tabs below to dynamically simulate each feature in real-time.</p>
          </div>

          {/* Playground Tabs */}
          <div className="flex flex-wrap items-center justify-center gap-2 mb-8 bg-zinc-950/60 p-2 rounded-2xl border border-zinc-900 max-w-2xl mx-auto">
            {[
              { label: "Code Q&A", key: "chat", desc: "Instant Comprehension" },
              { label: "AST Parser", key: "ast", desc: "Tree-sitter Parsing" },
              { label: "6-Stage RAG", key: "rag", desc: "Pinecone + BM25" },
              { label: "AES Cryptography", key: "security", desc: "Isolated Security" }
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setPlaygroundTab(tab.key as any)}
                className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex flex-col items-center transition-all ${
                  playgroundTab === tab.key
                    ? "bg-zinc-900 text-white border border-zinc-800 shadow"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                <span>{tab.label}</span>
                <span className="text-[9px] text-zinc-600 font-normal mt-0.5">{tab.desc}</span>
              </button>
            ))}
          </div>

          {/* Playground Display Arena */}
          <div className="bg-[#0b0b0e] border border-zinc-800/80 rounded-2xl p-6 min-h-[380px] shadow-2xl flex flex-col justify-between">
            
            {/* 1. COMPREHENSION CHAT SIMULATOR */}
            {playgroundTab === "chat" && (
              <div className="flex flex-col h-full gap-4">
                <div className="flex items-center justify-between border-b border-zinc-900 pb-3">
                  <span className="text-xs font-bold text-zinc-300 uppercase tracking-wider">Semantic Q&A Terminal</span>
                  <span className="text-[10px] text-zinc-600 font-mono">MODEL: GPT-4o-Cited</span>
                </div>

                {/* Chat Message Scroll */}
                <div className="flex-1 bg-zinc-950/60 rounded-xl p-4 space-y-4 max-h-64 overflow-y-auto font-sans text-xs">
                  {chatLog.map((log, idx) => (
                    <div key={idx} className={`flex gap-3 ${log.role === "user" ? "justify-end" : "justify-start"}`}>
                      {log.role !== "user" && (
                        <div className="w-6 h-6 rounded-lg bg-teal-500/10 flex items-center justify-center shrink-0 text-[10px] text-teal-400 font-bold">🤖</div>
                      )}
                      <div className={`p-3 rounded-2xl max-w-md leading-relaxed ${
                        log.role === "user"
                          ? "bg-teal-500 text-black font-semibold rounded-tr-sm"
                          : "bg-zinc-900/80 border border-zinc-800 text-zinc-300 rounded-tl-sm"
                      }`}>
                        {log.text}
                        {log.files && log.files.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2.5">
                            {log.files.map(f => (
                              <span key={f} className="text-[9px] font-mono px-2 py-0.5 bg-zinc-950 text-teal-400 border border-teal-500/10 rounded">📄 {f}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {chatLoading && (
                    <div className="flex gap-3 justify-start">
                      <div className="w-6 h-6 rounded-lg bg-teal-500/10 flex items-center justify-center shrink-0 text-teal-400 animate-spin text-[10px] font-bold">↻</div>
                      <div className="p-3 bg-zinc-900/80 border border-zinc-800 text-zinc-500 rounded-2xl rounded-tl-sm font-mono text-[10px]">
                        Retrieving files from namespace, parsing AST embeddings...
                      </div>
                    </div>
                  )}
                </div>

                {/* Actions & Input */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={chatQuestion}
                    onChange={(e) => setChatQuestion(e.target.value)}
                    placeholder="Ask about auth flow, or RAG retriever implementation..."
                    className="flex-1 bg-zinc-950/60 border border-zinc-900 rounded-xl px-4 py-2 text-xs focus:outline-none text-white focus:border-teal-500/50"
                    onKeyDown={(e) => e.key === "Enter" && handleChatSimulate(chatQuestion)}
                  />
                  <button
                    onClick={() => handleChatSimulate(chatQuestion)}
                    className="px-4 py-2 bg-teal-500 hover:bg-teal-400 text-black text-xs font-bold rounded-xl transition-all"
                  >
                    Send Query
                  </button>
                </div>
                <div className="flex gap-2">
                  <span className="text-[10px] text-zinc-600">Quick queries:</span>
                  {["How does auth work?", "Detail the RAG pipeline"].map(q => (
                    <button key={q} onClick={() => handleChatSimulate(q)} className="text-[10px] text-zinc-400 hover:text-teal-400 border border-zinc-900 hover:border-teal-500/20 bg-zinc-950/40 px-2 py-0.5 rounded transition-all">{q}</button>
                  ))}
                </div>
              </div>
            )}

            {/* 2. AST TREE-SITTER PARSING VISUALIZER */}
            {playgroundTab === "ast" && (
              <div className="grid md:grid-cols-2 gap-6 h-full">
                
                {/* Code definition panel */}
                <div className="flex flex-col gap-2">
                  <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider font-mono">source_code.py</span>
                  <div className="flex-1 bg-zinc-950 p-4 rounded-xl border border-zinc-900 font-mono text-xs text-zinc-400 leading-relaxed overflow-x-auto relative">
                    {/* Floating highlights depending on selection */}
                    <div className="space-y-1">
                      <div className={`p-1 rounded transition-colors ${selectedASTNode === "class" ? "bg-teal-500/10 text-teal-400" : ""}`}>
                        <span className="text-purple-400">class</span> <span className="text-blue-400 font-bold">RAGRetriever</span>:
                      </div>
                      <div className={`pl-4 p-0.5 rounded transition-colors ${selectedASTNode === "init" ? "bg-teal-500/10 text-teal-400" : ""}`}>
                        <span className="text-purple-400">def</span> <span className="text-yellow-400">__init__</span>(self, index_name: str):
                      </div>
                      <div className="pl-8 text-zinc-600">self.index = pinecone.Index(index_name)</div>
                      <div className={`pl-4 p-0.5 rounded transition-colors ${selectedASTNode === "query" ? "bg-teal-500/10 text-teal-400" : ""}`}>
                        <span className="text-purple-400">def</span> <span className="text-yellow-400">query_index</span>(self, vector: list):
                      </div>
                      <div className="pl-8 text-zinc-600">return self.index.query(vector=vector)</div>
                    </div>
                  </div>
                </div>

                {/* AST Output parsing panel */}
                <div className="flex flex-col gap-2">
                  <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider font-mono">tree_sitter_ast_output</span>
                  
                  <div className="flex-1 bg-zinc-950/80 p-4 rounded-xl border border-zinc-900 font-mono text-[11px] space-y-2">
                    
                    {/* Collapsible nodes */}
                    <div 
                      onClick={() => setSelectedASTNode("class")}
                      className={`p-2 rounded-lg border cursor-pointer transition-all flex items-center justify-between ${
                        selectedASTNode === "class" ? "bg-teal-950/30 border-teal-500/30 text-teal-400 shadow-sm" : "border-zinc-900 hover:border-zinc-800 text-zinc-500"
                      }`}
                    >
                      <span>ClassDeclaration {"{ name: 'RAGRetriever' }"}</span>
                      <span className="text-[9px] bg-teal-500/10 text-teal-400 px-1 py-0.5 rounded font-mono">L1-L6</span>
                    </div>

                    <div 
                      onClick={() => setSelectedASTNode("init")}
                      className={`p-2 rounded-lg border cursor-pointer transition-all flex items-center justify-between ml-4 ${
                        selectedASTNode === "init" ? "bg-teal-950/30 border-teal-500/30 text-teal-400 shadow-sm" : "border-zinc-900 hover:border-zinc-800 text-zinc-500"
                      }`}
                    >
                      <span>MethodDefinition {"{ name: '__init__' }"}</span>
                      <span className="text-[9px] bg-teal-500/10 text-teal-400 px-1 py-0.5 rounded font-mono">L2-L3</span>
                    </div>

                    <div 
                      onClick={() => setSelectedASTNode("query")}
                      className={`p-2 rounded-lg border cursor-pointer transition-all flex items-center justify-between ml-4 ${
                        selectedASTNode === "query" ? "bg-teal-950/30 border-teal-500/30 text-teal-400 shadow-sm" : "border-zinc-900 hover:border-zinc-800 text-zinc-500"
                      }`}
                    >
                      <span>MethodDefinition {"{ name: 'query_index' }"}</span>
                      <span className="text-[9px] bg-teal-500/10 text-teal-400 px-1 py-0.5 rounded font-mono">L4-L5</span>
                    </div>

                    <div className="bg-zinc-900/30 p-2.5 rounded-lg border border-zinc-900 mt-4 text-[10px] text-zinc-500 leading-normal">
                      <span className="font-semibold text-zinc-300 block mb-0.5">✦ Interactive Parser</span>
                      Click on the tree nodes above to isolate and highlight structural components parsed by the tree-sitter AST compiler.
                    </div>
                  </div>
                </div>

              </div>
            )}

            {/* 3. 6-STAGE HYBRID RAG STACKS */}
            {playgroundTab === "rag" && (
              <div className="flex flex-col justify-between h-full gap-4">
                <div className="flex items-center justify-between border-b border-zinc-900 pb-3">
                  <span className="text-xs font-bold text-zinc-300 uppercase tracking-wider">6-Stage Ingestion & Query Logic</span>
                  <span className="text-[10px] text-zinc-600 font-mono">RRF INDEX COMPILER</span>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-6 gap-2 text-center text-xs">
                  {[
                    { nr: "1", title: "Embed", desc: "Text Vectorization" },
                    { nr: "2", title: "Dense Search", desc: "Pinecone Top 20" },
                    { nr: "3", title: "Sparse Match", desc: "BM25 Keyword" },
                    { nr: "4", title: "RRF Fusion", desc: "Score Blending" },
                    { nr: "5", title: "AST Context", desc: "Top 8 Formatted" },
                    { nr: "6", title: "LLM cited", desc: "Streaming Response" }
                  ].map((stage, i) => (
                    <div key={stage.nr} className="bg-zinc-950 p-4 rounded-xl border border-zinc-900 flex flex-col items-center justify-between shadow-inner">
                      <div className="w-8 h-8 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center font-bold text-emerald-400 font-mono text-sm mb-2">{stage.nr}</div>
                      <div className="font-semibold text-zinc-300 mb-1">{stage.title}</div>
                      <div className="text-[9px] text-zinc-600 leading-normal">{stage.desc}</div>
                    </div>
                  ))}
                </div>

                <div className="bg-zinc-900/20 border border-zinc-800/40 p-4 rounded-xl flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-emerald-400 block mb-0.5">Reciprocal Rank Fusion (RRF) Formula</span>
                    <span className="font-mono text-zinc-500">Score(d) = Σ (1 / (k + Rank_dense(d))) + (1 / (k + Rank_sparse(d)))</span>
                  </div>
                  <span className="text-[10px] bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded font-mono shrink-0">k = 60</span>
                </div>
              </div>
            )}

            {/* 4. ISOLATED AES SECURITY */}
            {playgroundTab === "security" && (
              <div className="flex flex-col justify-between h-full gap-4">
                <div className="flex items-center justify-between border-b border-zinc-900 pb-3">
                  <span className="text-xs font-bold text-zinc-300 uppercase tracking-wider">AES-256 Token Encryption Node</span>
                  <span className="text-[10px] text-zinc-600 font-mono">CIPHER: AES-GCM-256</span>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-900 text-xs">
                    <label className="block text-zinc-500 font-semibold mb-2">RAW GITHUB ACCESS TOKEN</label>
                    <input
                      type="text"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-300 font-mono focus:outline-none"
                    />
                  </div>

                  <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-900 text-xs relative flex flex-col justify-between min-h-[90px]">
                    <span className="text-zinc-500 font-semibold block mb-2">ENCRYPTED CIPHERTEXT (DB DATA)</span>
                    <div className="font-mono text-[10px] text-emerald-400 break-all bg-zinc-900/50 p-2 rounded border border-zinc-800/40 min-h-[36px]">
                      {tokenEncrypted || "Click Encrypt Token button to start"}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 mt-4">
                  <button
                    onClick={handleEncryptSimulate}
                    disabled={encrypting}
                    className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-xs font-bold rounded-xl shadow-lg transition-all"
                  >
                    {encrypting ? "Encrypting Cipher..." : "Encrypt Token"}
                  </button>
                </div>
              </div>
            )}

          </div>
        </div>
      </section>

      {/* ─── Features Grid ─── */}
      <section id="features" className="py-16 px-6 relative border-t border-zinc-900">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-emerald-500/[0.02] rounded-full blur-[120px] pointer-events-none" />
        <div className="max-w-6xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <span className="text-xs font-semibold text-emerald-400 uppercase tracking-widest">Capabilities</span>
            <h2 className="text-3xl md:text-4xl font-bold mt-2 text-white">Architected for Modern Engineering</h2>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {FEATURES.map((feat) => (
              <div 
                key={feat.title}
                className="bg-[#0b0b0e] border border-zinc-800/80 rounded-2xl p-6 transition-all duration-300 hover:border-zinc-700/80 group"
              >
                <div className="flex gap-4">
                  <div className="w-10 h-10 rounded-xl bg-zinc-900 flex items-center justify-center text-zinc-400 group-hover:text-emerald-400 transition-colors shrink-0">
                    {feat.icon}
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-zinc-200 group-hover:text-white transition-colors mb-2">{feat.title}</h3>
                    <p className="text-sm text-zinc-400 leading-relaxed">{feat.description}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Pricing Section ─── */}
      <section id="pricing" className="py-24 px-6 border-t border-zinc-900 relative">
        <div className="max-w-6xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <span className="text-xs font-semibold text-emerald-400 uppercase tracking-widest">Plans</span>
            <h2 className="text-3xl md:text-4xl font-bold mt-2 text-white">Simple, Predictable Tiers</h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6 max-w-4xl mx-auto">
            <div className="bg-[#0b0b0e] border border-zinc-800/80 rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-semibold text-zinc-400 mb-2">Starter</h3>
                <div className="text-3xl font-bold text-white mb-4">$0 <span className="text-xs text-zinc-600 font-normal">/ month</span></div>
                <ul className="text-xs text-zinc-400 space-y-2 mb-8">
                  <li>• 3 Repositories</li>
                  <li>• 100 Queries / month</li>
                  <li>• Public repos only</li>
                </ul>
              </div>
              <Link href="/dashboard" className="block text-center py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs font-semibold rounded-lg transition-colors">
                Start Free
              </Link>
            </div>

            <div className="bg-[#0e0e12] border-2 border-emerald-500/30 rounded-2xl p-6 flex flex-col justify-between relative shadow-lg shadow-emerald-500/[0.02] animate-pulse-glow">
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-emerald-500 text-black text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                Popular
              </div>
              <div>
                <h3 className="text-sm font-semibold text-emerald-400 mb-2">Pro</h3>
                <div className="text-3xl font-bold text-white mb-4">$29 <span className="text-xs text-zinc-600 font-normal">/ month</span></div>
                <ul className="text-xs text-zinc-300 space-y-2 mb-8">
                  <li>• Unlimited repositories</li>
                  <li>• Unlimited query operations</li>
                  <li>• Private repository indexing</li>
                  <li>• Team shared sessions</li>
                </ul>
              </div>
              <Link href="/dashboard" className="block text-center py-2 bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold rounded-lg transition-all">
                Subscribe Pro
              </Link>
            </div>

            <div className="bg-[#0b0b0e] border border-zinc-800/80 rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-semibold text-zinc-400 mb-2">Enterprise</h3>
                <div className="text-3xl font-bold text-white mb-4">Custom</div>
                <ul className="text-xs text-zinc-400 space-y-2 mb-8">
                  <li>• On-Premise deployments</li>
                  <li>• Single Sign-On (SAML/SSO)</li>
                  <li>• SLA custom guarantees</li>
                </ul>
              </div>
              <Link href="/dashboard" className="block text-center py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs font-semibold rounded-lg transition-colors">
                Contact Sales
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Footer ─── */}
      <footer className="border-t border-zinc-900 py-12 px-6 bg-zinc-950/20 text-center text-xs text-zinc-600">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-zinc-400">DevPulse AI</span>
            <span className="text-[9px] bg-zinc-900 px-1 py-0.5 rounded text-zinc-600">v1.2.0</span>
          </div>
          <div className="flex items-center gap-6 text-zinc-500">
            <Link href="/" className="hover:text-zinc-300 transition-colors">Privacy</Link>
            <Link href="/" className="hover:text-zinc-300 transition-colors">Terms</Link>
            <a href="https://github.com" className="hover:text-zinc-300 transition-colors">GitHub</a>
          </div>
          <div>© {new Date().getFullYear()} DevPulse AI. All rights reserved.</div>
        </div>
      </footer>
    </div>
  )
}
