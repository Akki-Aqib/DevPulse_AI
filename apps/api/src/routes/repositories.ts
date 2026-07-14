import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { eq, and, desc } from "drizzle-orm";
import AdmZip from "adm-zip";

import { authenticate } from "../middleware/authenticate.js";
import { validate } from "../middleware/validate.js";
import { db } from "../lib/db.js";
import { repositories, indexJobs, users } from "../db/schema.js";
import { addIndexingJob, addPRReviewJob } from "../lib/queue.js";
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

// ─── GET /api/repos/:id/graph — Get codebase graph ────────────
repoRouter.get(
  "/:id/graph",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const repoId = req.params["id"]!;

      // 1. Verify repo belongs to user
      const [repo] = await db
        .select({ id: repositories.id })
        .from(repositories)
        .where(and(eq(repositories.id, repoId), eq(repositories.userId, userId)))
        .limit(1);

      if (!repo) throw new AppError("Repository not found", 404, "REPO_NOT_FOUND");

      // 2. Fetch graph from AI service
      const aiServiceUrl = process.env["AI_SERVICE_URL"] ?? "http://localhost:8000";
      const resp = await axios.get(`${aiServiceUrl}/graph/${repoId}`, {
        timeout: 10_000,
      });

      res.json(resp.data);
    } catch (err) {
      next(err);
    }
  },
);

// ─── GET /api/repos/:id/diagram — Get Mermaid diagram ─────────
repoRouter.get(
  "/:id/diagram",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const repoId = req.params["id"]!;

      // 1. Fetch repo
      const [repo] = await db
        .select()
        .from(repositories)
        .where(and(eq(repositories.id, repoId), eq(repositories.userId, userId)))
        .limit(1);

      if (!repo) throw new AppError("Repository not found", 404, "REPO_NOT_FOUND");

      // If diagram already exists, return it
      if (repo.diagram) {
        res.json({ success: true, diagram: repo.diagram });
        return;
      }

      // 2. Fetch/generate diagram from AI service
      const aiServiceUrl = process.env["AI_SERVICE_URL"] ?? "http://localhost:8000";
      const resp = await axios.get(`${aiServiceUrl}/graph/${repoId}/mermaid`, {
        timeout: 30_000,
      });

      const diagram = resp.data;

      // 3. Store in DB
      await db
        .update(repositories)
        .set({ diagram })
        .where(eq(repositories.id, repoId));

      res.json({ success: true, diagram });
      return;
    } catch (err) {
      next(err);
    }
  },
);

// ─── POST /api/repos/:id/review-pr — Trigger PR review ─────────
repoRouter.post(
  "/:id/review-pr",
  authenticate,
  validate(z.object({ body: z.object({ prNumber: z.number().int().positive() }) })),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const repoId = req.params["id"]!;
      const { prNumber } = req.body;

      // 1. Verify repo belongs to user
      const [repo] = await db
        .select()
        .from(repositories)
        .where(and(eq(repositories.id, repoId), eq(repositories.userId, userId)))
        .limit(1);

      if (!repo) throw new AppError("Repository not found", 404, "REPO_NOT_FOUND");

      // 2. Queue PR review job
      const jobId = await addPRReviewJob(repoId, prNumber, userId);

      res.json({ success: true, jobId });
      return;
    } catch (err) {
      next(err);
    }
  },
);

// ─── GET /api/repos/:id/tour — Get codebase onboarding tour ───
repoRouter.get(
  "/:id/tour",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const repoId = req.params["id"]!;

      // 1. Verify repo belongs to user
      const [repo] = await db
        .select({ id: repositories.id })
        .from(repositories)
        .where(and(eq(repositories.id, repoId), eq(repositories.userId, userId)))
        .limit(1);

      if (!repo) throw new AppError("Repository not found", 404, "REPO_NOT_FOUND");

      // 2. Fetch tour from AI service
      const aiServiceUrl = process.env["AI_SERVICE_URL"] ?? "http://localhost:8000";
      const resp = await axios.get(`${aiServiceUrl}/graph/${repoId}/tour`, {
        timeout: 20_000,
      });

      res.json({ success: true, tour: resp.data });
      return;
    } catch (err) {
      next(err);
    }
  },
);

