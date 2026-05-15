'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';

type AuthMode = 'signup' | 'signin';
type Step = 1 | 2;

/** Accepts `octocat`, `@octocat`, or `https://github.com/octocat`. */
function parseGitHubLogin(input: string): string {
  const t = input.trim().replace(/^@/, '');
  if (!t) return '';
  const fromUrl = t.match(/github\.com\/([^\/\s?#]+)/i);
  if (fromUrl) return fromUrl[1];
  return t.split('/')[0].trim();
}

export default function LoginPage() {
  const router = useRouter();
  const { user, signUp, connectGitHub, loginWithCredentials, isLoading } = useAuth();

  const [mode, setMode] = useState<AuthMode>('signup');
  const [step, setStep] = useState<Step>(1);

  // Step 1 fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Step 2 fields
  const [githubUsername, setGithubUsername] = useState('');
  const [githubToken, setGithubToken] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const githubLoginPreview = parseGitHubLogin(githubUsername);

  useEffect(() => {
    if (user && user.githubUsername) {
      router.replace('/dashboard');
    }
  }, [user, router]);

  const handleStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'signup') {
      if (!fullName.trim() || !email.trim() || !password.trim()) {
        setError('All fields are required');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters');
        return;
      }
      try {
        await signUp(fullName, email, password);
        setStep(2);
      } catch {
        setError('Sign up failed. Please try again.');
      }
    } else {
      if (!email.trim() || !password.trim()) {
        setError('Email and password are required');
        return;
      }
      try {
        const result = await loginWithCredentials(email, password);
        if (result) {
          if (result.githubUsername) {
            router.push('/dashboard');
          } else {
            setStep(2);
          }
        } else {
          setError('Invalid email or password');
        }
      } catch {
        setError('Sign in failed. Please try again.');
      }
    }
  };

  const handleStep2 = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const githubLogin = parseGitHubLogin(githubUsername);
    if (!githubLogin) {
      setError('Enter your GitHub username or profile URL');
      return;
    }

    try {
      const result = await connectGitHub(githubLogin, githubToken || undefined);
      if (result) {
        router.push('/auth/callback?token=session_token');
      } else {
        setError('Failed to connect GitHub account');
      }
    } catch {
      setError('GitHub connection failed. Please try again.');
    }
  };

  const handleSkipGitHub = () => {
    router.push('/dashboard');
  };

  return (
    <main className="flex min-h-screen relative overflow-hidden">
      {/* Background effects */}
      <div className="absolute inset-0 dot-grid opacity-40" />
      <div className="absolute top-[-300px] left-[-200px] w-[600px] h-[600px] bg-purple-600/[0.06] rounded-full blur-[120px] animate-blob" />
      <div className="absolute bottom-[-200px] right-[-100px] w-[500px] h-[500px] bg-blue-600/[0.04] rounded-full blur-[100px] animate-blob" style={{ animationDelay: '2s' }} />

      {/* Left panel — Code visualization */}
      <div className="hidden lg:flex flex-1 items-center justify-center p-12 relative">
        <div className="max-w-md relative">
          <div className="animate-float" style={{ animationDelay: '0s' }}>
            <div className="glass rounded-2xl p-5 mb-4 shadow-2xl shadow-black/30">
              <div className="flex items-center gap-1.5 mb-3">
                <div className="w-2.5 h-2.5 rounded-full bg-red-500/60" />
                <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/60" />
                <div className="w-2.5 h-2.5 rounded-full bg-green-500/60" />
                <span className="ml-2 text-[10px] text-zinc-600 font-mono">DevPulse AI</span>
              </div>
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-emerald-400">✓</span>
                  <span className="text-zinc-300">Sign up with your details</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-emerald-400">✓</span>
                  <span className="text-zinc-300">Connect your GitHub</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-emerald-400">✓</span>
                  <span className="text-zinc-300">Browse repository files</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-purple-400">→</span>
                  <span className="text-zinc-300">Ask AI about your code</span>
                </div>
              </div>
            </div>
          </div>

          <div className="animate-float ml-12" style={{ animationDelay: '1s' }}>
            <div className="glass rounded-2xl p-4 shadow-2xl shadow-black/30">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-5 h-5 bg-purple-600 rounded flex items-center justify-center text-[8px] font-bold">D</div>
                <span className="text-[11px] text-zinc-500 font-mono">DevPulse AI</span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                <span className="text-purple-400">{'>'}</span> How does auth work?
              </p>
              <p className="text-xs text-zinc-300 mt-2 leading-relaxed">
                The auth uses GitHub OAuth2 with PKCE.<br/>
                JWT access tokens (15m) + refresh<br/>
                cookies (7d) with rotation...
              </p>
              <div className="flex gap-1.5 mt-2">
                <span className="text-[9px] px-1.5 py-0.5 bg-teal-500/10 text-teal-400 rounded font-mono">auth.service.ts:L42</span>
                <span className="text-[9px] px-1.5 py-0.5 bg-teal-500/10 text-teal-400 rounded font-mono">crypto.ts:L12</span>
              </div>
            </div>
          </div>

          <div className="absolute -top-20 -right-20 w-40 h-40 bg-purple-600/10 rounded-full blur-3xl" />
        </div>
      </div>

      {/* Right panel — Auth forms */}
      <div className="flex-1 flex items-center justify-center px-6 relative z-10">
        <div className="w-full max-w-sm space-y-6">
          {/* Brand mark — hidden on GitHub step to avoid competing with GitHub identity */}
          <div className="text-center">
            {step === 1 && (
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 shadow-lg shadow-purple-500/20">
                <svg className="h-7 w-7 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
            )}
            <h1 className={`text-2xl font-semibold tracking-tight text-white ${step === 2 ? 'mt-0' : ''}`}>
              {step === 1 ? (mode === 'signup' ? 'Create your account' : 'Welcome back') : 'Connect GitHub'}
            </h1>
            <p className="mt-2 text-sm text-zinc-400">
              {step === 1
                ? (mode === 'signup' ? 'Start understanding your code with AI' : 'Sign in to continue')
                : 'Link your GitHub to access repositories'}
            </p>
            {step === 2 && (
              <p className="mt-3 text-sm">
                <a
                  href={
                    githubLoginPreview
                      ? `https://github.com/${githubLoginPreview}`
                      : 'https://github.com'
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-purple-400 hover:text-purple-300 underline underline-offset-2"
                >
                  {githubLoginPreview
                    ? `github.com/${githubLoginPreview}`
                    : 'Open github.com — find your profile URL'}
                </a>
              </p>
            )}
          </div>

          {/* Step indicator */}
          <div className="flex items-center justify-center gap-3">
            <div className={`flex items-center gap-2 text-xs ${step === 1 ? 'text-purple-400' : 'text-emerald-400'}`}>
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold border-2 transition-all ${
                step === 1 ? 'border-purple-500 bg-purple-500/10' : 'border-emerald-500 bg-emerald-500/10'
              }`}>
                {step > 1 ? (
                  <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                ) : '1'}
              </div>
              <span className="hidden sm:inline">Account</span>
            </div>
            <div className={`w-8 h-px ${step >= 2 ? 'bg-emerald-500/50' : 'bg-zinc-700'} transition-colors`} />
            <div className={`flex items-center gap-2 text-xs ${step === 2 ? 'text-purple-400' : 'text-zinc-600'}`}>
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold border-2 transition-all ${
                step === 2 ? 'border-purple-500 bg-purple-500/10' : 'border-zinc-700 bg-transparent'
              }`}>
                2
              </div>
              <span className="hidden sm:inline">GitHub</span>
            </div>
          </div>

          {/* Auth card */}
          <div className="gradient-border rounded-2xl">
            <div className="glass-strong rounded-2xl p-6">
              {error && (
                <div className="mb-4 flex items-center gap-2 px-3 py-2.5 bg-red-500/10 border border-red-500/20 rounded-xl text-xs text-red-400">
                  <svg className="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
                  {error}
                </div>
              )}

              {step === 1 ? (
                <form onSubmit={handleStep1} className="space-y-4">
                  {mode === 'signup' && (
                    <div>
                      <label htmlFor="fullName" className="block text-xs text-zinc-400 mb-1.5 font-medium">Full Name</label>
                      <input
                        id="fullName"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="John Doe"
                        className="w-full px-4 py-3 bg-zinc-900/50 border border-zinc-700/60 rounded-xl text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-purple-500/50 focus:shadow-[0_0_0_3px_rgba(139,92,246,0.08)] transition-all"
                        autoFocus
                      />
                    </div>
                  )}
                  <div>
                    <label htmlFor="email" className="block text-xs text-zinc-400 mb-1.5 font-medium">Email Address</label>
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-4 py-3 bg-zinc-900/50 border border-zinc-700/60 rounded-xl text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-purple-500/50 focus:shadow-[0_0_0_3px_rgba(139,92,246,0.08)] transition-all"
                      autoFocus={mode === 'signin'}
                    />
                  </div>
                  <div>
                    <label htmlFor="password" className="block text-xs text-zinc-400 mb-1.5 font-medium">Password</label>
                    <div className="relative">
                      <input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'signup' ? 'Min 6 characters' : '••••••••'}
                        className="w-full px-4 py-3 pr-10 bg-zinc-900/50 border border-zinc-700/60 rounded-xl text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-purple-500/50 focus:shadow-[0_0_0_3px_rgba(139,92,246,0.08)] transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition-colors"
                      >
                        {showPassword ? (
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" /></svg>
                        ) : (
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3.5 bg-purple-600 hover:bg-purple-500 disabled:bg-purple-600/50 text-white text-sm font-medium rounded-xl transition-all hover:shadow-lg hover:shadow-purple-500/20 disabled:cursor-not-allowed"
                  >
                    {isLoading ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        {mode === 'signup' ? 'Create Account' : 'Sign In'}
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleStep2} className="space-y-4">
                  <div>
                    <label htmlFor="githubUsername" className="block text-xs text-zinc-400 mb-1.5 font-medium">
                      GitHub profile or username <span className="text-red-400">*</span>
                    </label>
                    <input
                      id="githubUsername"
                      type="text"
                      value={githubUsername}
                      onChange={(e) => setGithubUsername(e.target.value)}
                      placeholder="https://github.com/yourname or yourname"
                      className="w-full px-4 py-3 bg-zinc-900/50 border border-zinc-700/60 rounded-xl text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-purple-500/50 focus:shadow-[0_0_0_3px_rgba(139,92,246,0.08)] transition-all"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label htmlFor="githubToken" className="block text-xs text-zinc-400 mb-1.5 font-medium">
                      Personal Access Token <span className="text-zinc-600">(optional — for private repos)</span>
                    </label>
                    <input
                      id="githubToken"
                      type="password"
                      value={githubToken}
                      onChange={(e) => setGithubToken(e.target.value)}
                      placeholder="ghp_xxxxxxxxxxxx"
                      className="w-full px-4 py-3 bg-zinc-900/50 border border-zinc-700/60 rounded-xl text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-purple-500/50 focus:shadow-[0_0_0_3px_rgba(139,92,246,0.08)] transition-all font-mono"
                    />
                    <p className="text-[10px] text-zinc-600 mt-1.5">
                      Generate at{' '}
                      <a href="https://github.com/settings/tokens" target="_blank" rel="noopener noreferrer" className="text-purple-400 hover:text-purple-300 underline">
                        github.com/settings/tokens
                      </a>
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3.5 bg-white/[0.07] border border-white/[0.08] text-white text-sm font-medium rounded-xl transition-all hover:bg-white/[0.12] hover:border-white/[0.15] hover:shadow-lg hover:shadow-purple-500/10 disabled:opacity-50"
                  >
                    {isLoading ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        Connect GitHub
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleSkipGitHub}
                    className="w-full text-center text-xs text-zinc-500 hover:text-zinc-300 transition-colors py-2"
                  >
                    Skip for now — I&apos;ll connect later
                  </button>
                </form>
              )}

              {step === 1 && (
                <>
                  <div className="mt-5 flex items-center gap-3">
                    <div className="flex-1 h-px bg-zinc-800" />
                    <span className="text-[10px] text-zinc-600 uppercase tracking-widest">or</span>
                    <div className="flex-1 h-px bg-zinc-800" />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMode(mode === 'signup' ? 'signin' : 'signup');
                      setError(null);
                    }}
                    className="mt-4 w-full text-center text-sm text-zinc-400 hover:text-white transition-colors"
                  >
                    {mode === 'signup' ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
                  </button>
                </>
              )}

              {step === 1 && (
                <div className="mt-4 flex items-center justify-center gap-4">
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                    <svg className="w-3.5 h-3.5 text-emerald-500" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                    Read-only access
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                    <svg className="w-3.5 h-3.5 text-emerald-500" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                    AES-256 encrypted
                  </div>
                </div>
              )}

              <p className="mt-5 text-center text-[11px] text-zinc-600">
                By signing in, you agree to our{" "}
                <Link href="/terms" className="text-zinc-400 hover:text-white transition-colors">Terms</Link>
                {" "}and{" "}
                <Link href="/privacy" className="text-zinc-400 hover:text-white transition-colors">Privacy Policy</Link>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}