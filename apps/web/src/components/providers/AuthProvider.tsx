"use client";

import { useEffect } from "react";
import { useAuth } from "@/lib/auth";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { refresh, isHydrated, clear } = useAuth();

  useEffect(() => {
    // On mount: attempt silent token refresh
    refresh().then((ok) => {
      if (!ok) clear();
    });
  }, []);

  // Show nothing until we know auth state
  if (!isHydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090b]">
        <div className="text-center">
          <div className="mx-auto mb-4 w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center animate-pulse">
            <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <div className="h-1 w-24 mx-auto bg-zinc-900 rounded-full overflow-hidden">
            <div className="h-full w-1/2 bg-purple-600 rounded-full animate-shimmer" />
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}