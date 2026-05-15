import { WebSocketServer, type WebSocket } from "ws";
import type { Server } from "http";
import { verifyAccessToken } from "../services/jwt.service.js";
import { logger } from "./logger.js";
import { redis } from "./redis.js";

// Map userId -> set of connected sockets
const clients = new Map<string, Set<WebSocket>>();

export function initWebSocket(server: Server): void {
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws, req) => {
    // Authenticate via ?token query param
    const url = new URL(req.url ?? "", `http://${req.headers.host}`);
    const token = url.searchParams.get("token");

    if (!token) {
      ws.close(4001, "Missing authentication token");
      return;
    }

    let userId: string;
    try {
      const payload = verifyAccessToken(token);
      userId = payload.sub;
    } catch {
      ws.close(4001, "Invalid authentication token");
      return;
    }

    // Register client
    if (!clients.has(userId)) {
      clients.set(userId, new Set());
    }
    clients.get(userId)!.add(ws);
    logger.info(`WebSocket connected: user ${userId}`);

    ws.on("close", () => {
      const userClients = clients.get(userId);
      if (userClients) {
        userClients.delete(ws);
        if (userClients.size === 0) clients.delete(userId);
      }
      logger.info(`WebSocket disconnected: user ${userId}`);
    });

    ws.on("error", (err) => {
      logger.error(`WebSocket error for user ${userId}:`, err);
    });

    // Heartbeat
    ws.on("pong", () => { /* alive */ });
  });

  // Heartbeat interval
  const heartbeat = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (ws.readyState === ws.OPEN) ws.ping();
    });
  }, 30_000);

  wss.on("close", () => clearInterval(heartbeat));

  // Subscribe to Redis pub/sub for indexing events
  const subscriber = redis.duplicate();

  subscriber.psubscribe("indexing:*", (err) => {
    if (err) logger.error("Redis psubscribe error:", err);
  });

  subscriber.on("pmessage", (_pattern, channel, message) => {
    // channel format: "indexing:{repositoryId}"
    const repoId = channel.split(":")[1];
    if (!repoId) return;

    try {
      const data = JSON.parse(message) as Record<string, unknown>;
      broadcastToRepo(repoId, data);
    } catch (err) {
      logger.error("Failed to parse indexing event:", err);
    }
  });

  logger.info("WebSocket server initialized");
}

/**
 * Send event to all connected clients who own a given repository.
 * In a real system, you'd look up repo ownership. For now, broadcast to all.
 */
function broadcastToRepo(repoId: string, data: Record<string, unknown>): void {
  const event = JSON.stringify({
    type: data["status"] === "completed"
      ? "indexing:complete"
      : data["status"] === "failed"
        ? "indexing:failed"
        : "indexing:progress",
    repositoryId: repoId,
    ...data,
  });

  clients.forEach((sockets) => {
    sockets.forEach((ws) => {
      if (ws.readyState === ws.OPEN) {
        ws.send(event);
      }
    });
  });
}

export function sendToUser(userId: string, event: Record<string, unknown>): void {
  const sockets = clients.get(userId);
  if (!sockets) return;

  const payload = JSON.stringify(event);
  sockets.forEach((ws) => {
    if (ws.readyState === ws.OPEN) ws.send(payload);
  });
}
