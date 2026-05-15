import type { Request, Response, NextFunction } from "express";
import { redis } from "../lib/redis.js";
import { AppError } from "./errorHandler.js";

const WINDOW_MS = 60_000;  // 1 minute
const MAX_REQUESTS = 100;

export async function rateLimiter(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const key = `ratelimit:${req.ip}`;

  const requests = await redis.incr(key);
  if (requests === 1) {
    await redis.pexpire(key, WINDOW_MS);
  }

  if (requests > MAX_REQUESTS) {
    return next(new AppError("Too many requests", 429, "RATE_LIMIT_EXCEEDED"));
  }

  next();
}