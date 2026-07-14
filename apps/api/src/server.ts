import "./env.js";
import { createServer } from "http";
import { sql } from "drizzle-orm";
import app from "./app.js";
import { logger } from "./lib/logger.js";
import { db } from "./lib/db.js";
import { redis } from "./lib/redis.js";
import { initWebSocket } from "./lib/websocket.js";
import { worker } from "./workers/indexing.worker.js";
import { prReviewWorker } from "./workers/pr-review.worker.js";

const PORT = Number(process.env["API_PORT"]) || 4000;

async function bootstrap() {
  try {
    // Verify database connection
    await db.execute(sql`SELECT 1`);
    logger.info("✓ PostgreSQL connected");

    // Verify Redis connection
    await redis.ping();
    logger.info("✓ Redis connected");

    // Create HTTP server for Express + WebSocket
    const server = createServer(app);

    // Initialize WebSocket server
    initWebSocket(server);
    logger.info("✓ WebSocket server initialized");

    // Start indexing worker
    logger.info("✓ Indexing worker started");
    logger.info("✓ PR Review worker started");

    server.listen(PORT, () => {
      logger.info(`✓ API server running on http://localhost:${PORT}`);
      logger.info(`  Environment: ${process.env["NODE_ENV"]}`);
    });
  } catch (error) {
    logger.error("Failed to start server:", error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on("SIGTERM", async () => {
  logger.info("SIGTERM received — shutting down gracefully");
  await worker.close();
  await prReviewWorker.close();
  await redis.quit();
  process.exit(0);
});

bootstrap();
