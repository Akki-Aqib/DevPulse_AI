'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { mockApi } from '@/lib/mockApi';

export default function SettingsPage() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [responseLength, setResponseLength] = useState('balanced');
  const [codeTheme, setCodeTheme] = useState('github-dark');
  const [defaultModel, setDefaultModel] = useState('gpt-4o');
  const [usage, setUsage] = useState<any>(null);
  const [loadingUsage, setLoadingUsage] = useState(true);

  // Load Preferences & Usage
  useEffect(() => {
    const prefs = mockApi.getPreferences() as any;
    if (prefs) {
      if (prefs.responseLength) setResponseLength(prefs.responseLength);
      if (prefs.codeTheme) setCodeTheme(prefs.codeTheme);
      if (prefs.defaultModel) setDefaultModel(prefs.defaultModel);
    }

    async function loadUsage() {
      try {
        const res = await api.get<{ success: boolean; data: any }>('/api/query/usage');
        if (res && res.data) {
          setUsage(res.data);
        }
      } catch (err) {
        console.error('Failed to load usage:', err);
      } finally {
        setLoadingUsage(false);
      }
    }
    void loadUsage();
  }, []);

  const handleSavePreference = (key: string, value: string) => {
    mockApi.setPreferences({ [key]: value });
    if (key === 'responseLength') setResponseLength(value);
    if (key === 'codeTheme') setCodeTheme(value);
    if (key === 'defaultModel') setDefaultModel(value);
    showToast('Preference saved successfully');
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleGenerateKey = async () => {
    setGenerating(true);
    try {
      const res = await api.post<{ success: boolean; data: { key: string } }>('/api/auth/api-key');
      setApiKey(res.data.key);
      showToast('API key generated successfully');
    } catch (err) {
      console.error('Failed to generate API key:', err);
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyKey = () => {
    if (!apiKey) return;
    navigator.clipboard.writeText(apiKey);
    setCopied(true);
    showToast('API key copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDeleteAccount = async () => {
    if (!confirm('Are you sure? This will permanently delete your account and all data.')) return;
    setDeleting(true);
    try {
      await api.delete('/api/auth/account');
      await logout();
      router.push('/login');
    } catch (err) {
      console.error('Failed to delete account:', err);
      setDeleting(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    router.push('/login');
  };

  return (
    <div className="p-6 lg:p-8 max-w-2xl mx-auto animate-fade-in">
      <h1 className="text-2xl font-semibold mb-8">Settings</h1>

      {/* Account */}
      <section className="mb-8">
        <h2 className="text-xs font-medium text-zinc-500 uppercase tracking-widest mb-4">Account</h2>
        <div className="card-static p-5 space-y-4">
          <div className="flex items-center gap-4">
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt="" className="w-14 h-14 rounded-full ring-2 ring-zinc-800" />
            ) : (
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center text-xl font-medium">
                {user?.username[0]?.toUpperCase()}
              </div>
            )}
            <div>
              <div className="font-medium text-lg">{user?.username}</div>
              <div className="text-sm text-zinc-500">{user?.email ?? 'No email'}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm text-zinc-400 pt-2 border-t border-zinc-800/60">
            <svg className="w-4 h-4 text-zinc-600" fill="currentColor" viewBox="0 0 24 24"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg>
            Connected via GitHub
          </div>
        </div>
      </section>

      {/* API Keys */}
      <section className="mb-8">
        <h2 className="text-xs font-medium text-zinc-500 uppercase tracking-widest mb-4">API Keys</h2>
        <div className="card-static p-5">
          <p className="text-sm text-zinc-400 mb-4">
            Generate a personal API key for the VS Code extension or CLI.
          </p>
          {apiKey ? (
            <div className="flex items-center gap-3">
              <code className="flex-1 text-xs bg-zinc-900/80 text-purple-400 px-4 py-2.5 rounded-xl font-mono truncate border border-zinc-800/60">
                {apiKey}
              </code>
              <button
                onClick={handleCopyKey}
                className="flex items-center gap-1.5 px-4 py-2.5 text-xs border border-zinc-700 text-zinc-300 rounded-xl hover:bg-zinc-800 transition-colors shrink-0"
              >
                {copied ? (
                  <>
                    <svg className="w-3.5 h-3.5 text-emerald-400" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                    Copied!
                  </>
                ) : (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    Copy
                  </>
                )}
              </button>
            </div>
          ) : (
            <button
              onClick={handleGenerateKey}
              disabled={generating}
              className="flex items-center gap-2 px-4 py-2.5 bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium rounded-xl transition-all disabled:opacity-50 hover:shadow-lg hover:shadow-purple-500/20"
            >
              {generating ? (
                <>
                  <span className="animate-spin w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full" />
                  Generating...
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                  </svg>
                  Generate API Key
                </>
              )}
            </button>
          )}
        </div>
      </section>

      {/* Preferences */}
      <section className="mb-8">
        <h2 className="text-xs font-medium text-zinc-500 uppercase tracking-widest mb-4">Preferences</h2>
        <div className="card-static p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Default Chat Model</div>
              <div className="text-xs text-zinc-500 mt-0.5">Which LLM model to request for codebase chats</div>
            </div>
            <select
              value={defaultModel}
              onChange={(e) => handleSavePreference('defaultModel', e.target.value)}
              className="bg-zinc-900/50 border border-zinc-700 text-sm text-white rounded-xl px-3 py-2 focus:outline-none focus:border-purple-500/50 cursor-pointer"
            >
              <option value="gpt-4o">gpt-4o (Premium)</option>
              <option value="gpt-3.5-turbo">gpt-3.5-turbo (Budget)</option>
              <option value="claude-3-5-sonnet">claude-3-5-sonnet (Advanced)</option>
            </select>
          </div>
          <div className="border-t border-zinc-800/40" />
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Response length</div>
              <div className="text-xs text-zinc-500 mt-0.5">How detailed AI responses should be</div>
            </div>
            <select
              value={responseLength}
              onChange={(e) => handleSavePreference('responseLength', e.target.value)}
              className="bg-zinc-900/50 border border-zinc-700 text-sm text-white rounded-xl px-3 py-2 focus:outline-none focus:border-purple-500/50 cursor-pointer"
            >
              <option value="concise">Concise</option>
              <option value="balanced">Balanced</option>
              <option value="detailed">Detailed</option>
            </select>
          </div>
          <div className="border-t border-zinc-800/40" />
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Code theme</div>
              <div className="text-xs text-zinc-500 mt-0.5">Syntax highlighting in responses</div>
            </div>
            <select
              value={codeTheme}
              onChange={(e) => handleSavePreference('codeTheme', e.target.value)}
              className="bg-zinc-900/50 border border-zinc-700 text-sm text-white rounded-xl px-3 py-2 focus:outline-none focus:border-purple-500/50 cursor-pointer"
            >
              <option value="github-dark">GitHub Dark</option>
              <option value="one-dark">One Dark</option>
              <option value="dracula">Dracula</option>
            </select>
          </div>
          <div className="border-t border-zinc-800/40" />
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Email notifications</div>
              <div className="text-xs text-zinc-500 mt-0.5">Receive updates about indexing status</div>
            </div>
            <button
              className="relative w-11 h-6 bg-purple-600 rounded-full transition-colors"
              onClick={() => showToast('Notification preference saved')}
            >
              <div className="absolute top-0.5 right-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform" />
            </button>
          </div>
        </div>
      </section>

      {/* Cost & Usage Tracking */}
      <section className="mb-8">
        <h2 className="text-xs font-medium text-zinc-500 uppercase tracking-widest mb-4">LLM Usage & Cost Tracking</h2>
        {loadingUsage ? (
          <div className="card-static p-6 text-center text-xs text-zinc-500 font-mono animate-pulse">
            Loading usage statistics...
          </div>
        ) : usage ? (
          <div className="card-static p-5 space-y-6">
            <div className="grid grid-cols-3 gap-4 text-center">
              <div className="bg-zinc-900/30 border border-zinc-800/40 rounded-xl p-4">
                <div className="text-[10px] text-zinc-500 uppercase font-semibold">Total Queries</div>
                <div className="text-xl font-bold text-white mt-1 font-mono">{usage.totalQueries}</div>
              </div>
              <div className="bg-zinc-900/30 border border-zinc-800/40 rounded-xl p-4">
                <div className="text-[10px] text-zinc-500 uppercase font-semibold">Tokens Spent</div>
                <div className="text-xl font-bold text-white mt-1 font-mono">
                  {usage.totalTokens >= 1000 ? `${(usage.totalTokens / 1000).toFixed(1)}k` : usage.totalTokens}
                </div>
              </div>
              <div className="bg-zinc-900/30 border border-zinc-800/40 rounded-xl p-4">
                <div className="text-[10px] text-zinc-500 uppercase font-semibold">Accrued Cost</div>
                <div className="text-xl font-bold text-emerald-400 mt-1 font-mono">${Number(usage.totalCost).toFixed(4)}</div>
              </div>
            </div>

            {/* Model Breakdown */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-zinc-400">Usage Breakdown per Model</h3>
              <div className="space-y-2">
                {Object.entries(usage.breakdown || {}).map(([modelName, stats]: [string, any]) => (
                  <div key={modelName} className="flex items-center justify-between text-xs bg-zinc-950/40 border border-zinc-900/80 rounded-xl p-3">
                    <span className="font-mono text-purple-400 font-semibold">{modelName}</span>
                    <div className="flex gap-4 text-zinc-400">
                      <span>{stats.queries} queries</span>
                      <span className="text-emerald-400 font-mono">${Number(stats.cost).toFixed(4)}</span>
                    </div>
                  </div>
                ))}
                {Object.keys(usage.breakdown || {}).length === 0 && (
                  <div className="text-center text-[10px] text-zinc-600 py-3 font-mono">
                    No active model telemetry logs.
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="card-static p-6 text-center text-xs text-zinc-500 font-mono">
            Failed to compile usage telemetry.
          </div>
        )}
      </section>

      {/* Session */}
      <section className="mb-8">
        <h2 className="text-xs font-medium text-zinc-500 uppercase tracking-widest mb-4">Session</h2>
        <div className="card-static p-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Sign out</div>
              <div className="text-xs text-zinc-500 mt-0.5">Sign out of your current session</div>
            </div>
            <button
              onClick={handleSignOut}
              className="flex items-center gap-2 px-4 py-2 border border-zinc-700 text-zinc-300 text-sm rounded-xl hover:bg-zinc-800 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              Sign out
            </button>
          </div>
        </div>
      </section>

      {/* Danger zone */}
      <section>
        <h2 className="text-xs font-medium text-red-400 uppercase tracking-widest mb-4">Danger Zone</h2>
        <div className="card-static p-5 border-red-900/20">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Delete account</div>
              <div className="text-xs text-zinc-500 mt-0.5">Permanently delete your account and all data</div>
            </div>
            <button
              onClick={handleDeleteAccount}
              disabled={deleting}
              className="flex items-center gap-2 px-4 py-2 border border-red-800/50 text-red-400 text-sm rounded-xl hover:bg-red-500/10 transition-all disabled:opacity-50"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              {deleting ? 'Deleting...' : 'Delete Account'}
            </button>
          </div>
        </div>
      </section>

      {/* Toast */}
      {toastMsg && (
        <div className="toast flex items-center gap-2">
          <svg className="w-4 h-4 text-emerald-400" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
          </svg>
          {toastMsg}
        </div>
      )}
    </div>
  );
}
