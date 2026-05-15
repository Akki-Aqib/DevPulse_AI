"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth";

const STEPS = [
  { label: 'Verifying credentials', icon: '🔐' },
  { label: 'Fetching GitHub profile', icon: '👤' },
  { label: 'Loading repositories', icon: '📦' },
  { label: 'Setting up workspace', icon: '⚡' },
];

export default function AuthCallbackPage() {
  const router       = useRouter();
  const searchParams = useSearchParams();
  const { setTokenAndFetchUser } = useAuth();
  const [currentStep, setCurrentStep] = useState(0);

  useEffect(() => {
    const token = searchParams.get("token");

    if (!token) {
      router.replace("/login?error=no_token");
      return;
    }

    // Remove token from URL immediately
    window.history.replaceState({}, "", "/auth/callback");

    // Animate through steps
    const stepTimer1 = setTimeout(() => setCurrentStep(1), 500);
    const stepTimer2 = setTimeout(() => setCurrentStep(2), 1000);
    const stepTimer3 = setTimeout(() => setCurrentStep(3), 1500);

    const loginTimer = setTimeout(async () => {
      await setTokenAndFetchUser(token);
      const { user } = useAuth.getState();
      router.replace(user ? "/dashboard" : "/login?error=auth_failed");
    }, 2000);

    return () => {
      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);
      clearTimeout(stepTimer3);
      clearTimeout(loginTimer);
    };
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center relative overflow-hidden">
      {/* Background effects */}
      <div className="absolute inset-0 dot-grid opacity-30" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-purple-600/[0.06] rounded-full blur-[120px]" />

      <div className="text-center relative z-10 animate-fade-in">
        {/* Animated logo */}
        <div className="mx-auto mb-8 relative">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center mx-auto animate-pulse-glow">
            <svg className="h-8 w-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          {/* Spinner ring */}
          <div className="absolute inset-0 w-16 h-16 mx-auto border-2 border-transparent border-t-purple-500 rounded-2xl animate-spin" style={{ animationDuration: '1.5s' }} />
        </div>

        <h2 className="text-lg font-medium text-white mb-2">Setting up DevPulse AI</h2>
        <p className="text-sm text-zinc-500 mb-8">Preparing your workspace...</p>

        {/* Progress steps */}
        <div className="space-y-3 max-w-xs mx-auto">
          {STEPS.map((step, i) => (
            <div
              key={i}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all duration-500 ${
                i <= currentStep
                  ? 'bg-zinc-900/80 border border-zinc-800'
                  : 'opacity-30'
              }`}
            >
              <span className="text-sm">{step.icon}</span>
              <span className="text-xs text-zinc-300">{step.label}</span>
              {i < currentStep && (
                <svg className="w-4 h-4 text-emerald-400 ml-auto animate-scale-in" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
              )}
              {i === currentStep && (
                <div className="w-3.5 h-3.5 ml-auto border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}