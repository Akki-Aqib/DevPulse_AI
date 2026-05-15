import { type NextRequest, NextResponse } from "next/server";

const PUBLIC_PATHS  = ["/", "/login", "/auth/callback", "/terms", "/privacy", "/onboarding"];
const AUTH_PATHS    = ["/login"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Check for demo session cookie OR real refresh cookie
  const hasRealCookie = request.cookies.has("devpulse_refresh");
  const hasDemoCookie = request.cookies.has("devpulse_demo_session");
  const hasCookie = hasRealCookie || hasDemoCookie;

  // Also check localStorage-based demo (via custom header or just allow through)
  // Since middleware runs server-side and can't access localStorage,
  // we'll be more lenient in demo mode — let client-side handle auth redirects
  const isDemoMode = true;

  if (isDemoMode) {
    // In demo mode, allow all routes — client-side auth handles redirects
    return NextResponse.next();
  }

  // If user has refresh cookie and tries to hit /login → redirect to dashboard
  if (hasCookie && AUTH_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  // If user has no cookie and tries to hit protected route → redirect to login
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith("/auth/"));
  if (!hasCookie && !isPublic) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|public/).*)"],
};