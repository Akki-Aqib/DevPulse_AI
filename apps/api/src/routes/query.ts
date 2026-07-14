import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { eq, desc } from "drizzle-orm";
import axios from "axios";

import { authenticate } from "../middleware/authenticate.js";
import { validate } from "../middleware/validate.js";
import { db } from "../lib/db.js";
import { querySessions, queryMessages, repositories } from "../db/schema.js";
import { AppError } from "../middleware/errorHandler.js";
import { logger } from "../lib/logger.js";

const AI_SERVICE_URL = process.env["AI_SERVICE_URL"] ?? "http://localhost:8000";

export const queryRouter: Router = Router();

// ─── Schemas ──────────────────────────────────────────────────

const querySchema = z.object({
  question: z.string().min(1).max(2000),
  repositoryId: z.string().uuid(),
  sessionId: z.string().uuid().optional(),
  model: z.string().optional(),
});

// ─── POST /api/query — Execute RAG query ─────────────────────

queryRouter.post(
  "/",
  authenticate,
  validate(querySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const { question, repositoryId, sessionId, model } = req.body as z.infer<typeof querySchema>;

      // Verify user owns this repo
      const [repo] = await db
        .select()
        .from(repositories)
        .where(eq(repositories.id, repositoryId))
        .limit(1);

      if (!repo || repo.userId !== userId) {
        throw new AppError("Repository not found", 404, "REPO_NOT_FOUND");
      }

      // Create or get session
      let currentSessionId = sessionId;
      if (!currentSessionId) {
        const title = question.slice(0, 100);
        const [session] = await db
          .insert(querySessions)
          .values({ userId, repositoryId, title })
          .returning();

        if (!session) throw new AppError("Failed to create session", 500);
        currentSessionId = session.id;
      }

      // Save user message
      await db.insert(queryMessages).values({
        sessionId: currentSessionId,
        role: "user",
        content: question,
        tokensUsed: 0,
        promptTokens: 0,
        completionTokens: 0,
        model: model || null,
        costUsd: 0,
        latencyMs: 0,
      });

      // Proxy SSE stream from AI service
      const aiResponse = await axios.post(
        `${AI_SERVICE_URL}/query/`,
        {
          question,
          repo_id: repositoryId,
          session_id: currentSessionId,
          stream: true,
          model,
        },
        {
          responseType: "stream",
          timeout: 120_000,
        },
      );

      // Set SSE headers
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Session-Id", currentSessionId);
      res.flushHeaders();

      let fullContent = "";
      let sources: unknown[] = [];
      let tokensUsed = 0;
      let promptTokens = 0;
      let completionTokens = 0;
      let responseModel = "gpt-4o";
      let latencyMs = 0;

      const stream = aiResponse.data as NodeJS.ReadableStream;

      stream.on("data", (chunk: Buffer) => {
        const text = chunk.toString();
        res.write(text);

        // Parse SSE events to capture full response for DB storage
        const lines = text.split("\n");
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6)) as Record<string, unknown>;
              if (data["type"] === "chunk" && typeof data["content"] === "string") {
                fullContent += data["content"];
              } else if (data["type"] === "sources") {
                sources = data["files"] as unknown[];
              } else if (data["type"] === "done") {
                tokensUsed = (data["tokens_used"] as number) ?? 0;
                promptTokens = (data["prompt_tokens"] as number) ?? 0;
                completionTokens = (data["completion_tokens"] as number) ?? 0;
                responseModel = (data["model"] as string) ?? "gpt-4o";
                latencyMs = (data["latency_ms"] as number) ?? 0;
              }
            } catch { /* ignore parse errors for partial chunks */ }
          }
        }
      });

      stream.on("end", async () => {
        // Calculate cost
        let promptRate = 5.00;
        let completionRate = 15.00;
        const lower = responseModel.toLowerCase();
        if (lower.includes("gpt-3.5") || lower.includes("mini")) {
          promptRate = 0.15;
          completionRate = 0.60;
        } else if (lower.includes("gpt-4o")) {
          promptRate = 5.00;
          completionRate = 15.00;
        } else if (lower.includes("claude-3-5")) {
          promptRate = 3.00;
          completionRate = 15.00;
        }
        const costUsd = (promptTokens / 1_000_000) * promptRate + (completionTokens / 1_000_000) * completionRate;

        // Save assistant message to DB
        try {
          await db.insert(queryMessages).values({
            sessionId: currentSessionId!,
            role: "assistant",
            content: fullContent,
            sources: JSON.stringify(sources),
            tokensUsed,
            promptTokens,
            completionTokens,
            model: responseModel || null,
            costUsd,
            latencyMs,
          });

          // Update session timestamp
          await db
            .update(querySessions)
            .set({ updatedAt: new Date() })
            .where(eq(querySessions.id, currentSessionId!));
        } catch (err) {
          logger.error("Failed to save assistant message:", err);
        }

        res.end();
      });

      stream.on("error", (err: Error) => {
        logger.error("Stream error:", err);
        res.write(`data: ${JSON.stringify({ type: "error", message: err.message })}\n\n`);
        res.end();
      });
    } catch (err) {
      next(err);
    }
  },
);

