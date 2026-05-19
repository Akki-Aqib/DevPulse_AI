
'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

const FEATURES = [
  {
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
      </svg>
    ),
    title: 'Instant Understanding',
    description: 'Ask natural language questions about any codebase and get precise, cited answers in seconds.',
    color: 'from-purple-500 to-indigo-500',
    bgColor: 'bg-purple-500/10',
    textColor: 'text-purple-400',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4" />
      </svg>
    ),
    title: 'AST-Level Indexing',
    description: 'Code is parsed at the Abstract Syntax Tree level for deep structural understanding, not just text search.',
    color: 'from-teal-500 to-cyan-500',
    bgColor: 'bg-teal-500/10',
    textColor: 'text-teal-400',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
      </svg>
    ),
    title: 'Enterprise Security',
    description: 'AES-256 encryption, GitHub OAuth, HttpOnly cookies. Your code never leaves your infrastructure.',
    color: 'from-amber-500 to-orange-500',
    bgColor: 'bg-amber-500/10',
    textColor: 'text-amber-400',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
      </svg>
    ),
    title: 'Hybrid RAG Pipeline',
    description: 'Dense vectors + sparse BM25 search with Reciprocal Rank Fusion for maximum retrieval accuracy.',
    color: 'from-blue-500 to-violet-500',
    bgColor: 'bg-blue-500/10',
    textColor: 'text-blue-400',
  },
];

const STEPS = [
  { step: '01', title: 'Connect', desc: 'Link your GitHub repo with one click. Private repos fully supported.' },
  { step: '02', title: 'Index', desc: 'AST-level parsing creates a deep semantic understanding of your code.' },
  { step: '03', title: 'Query', desc: 'Ask questions in plain English. Get cited answers with source references.' },
];

const STATS = [
  { value: '50ms', label: 'Avg. response time' },
  { value: '99.9%', label: 'Uptime SLA' },
  { value: '10M+', label: 'Files indexed' },
  { value: '4.9/5', label: 'Developer rating' },
];

