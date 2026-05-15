import type { Request, Response, NextFunction } from "express";
import { verifyAccessToken } from "../services/jwt.service.js";
import { AppError } from "./errorHandler.js";

// Extend Express request with typed user context
declare global {
  namespace Express {
    interface Request {
      user?: { id: string; username: string };
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers["authorization"];

  if (!authHeader?.startsWith("Bearer ")) {
    return next(new AppError("Missing authorization header", 401, "UNAUTHORIZED"));
  }

  const token = authHeader.slice(7);

  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub, username: payload.username };
    next();
  } catch {
    next(new AppError("Invalid or expired token", 401, "TOKEN_INVALID"));
  }
}

// Convenience wrapper — attach user if token present, don't fail if absent
export function optionalAuthenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers["authorization"];
  if (!authHeader?.startsWith("Bearer ")) return next();

  try {
    const payload = verifyAccessToken(authHeader.slice(7));
    req.user = { id: payload.sub, username: payload.username };
  } catch {
    // silently ignore — optional auth
  }
  next();
}