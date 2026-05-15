import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { randomBytes } from "crypto";
import { redis } from "../lib/redis.js";
import { handleGitHubCallback, refreshAccessToken, revokeRefreshToken, getUserById } from "../services/auth.service.js";
import { authenticate } from "../middleware/authenticate.js";
import { AppError } from "../middleware/errorHandler.js";
import { logger } from "../lib/logger.js";

export const authRouter: Router = Router();

const COOKIE_NAME   = "devpulse_refresh";
const CSRF_EXPIRY   = 600; // 10 minutes in seconds
const COOKIE_CONFIG = {
  httpOnly:  true,
  secure:    process.env["NODE_ENV"] === "production",
  sameSite:  "strict" as const,
  maxAge:    7 * 24 * 60 * 60 * 1000, // 7 days in ms
  path:      "/api/auth",
};

// ─── GET /api/auth/github ─────────────────────────────────────
// Initiates GitHub OAuth — generates CSRF state and redirects
authRouter.get("/github", (_req: Request, res: Response) => {
  const state = randomBytes(16).toString("hex");

  // Store state in Redis for 10 minutes
  redis.setex(`oauth_state:${state}`, CSRF_EXPIRY, "valid").catch(() => {});

  const params = new URLSearchParams({
    client_id:    process.env["GITHUB_CLIENT_ID"]!,
    redirect_uri: process.env["GITHUB_REDIRECT_URI"]!,
    scope:        "read:user user:email repo",
    state,
  });

  res.redirect(`https://github.com/login/oauth/authorize?${params}`);
});

// ─── GET /api/auth/callback ───────────────────────────────────
// GitHub redirects here after user authorizes
const callbackSchema = z.object({
  code:  z.string().min(1),
  state: z.string().min(1),
});

authRouter.get("/callback", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = callbackSchema.safeParse(req.query);
    if (!parsed.success) {
      return next(new AppError("Invalid callback parameters", 400, "INVALID_PARAMS"));
    }

    const { code, state } = parsed.data;

    // Validate CSRF state
    const storedState = await redis.get(`oauth_state:${state}`);
    if (!storedState) {
      return next(new AppError("Invalid or expired OAuth state", 400, "INVALID_STATE"));
    }
    await redis.del(`oauth_state:${state}`);

    const { tokens, isNewUser } = await handleGitHubCallback(
      code,
      req.headers["user-agent"],
      req.ip,
    );

    // Set refresh token as HttpOnly cookie
    res.cookie(COOKIE_NAME, tokens.refreshToken, COOKIE_CONFIG);

    // Redirect to frontend with access token in query param
    // (Frontend immediately stores in memory, removes from URL)
    const redirectUrl = new URL(
      isNewUser ? "/onboarding" : "/dashboard",
      process.env["APP_URL"]!
    );
    redirectUrl.searchParams.set("token", tokens.accessToken);

    res.redirect(redirectUrl.toString());
  } catch (err) {
    logger.error("OAuth callback error:", err);
    next(new AppError("Authentication failed", 500, "AUTH_FAILED"));
  }
});

// ─── POST /api/auth/refresh ───────────────────────────────────
// Exchange refresh cookie for new access token
authRouter.post("/refresh", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawToken = req.cookies?.[COOKIE_NAME] as string | undefined;
    if (!rawToken) {
      return next(new AppError("No refresh token", 401, "NO_REFRESH_TOKEN"));
    }

    const tokens = await refreshAccessToken(
      rawToken,
      req.headers["user-agent"],
      req.ip,
    );

    // Rotate the cookie with new refresh token
    res.cookie(COOKIE_NAME, tokens.refreshToken, COOKIE_CONFIG);

    res.json({ accessToken: tokens.accessToken });
  } catch {
    // Clear the invalid cookie
    res.clearCookie(COOKIE_NAME, { path: "/api/auth" });
    next(new AppError("Refresh token invalid or expired", 401, "REFRESH_FAILED"));
  }
});

// ─── POST /api/auth/logout ────────────────────────────────────
authRouter.post("/logout", authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawToken = req.cookies?.[COOKIE_NAME] as string | undefined;
    if (rawToken) {
      await revokeRefreshToken(rawToken);
    }
    res.clearCookie(COOKIE_NAME, { path: "/api/auth" });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/auth/me ─────────────────────────────────────────
authRouter.get("/me", authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await getUserById(req.user!.id);
    if (!user) return next(new AppError("User not found", 404, "USER_NOT_FOUND"));

    // Never expose the encrypted token
    const { githubTokenEncrypted: _, ...safeUser } = user;
    res.json({ user: safeUser });
  } catch (err) {
    next(err);
  }
});