export default function LandingPage() {
  const [scrollY, setScrollY] = useState(0);

  useEffect(() => {
    const handler = () => setScrollY(window.scrollY);
    window.addEventListener('scroll', handler, { passive: true });
    return () => window.removeEventListener('scroll', handler);
  }, []);

  return (
    <div className="min-h-screen bg-[#09090b] text-white overflow-x-hidden">
      {/* ─── Navigation ───────────────────────────────────── */}
      <nav className="fixed top-0 left-0 right-0 z-50 transition-all duration-300"
        style={{ backgroundColor: scrollY > 50 ? 'rgba(9,9,11,0.85)' : 'transparent', backdropFilter: scrollY > 50 ? 'blur(20px)' : 'none', borderBottom: scrollY > 50 ? '1px solid rgba(39,39,42,0.5)' : '1px solid transparent' }}>
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-gradient-to-br from-purple-600 to-indigo-600 rounded-lg flex items-center justify-center text-xs font-bold shadow-lg shadow-purple-500/20">D</div>
            <span className="font-semibold text-sm">DevPulse</span>
            <span className="text-[10px] px-1.5 py-0.5 bg-purple-500/15 text-purple-400 rounded-md font-medium">AI</span>
          </Link>
          <div className="hidden md:flex items-center gap-8 text-sm text-zinc-400">
            <a href="#features" className="hover:text-white transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-white transition-colors">How it works</a>
            <a href="#pricing" className="hover:text-white transition-colors">Pricing</a>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/login" className="text-sm text-zinc-400 hover:text-white transition-colors hidden sm:block">Sign in</Link>
            <Link href="/login" className="text-sm px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-lg transition-all hover:shadow-lg hover:shadow-purple-500/20 font-medium">
              Get started
            </Link>
          </div>
        </div>
      </nav>

      {/* ─── Hero Section ─────────────────────────────────── */}
      <section className="relative pt-32 pb-24 px-6">
        {/* Background effects */}
        <div className="absolute inset-0 dot-grid opacity-30" />
        <div className="absolute top-[-200px] left-1/2 -translate-x-1/2 w-[800px] h-[600px] bg-purple-600/[0.06] rounded-full blur-[120px]" />
        <div className="absolute top-[100px] right-[-200px] w-[400px] h-[400px] bg-blue-600/[0.04] rounded-full blur-[100px] animate-blob" />
        <div className="absolute top-[200px] left-[-150px] w-[350px] h-[350px] bg-indigo-600/[0.04] rounded-full blur-[100px] animate-blob" style={{ animationDelay: '3s' }} />

        <div className="max-w-4xl mx-auto text-center relative z-10">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-purple-500/10 border border-purple-500/20 rounded-full text-xs text-purple-300 mb-8 animate-fade-in">
            <span className="w-1.5 h-1.5 bg-purple-400 rounded-full animate-pulse" />
            Now with GPT-4o and tree-sitter AST parsing
          </div>

          <h1 className="text-5xl md:text-6xl lg:text-7xl font-bold tracking-tight leading-[1.1] mb-6 animate-slide-up">
            Understand any codebase
            <br />
            <span className="gradient-text">in seconds, not weeks</span>
          </h1>

          <p className="text-lg md:text-xl text-zinc-400 max-w-2xl mx-auto mb-10 leading-relaxed animate-slide-up" style={{ animationDelay: '0.1s' }}>
            Connect your GitHub repos and ask natural language questions.
            Get precise, cited answers powered by AST-level code comprehension.
          </p>

          <div className="flex items-center justify-center gap-4 animate-slide-up" style={{ animationDelay: '0.2s' }}>
            <Link href="/login" className="flex items-center gap-2 px-6 py-3.5 bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium rounded-xl transition-all hover:shadow-xl hover:shadow-purple-500/25 hover:-translate-y-0.5">
              Start for free
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
            </Link>
            <a href="#how-it-works" className="flex items-center gap-2 px-6 py-3.5 border border-zinc-700 text-zinc-300 text-sm font-medium rounded-xl hover:bg-white/[0.03] hover:border-zinc-600 transition-all">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              See how it works
            </a>
          </div>
        </div>

        {/* Code terminal preview */}
        <div className="max-w-3xl mx-auto mt-16 relative animate-slide-up" style={{ animationDelay: '0.3s' }}>
          <div className="absolute inset-0 bg-gradient-to-r from-purple-600/20 via-indigo-600/20 to-teal-600/20 rounded-2xl blur-xl opacity-40" />
          <div className="relative glass-strong rounded-2xl overflow-hidden shadow-2xl shadow-black/40">
            {/* Title bar */}
            <div className="flex items-center gap-2 px-5 py-3.5 border-b border-zinc-800/60">
              <div className="flex gap-1.5">
                <div className="w-3 h-3 rounded-full bg-red-500/50" />
                <div className="w-3 h-3 rounded-full bg-yellow-500/50" />
                <div className="w-3 h-3 rounded-full bg-green-500/50" />
              </div>
              <span className="text-[11px] text-zinc-500 font-mono ml-2">DevPulse AI — Chat</span>
            </div>
            {/* Chat content */}
            <div className="p-6 space-y-4">
              {/* User message */}
              <div className="flex justify-end">
                <div className="bg-gradient-to-br from-purple-600 to-indigo-600 rounded-2xl rounded-tr-md px-5 py-3 max-w-md text-sm">
                  How does the authentication flow work in this repo?
                </div>
              </div>
              {/* AI response */}
              <div className="flex gap-3">
                <div className="w-7 h-7 rounded-lg bg-purple-500/20 flex items-center justify-center shrink-0">
                  <svg className="w-3.5 h-3.5 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
                <div className="bg-zinc-900/80 border border-zinc-800/60 rounded-2xl px-5 py-4 max-w-lg">
                  <p className="text-sm text-zinc-200 leading-relaxed">
                    The auth uses <strong className="text-white">GitHub OAuth2 with PKCE</strong>. The flow:
                  </p>
                  <ol className="text-sm text-zinc-300 mt-2 space-y-1 list-decimal list-inside">
                    <li>User clicks &quot;Sign in with GitHub&quot;</li>
                    <li>Server generates CSRF state, stores in Redis</li>
                    <li>Exchanges code for access token</li>
                    <li>Returns JWT pair (15m access + 7d refresh)</li>
                  </ol>
                  <div className="flex gap-1.5 mt-3">
                    <span className="text-[10px] px-2 py-0.5 bg-teal-500/10 text-teal-400 rounded font-mono">auth.service.ts:L42</span>
                    <span className="text-[10px] px-2 py-0.5 bg-teal-500/10 text-teal-400 rounded font-mono">crypto.ts:L12</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Stats Bar ────────────────────────────────────── */}
      <section className="border-y border-zinc-800/60 py-12 px-6 bg-zinc-900/20">
        <div className="max-w-4xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8">
          {STATS.map((stat) => (
            <div key={stat.label} className="text-center">
              <div className="text-3xl font-bold gradient-text mb-1">{stat.value}</div>
              <div className="text-xs text-zinc-500">{stat.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ─── Features Section ─────────────────────────────── */}
      <section id="features" className="py-24 px-6 relative">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-purple-600/[0.03] rounded-full blur-[120px]" />
        <div className="max-w-5xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <span className="text-xs text-purple-400 uppercase tracking-widest font-medium">Features</span>
            <h2 className="text-3xl md:text-4xl font-bold mt-3 mb-4">Everything you need to understand code</h2>
            <p className="text-zinc-400 max-w-xl mx-auto">Built for engineering teams who need to onboard fast, review code efficiently, and understand legacy systems.</p>
          </div>
          <div className="grid md:grid-cols-2 gap-5">
            {FEATURES.map((feature, i) => (
              <div
                key={feature.title}
                className="card p-6 group"
                style={{ animationDelay: `${i * 100}ms` }}
              >
                <div className={`w-11 h-11 rounded-xl ${feature.bgColor} flex items-center justify-center ${feature.textColor} mb-4 transition-transform group-hover:scale-110`}>
                  {feature.icon}
                </div>
                <h3 className="text-lg font-semibold mb-2">{feature.title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── How It Works ─────────────────────────────────── */}
      <section id="how-it-works" className="py-24 px-6 bg-zinc-900/20 border-y border-zinc-800/60">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-16">
            <span className="text-xs text-teal-400 uppercase tracking-widest font-medium">How it works</span>
            <h2 className="text-3xl md:text-4xl font-bold mt-3 mb-4">Three steps to code intelligence</h2>
            <p className="text-zinc-400 max-w-xl mx-auto">From repo connection to AI-powered answers in under a minute.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {STEPS.map((step, i) => (
              <div key={step.step} className="relative text-center">
                <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-600/20 to-indigo-600/20 border border-purple-500/20 mb-5">
                  <span className="text-lg font-bold gradient-text">{step.step}</span>
                </div>
                <h3 className="text-xl font-semibold mb-2">{step.title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{step.desc}</p>
                {i < STEPS.length - 1 && (
                  <div className="hidden md:block absolute top-7 -right-4 w-8 text-zinc-700">
                    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Pricing Section ──────────────────────────────── */}
      <section id="pricing" className="py-24 px-6 relative">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[500px] h-[400px] bg-purple-600/[0.04] rounded-full blur-[120px]" />
        <div className="max-w-4xl mx-auto relative z-10">
          <div className="text-center mb-16">
            <span className="text-xs text-amber-400 uppercase tracking-widest font-medium">Pricing</span>
            <h2 className="text-3xl md:text-4xl font-bold mt-3 mb-4">Start free, scale as you grow</h2>
            <p className="text-zinc-400 max-w-xl mx-auto">No credit card required. Upgrade when you need more power.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {/* Free */}
            <div className="card-static p-6">
              <div className="text-sm text-zinc-400 font-medium mb-2">Starter</div>
              <div className="flex items-baseline gap-1 mb-4">
                <span className="text-4xl font-bold">$0</span>
                <span className="text-sm text-zinc-500">/month</span>
              </div>
              <ul className="space-y-3 text-sm text-zinc-300 mb-8">
                {['3 repositories', '100 queries/month', 'Community support', 'Public repos only'].map(f => (
                  <li key={f} className="flex items-center gap-2">
                    <svg className="w-4 h-4 text-zinc-600" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                    {f}
                  </li>
                ))}
              </ul>
              <Link href="/login" className="block w-full text-center py-2.5 text-sm border border-zinc-700 text-zinc-300 rounded-xl hover:bg-white/[0.03] transition-all">
                Get started
              </Link>
            </div>

            {/* Pro — highlighted */}
            <div className="gradient-border rounded-2xl relative">
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 bg-purple-600 text-[10px] text-white rounded-full font-medium">
                Most popular
              </div>
              <div className="card-static p-6 rounded-2xl bg-gradient-to-b from-purple-500/[0.05] to-transparent">
                <div className="text-sm text-purple-400 font-medium mb-2">Pro</div>
                <div className="flex items-baseline gap-1 mb-4">
                  <span className="text-4xl font-bold">$29</span>
                  <span className="text-sm text-zinc-500">/month</span>
                </div>
                <ul className="space-y-3 text-sm text-zinc-300 mb-8">
                  {['Unlimited repositories', 'Unlimited queries', 'Priority support', 'Private repos', 'Team sharing'].map(f => (
                    <li key={f} className="flex items-center gap-2">
                      <svg className="w-4 h-4 text-purple-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                      {f}
                    </li>
                  ))}
                </ul>
                <Link href="/login" className="block w-full text-center py-2.5 text-sm bg-purple-600 hover:bg-purple-500 text-white rounded-xl transition-all hover:shadow-lg hover:shadow-purple-500/20 font-medium">
                  Start free trial
                </Link>
              </div>
            </div>

            {/* Enterprise */}
            <div className="card-static p-6">
              <div className="text-sm text-zinc-400 font-medium mb-2">Enterprise</div>
              <div className="flex items-baseline gap-1 mb-4">
                <span className="text-4xl font-bold">Custom</span>
              </div>
              <ul className="space-y-3 text-sm text-zinc-300 mb-8">
                {['Self-hosted option', 'SSO / SAML', 'SLA guarantee', 'Dedicated support', 'Custom integrations'].map(f => (
                  <li key={f} className="flex items-center gap-2">
                    <svg className="w-4 h-4 text-zinc-600" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                    {f}
                  </li>
                ))}
              </ul>
              <Link href="/login" className="block w-full text-center py-2.5 text-sm border border-zinc-700 text-zinc-300 rounded-xl hover:bg-white/[0.03] transition-all">
                Contact sales
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ─── CTA Section ──────────────────────────────────── */}
      <section className="py-24 px-6 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-purple-600/[0.04] to-transparent" />
        <div className="max-w-2xl mx-auto text-center relative z-10">
          <h2 className="text-3xl md:text-4xl font-bold mb-4">
            Ready to understand your code?
          </h2>
          <p className="text-zinc-400 mb-8 text-lg">Join thousands of developers using AI to navigate codebases faster.</p>
          <Link href="/login" className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-sm font-medium rounded-xl transition-all hover:shadow-xl hover:shadow-purple-500/25 hover:-translate-y-0.5">
            Get started for free
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
          </Link>
        </div>
      </section>

      {/* ─── Footer ───────────────────────────────────────── */}
      <footer className="border-t border-zinc-800/60 py-12 px-6">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-gradient-to-br from-purple-600 to-indigo-600 rounded-md flex items-center justify-center text-[8px] font-bold">D</div>
            <span className="text-sm font-medium text-zinc-400">DevPulse AI</span>
          </div>
          <div className="flex items-center gap-6 text-sm text-zinc-500">
            <Link href="/terms" className="hover:text-zinc-300 transition-colors">Terms</Link>
            <Link href="/privacy" className="hover:text-zinc-300 transition-colors">Privacy</Link>
            <a href="https://github.com" className="hover:text-zinc-300 transition-colors">GitHub</a>
            <a href="#" className="hover:text-zinc-300 transition-colors">Docs</a>
          </div>
          <div className="text-xs text-zinc-600">© 2024 DevPulse AI. All rights reserved.</div>
        </div>
      </footer>
    </div>
  );
}