// ─── GET /api/repos/:id/health — Get codebase health report ───
repoRouter.get(
  "/:id/health",
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const repoId = req.params["id"]!;

      // 1. Verify repo belongs to user
      const [repo] = await db
        .select({ id: repositories.id })
        .from(repositories)
        .where(and(eq(repositories.id, repoId), eq(repositories.userId, userId)))
        .limit(1);

      if (!repo) throw new AppError("Repository not found", 404, "REPO_NOT_FOUND");

      // 2. Fetch health from AI service
      const aiServiceUrl = process.env["AI_SERVICE_URL"] ?? "http://localhost:8000";
      const resp = await axios.get(`${aiServiceUrl}/graph/${repoId}/health`, {
        timeout: 30_000,
      });

      res.json({ success: true, data: resp.data });
      return;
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

// ─── GET /api/repos/:id/export — Export static markdown/HTML documentation zip ───
repoRouter.get(
  "/:id/export",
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

      const aiServiceUrl = process.env["AI_SERVICE_URL"] ?? "http://localhost:8000";

      // 1. Fetch Tour Guide stops
      let tourData: any = null;
      try {
        const tourRes = await axios.get(`${aiServiceUrl}/graph/${repoId}/tour`, { timeout: 5000 });
        tourData = tourRes.data;
      } catch (err) {
        logger.warn("Tour data fetch failed for export:", err);
      }

      // 2. Fetch Code Health Telemetry
      let healthData: any = null;
      try {
        const healthRes = await axios.get(`${aiServiceUrl}/graph/${repoId}/health`, { timeout: 5000 });
        healthData = healthRes.data;
      } catch (err) {
        logger.warn("Health data fetch failed for export:", err);
      }

      // 3. Compose README.md
      const readmeMd = `# ${repo.fullName} — Code Intelligence Documentation Export

This directory contains the AI-generated documentation, architecture schemas, tour entry points, and health reports for the codebase.

## Directory Index
- **[architecture.md](./architecture.md)** — Mermaid.js diagram representing structural dependencies and package flow.
- **[architecture.html](./architecture.html)** — Premium interactive browser visualizer of the structural layout.
- **[tour.md](./tour.md)** — Step-by-step onboarding walkthrough outlining the main entry points of the codebase.
- **[health.md](./health.md)** — Code complexity scoring, test 구조 matches, and git commit churn telemetry logs.

*Export compiled on: ${new Date().toLocaleDateString()} by DevPulse AI.*
`;

      // 4. Compose Architecture files
      const diagramText = repo.diagram || "No Mermaid diagram synthesized yet. Run a full codebase sync to generate one.";
      const architectureMd = `# Codebase Architecture Diagram

Below is the Mermaid.js sequence/flow diagram illustrating modules and call graphs:

\`\`\`mermaid
${diagramText}
\`\`\`
`;

      const architectureHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>DevPulse AI — Architecture Diagram</title>
  <style>
    body {
      background-color: #0b0b0e;
      color: #e4e4e7;
      font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      margin: 0;
      padding: 40px;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .card {
      background-color: #121215;
      border: 1px solid #27272a;
      border-radius: 16px;
      padding: 30px;
      max-width: 900px;
      width: 100%;
      box-shadow: 0 10px 30px rgba(0,0,0,0.5);
    }
    h1 { font-size: 20px; font-weight: 700; color: #ffffff; margin-top: 0; }
    p { font-size: 13px; color: #a1a1aa; margin-bottom: 24px; }
    .mermaid {
      background-color: #09090b;
      border: 1px solid #18181b;
      border-radius: 12px;
      padding: 20px;
      display: flex;
      justify-content: center;
    }
  </style>
  <script type="module">
    import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.esm.min.mjs';
    mermaid.initialize({ startOnLoad: true, theme: 'dark' });
  </script>
</head>
<body>
  <div class="card">
    <h1>Codebase Modules & Layers</h1>
    <p>AI-compiled Mermaid.js visualization highlighting import flows and modular dependencies.</p>
    <pre class="mermaid">
${diagramText}
    </pre>
  </div>
</body>
</html>
`;

      // 5. Compose Tour stop walkthrough
      let tourMd = `# Codebase Tour walkthrough

Step-by-step developer onboarding walkthrough guiding you through the primary entry stops of this codebase:

`;

      if (tourData?.stops && Array.isArray(tourData.stops)) {
        tourData.stops.forEach((stop: any, index: number) => {
          tourMd += `## Stop ${index + 1}: ${stop.title}\n`;
          tourMd += `- **File path:** \\\`${stop.filePath}\\\`\n`;
          tourMd += `- **Scope:** \\\`${stop.functionName || "Module scope"}\\\`\n`;
          tourMd += `- **Lines:** ${stop.lineStart} - ${stop.lineEnd}\n\n`;
          tourMd += `### Stop Context & Purpose\n`;
          tourMd += `${stop.description}\n\n`;
          tourMd += `---\n\n`;
        });
      } else {
        tourMd += `*No onboarding tour stops found. Synchronize your repository to trigger AST tour synthesizers.*`;
      }

      // 6. Compose Health Telemetry report
      let healthMd = `# Code Health & Technical Debt Telemetry

Premium telemetry metrics ranking structural stability, coverage matches, and git churn.

`;

      if (healthData) {
        healthMd += `## Overall Repository Code Health Score: **${healthData.overall_score || 0}/100**\n\n`;
        healthMd += `### Core Metric Breakdown\n`;
        healthMd += `- **Complexity Rating:** ${healthData.average_complexity || 0} (lower indicates cleaner structure)\n`;
        healthMd += `- **Test Struct Proximity:** ${healthData.test_coverage_percent || 0}% covered files matching test counterparts\n`;
        healthMd += `- **Git Commit Churn Count:** ${healthData.total_commit_churn || 0} updates\n\n`;

        healthMd += `### Technical Debt file-by-file detail\n\n`;
        healthMd += `| File Path | Complexity | Test Match | Git Churn | Total Score |\n`;
        healthMd += `|---|---|---|---|---|\n`;
        if (Array.isArray(healthData.files)) {
          healthData.files.forEach((file: any) => {
            healthMd += `| \\\`${file.file_path}\\\` | ${file.complexity_score} | ${file.test_score}% | ${file.churn_score} | **${file.total_score}** |\n`;
          });
        }
      } else {
        healthMd += `*Technical debt metrics are currently empty. Index your codebase first to parse structural telemetry.*`;
      }

      // 7. Zip everything
      const zip = new AdmZip();
      zip.addFile("README.md", Buffer.from(readmeMd, "utf8"));
      zip.addFile("architecture.md", Buffer.from(architectureMd, "utf8"));
      zip.addFile("architecture.html", Buffer.from(architectureHtml, "utf8"));
      zip.addFile("tour.md", Buffer.from(tourMd, "utf8"));
      zip.addFile("health.md", Buffer.from(healthMd, "utf8"));

      const buffer = zip.toBuffer();
      
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="${repo.fullName.replace("/", "_")}-docs.zip"`);
      res.send(buffer);
      return;
    } catch (err) {
      next(err);
    }
  }
);
