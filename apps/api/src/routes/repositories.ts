import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { eq, and, desc } from "drizzle-orm";

import { authenticate } from "../middleware/authenticate.js";
import { validate } from "../middleware/validate.js";
import { db } from "../lib/db.js";
import { repositories, indexJobs, users } from "../db/schema.js";
import { addIndexingJob } from "../lib/queue.js";
import { decrypt } from "../lib/crypto.js";
import { AppError } from "../middleware/errorHandler.js";
import { logger } from "../lib/logger.js";
import {
  listUserRepos,
  searchUserRepos,
  getLatestCommitSha,
  type GitHubRepo,
} from "../services/github-repo.service.js";
import axios from "axios";

export const repoRouter: Router = Router();

// ─── Schemas ──────────────────────────────────────────────────
const connectRepoSchema = z.object({
  githubRepoId: z.string().min(1),
  fullName: z.string().min(1),
  description: z.string().nullable().optional(),
  defaultBranch: z.string().default("main"),
  isPrivate: z.boolean().default(false),
  language: z.string().nullable().optional(),
});

const syncRepoSchema = z.object({
  jobType: z.enum(["full_index", "delta_index"]).default("full_index"),
});

const searchQuerySchema = z.object({
  q: z.string().min(1),
});

// ─── Helper: get user's decrypted GitHub token ────────────────
async function getUserGitHubToken(userId: string): Promise<string> {
  const [user] = await db
    .select({ githubTokenEncrypted: users.githubTokenEncrypted })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  return decrypt(user.githubTokenEncrypted);
}

// ─── POST /api/repos — Connect a repository ──────────────────
repoRouter.post(
  "/",
  authenticate,
  validate(connectRepoSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const body = req.body as z.infer<typeof connectRepoSchema>;

      // Check if already connected
      const existing = await db
        .select({ id: repositories.id })
        .from(repositories)
        .where(
          and(
            eq(repositories.userId, userId),
            eq(repositories.githubRepoId, body.githubRepoId),
          ),
        )
        .limit(1);

      if (existing.length > 0) {
        throw new AppError("Repository already connected", 409, "REPO_EXISTS");
      }

      // Validate the repo exists on GitHub
      const token = await getUserGitHubToken(userId);
      const [owner, repo] = body.fullName.split("/");
      if (!owner || !repo) {
        throw new AppError("Invalid repository full name", 422, "INVALID_REPO_NAME");
      }

      const latestSha = await getLatestCommitSha(owner, repo, body.defaultBranch, token);

      // Store repository
      const [newRepo] = await db
        .insert(repositories)
        .values({
          userId,
          githubRepoId: body.githubRepoId,
          fullName: body.fullName,
          description: body.description ?? null,
          defaultBranch: body.defaultBranch,
          isPrivate: body.isPrivate,
          language: body.language ?? null,
          indexStatus: "pending",
        })
        .returning();

      if (!newRepo) throw new AppError("Failed to create repository", 500);

      // Queue full indexing job
      const jobId = await addIndexingJob(newRepo.id, "full_index");

      // Create index job record
      await db.insert(indexJobs).values({
        repositoryId: newRepo.id,
        jobType: "full_index",
        status: "queued",
      });

      logger.info(`Repo connected: ${body.fullName} (job: ${jobId})`);

      res.status(201).json({
        success: true,
        data: { repository: newRepo, jobId },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ─── GET /api/repos — List user's repositories ───────────────
repoRouter.get(
  "/",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;

      const repos = await db
        .select()
        .from(repositories)
        .where(eq(repositories.userId, userId))
        .orderBy(desc(repositories.updatedAt));

      res.json({ success: true, data: repos });
    } catch (err) {
      next(err);
    }
  },
);

// ─── GET /api/repos/search — Search GitHub repos ─────────────
repoRouter.get(
  "/search",
  authenticate,
  validate(searchQuerySchema, "query"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const { q } = req.query as { q: string };

      const token = await getUserGitHubToken(userId);
      const results = await searchUserRepos(token, q);

      // Map to simpler format for frontend
      const mapped = results.map((r: GitHubRepo) => ({
        githubRepoId: String(r.id),
        fullName: r.full_name,
        name: r.name,
        description: r.description,
        isPrivate: r.private,
        language: r.language,
        defaultBranch: r.default_branch,
        stars: r.stargazers_count,
        ownerAvatar: r.owner.avatar_url,
      }));

      res.json({ success: true, data: mapped });
    } catch (err) {
      next(err);
    }
  },
);

// ─── GET /api/repos/:id — Single repo detail ─────────────────
repoRouter.get(
  "/:id",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const repoId = req.params["id"]!;

      const [repo] = await db
        .select()
        .from(repositories)
        .where(and(eq(repositories.id, repoId), eq(repositories.userId, userId)))
        .limit(1);

      if (!repo) throw new AppError("Repository not found", 404, "REPO_NOT_FOUND");

      // Get latest job for this repo
      const [latestJob] = await db
        .select()
        .from(indexJobs)
        .where(eq(indexJobs.repositoryId, repoId))
        .orderBy(desc(indexJobs.createdAt))
        .limit(1);

      res.json({
        success: true,
        data: { ...repo, latestJob: latestJob ?? null },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ─── DELETE /api/repos/:id — Disconnect repository ────────────
repoRouter.delete(
  "/:id",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const repoId = req.params["id"]!;

      const [repo] = await db
        .select()
        .from(repositories)
        .where(and(eq(repositories.id, repoId), eq(repositories.userId, userId)))
        .limit(1);

      if (!repo) throw new AppError("Repository not found", 404, "REPO_NOT_FOUND");

      // Delete vectors from Pinecone via AI service
      try {
        await axios.delete(
          `${process.env["AI_SERVICE_URL"]}/index/namespace/${repoId}`,
          { timeout: 30_000 },
        );
      } catch (err) {
        logger.warn(`Failed to delete vectors for repo ${repoId}:`, err);
      }

      // Delete from DB (cascades to index_jobs)
      await db.delete(repositories).where(eq(repositories.id, repoId));

      logger.info(`Repo disconnected: ${repo.fullName}`);
      res.json({ success: true, data: { deleted: true } });
    } catch (err) {
      next(err);
    }
  },
);

// ─── POST /api/repos/:id/sync — Trigger re-index ─────────────
repoRouter.post(
  "/:id/sync",
  authenticate,
  validate(syncRepoSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const repoId = req.params["id"]!;
      const { jobType } = req.body as z.infer<typeof syncRepoSchema>;

      const [repo] = await db
        .select()
        .from(repositories)
        .where(and(eq(repositories.id, repoId), eq(repositories.userId, userId)))
        .limit(1);

      if (!repo) throw new AppError("Repository not found", 404, "REPO_NOT_FOUND");

      // Don't allow sync if already indexing
      if (repo.indexStatus === "indexing") {
        throw new AppError("Repository is already being indexed", 409, "ALREADY_INDEXING");
      }

      // Update status
      await db
        .update(repositories)
        .set({ indexStatus: "pending", updatedAt: new Date() })
        .where(eq(repositories.id, repoId));

      // Queue job
      const jobId = await addIndexingJob(repoId, jobType);

      await db.insert(indexJobs).values({
        repositoryId: repoId,
        jobType,
        status: "queued",
      });

      logger.info(`Sync triggered for ${repo.fullName}: ${jobType} (job: ${jobId})`);

      res.json({ success: true, data: { jobId, jobType } });
    } catch (err) {
      next(err);
    }
  },
);
