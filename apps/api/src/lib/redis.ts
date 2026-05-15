import { Redis } from "ioredis";
import { logger } from "./logger.js";

export const redis = new Redis(process.env["REDIS_URL"] ?? "redis://localhost:6379", {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: false,
});

redis.on("connect", () => logger.info("Redis connecting..."));
redis.on("ready", () => logger.info("Redis ready"));
redis.on("error", (err) => logger.error("Redis error:", err));
redis.on("close", () => logger.warn("Redis connection closed"));