// ─── GET /api/query/sessions — List sessions ─────────────────

queryRouter.get(
  "/sessions",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;

      const sessions = await db
        .select()
        .from(querySessions)
        .where(eq(querySessions.userId, userId))
        .orderBy(desc(querySessions.updatedAt));

      // Get last message for each session
      const sessionsWithPreview = await Promise.all(
        sessions.map(async (session) => {
          const [lastMsg] = await db
            .select()
            .from(queryMessages)
            .where(eq(queryMessages.sessionId, session.id))
            .orderBy(desc(queryMessages.createdAt))
            .limit(1);

          return {
            ...session,
            lastMessage: lastMsg
              ? { role: lastMsg.role, content: lastMsg.content.slice(0, 120) }
              : null,
          };
        }),
      );

      res.json({ success: true, data: sessionsWithPreview });
    } catch (err) {
      next(err);
    }
  },
);

// ─── GET /api/query/sessions/:id/messages — Session messages ──

queryRouter.get(
  "/sessions/:id/messages",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const sessionId = req.params["id"]!;

      // Verify user owns this session
      const [session] = await db
        .select()
        .from(querySessions)
        .where(eq(querySessions.id, sessionId))
        .limit(1);

      if (!session || session.userId !== userId) {
        throw new AppError("Session not found", 404, "SESSION_NOT_FOUND");
      }

      const messages = await db
        .select()
        .from(queryMessages)
        .where(eq(queryMessages.sessionId, sessionId))
        .orderBy(queryMessages.createdAt);

      res.json({ success: true, data: messages });
    } catch (err) {
      next(err);
    }
  },
);

// ─── GET /api/query/usage — Get token usage and cumulative cost ───
queryRouter.get(
  "/usage",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      
      const userMessages = await db
        .select({
          model: queryMessages.model,
          tokensUsed: queryMessages.tokensUsed,
          promptTokens: queryMessages.promptTokens,
          completionTokens: queryMessages.completionTokens,
          costUsd: queryMessages.costUsd,
          role: queryMessages.role,
        })
        .from(queryMessages)
        .innerJoin(querySessions, eq(queryMessages.sessionId, querySessions.id))
        .where(eq(querySessions.userId, userId));
        
      const assistantMsgs = userMessages.filter(m => m.role === "assistant");
      
      let totalQueries = assistantMsgs.length;
      let totalTokens = 0;
      let totalPromptTokens = 0;
      let totalCompletionTokens = 0;
      let totalCost = 0;
      
      const breakdown: Record<string, { queries: number; tokens: number; cost: number }> = {};
      
      for (const msg of assistantMsgs) {
        const modelName = msg.model || "gpt-4o";
        totalTokens += msg.tokensUsed;
        totalPromptTokens += msg.promptTokens;
        totalCompletionTokens += msg.completionTokens;
        totalCost += msg.costUsd;
        
        if (!breakdown[modelName]) {
          breakdown[modelName] = { queries: 0, tokens: 0, cost: 0 };
        }
        breakdown[modelName]!.queries += 1;
        breakdown[modelName]!.tokens += msg.tokensUsed;
        breakdown[modelName]!.cost += msg.costUsd;
      }
      
      res.json({
        success: true,
        data: {
          totalQueries,
          totalTokens,
          totalPromptTokens,
          totalCompletionTokens,
          totalCost,
          breakdown
        }
      });
      return;
    } catch (err) {
      next(err);
    }
  }
);
