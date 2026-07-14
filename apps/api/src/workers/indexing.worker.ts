import { Worker, type Job } from "bullmq";
import { eq } from "drizzle-orm";
import axios from "axios";

import { redis } from "../lib/redis.js";
import { db } from "../lib/db.js";
import { repositories, indexJobs, users } from "../db/schema.js";
import { logger } from "../lib/logger.js";
import { decrypt } from "../lib/crypto.js";
import {
  getRepoTree,
  getFileContent,
  getLatestCommitSha,
  detectChangedFiles,
  getCompareCommits,
  type GitHubTreeItem,
} from "../services/github-repo.service.js";

// ─── Constants ────────────────────────────────────────────────

const SUPPORTED_EXTENSIONS = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".py", ".go", ".rs",
  ".java", ".cpp", ".c", ".cs", ".rb", ".php", ".md",
]);

const SKIP_PATTERNS = [
  "node_modules/", "dist/", ".next/", "vendor/", "__pycache__/",
  ".git/", "build/", "coverage/", ".turbo/", ".cache/",
];

const SKIP_FILE_PATTERNS = [
  ".lock", ".min.js", ".min.css", ".map", ".d.ts",
  "package-lock.json", "yarn.lock", "pnpm-lock.yaml",
];

const AI_SERVICE_URL = process.env["AI_SERVICE_URL"] ?? "http://localhost:8000";
const BATCH_SIZE = 10;

// ─── Helpers ──────────────────────────────────────────────────

function shouldProcess(filePath: string): boolean {
  // Check skip directories
  for (const pattern of SKIP_PATTERNS) {
    if (filePath.includes(pattern)) return false;
  }

  // Check skip file patterns
  for (const pattern of SKIP_FILE_PATTERNS) {
    if (filePath.endsWith(pattern)) return false;
  }

  // Check supported extension
  const lastDot = filePath.lastIndexOf(".");
  if (lastDot === -1) return false;
  const ext = filePath.slice(lastDot);
  return SUPPORTED_EXTENSIONS.has(ext);
}

function getLanguageFromPath(filePath: string): string {
  const ext = filePath.slice(filePath.lastIndexOf("."));
  const langMap: Record<string, string> = {
    ".ts": "typescript", ".tsx": "typescript",
    ".js": "javascript", ".jsx": "javascript",
    ".py": "python", ".go": "go", ".rs": "rust",
    ".java": "java", ".cpp": "cpp", ".c": "c",
    ".cs": "csharp", ".rb": "ruby", ".php": "php",
    ".md": "markdown",
  };
  return langMap[ext] ?? "plaintext";
}

async function getUserTokenForRepo(repositoryId: string): Promise<{ token: string; repo: typeof repositories.$inferSelect }> {
  const [repoRow] = await db
    .select()
    .from(repositories)
    .where(eq(repositories.id, repositoryId))
    .limit(1);

  if (!repoRow) throw new Error(`Repository ${repositoryId} not found`);

  const [user] = await db
    .select({ githubTokenEncrypted: users.githubTokenEncrypted })
    .from(users)
    .where(eq(users.id, repoRow.userId))
    .limit(1);

  if (!user) throw new Error(`User for repo ${repositoryId} not found`);

  return { token: decrypt(user.githubTokenEncrypted), repo: repoRow };
}

async function updateJobProgress(
  repositoryId: string,
  jobId: string,
  progress: number,
  processedItems: number,
  totalItems: number,
): Promise<void> {
  await db
    .update(indexJobs)
    .set({ progress, processedItems, totalItems })
    .where(eq(indexJobs.id, jobId));

  // Publish progress via Redis for real-time updates
  await redis.publish(
    `indexing:${repositoryId}`,
    JSON.stringify({ progress, processedItems, totalItems }),
  );
}

async function indexFileBatch(
  files: Array<{ path: string; content: string; language: string }>,
  repoId: string,
  commitSha: string,
): Promise<number> {
  let totalChunks = 0;

  for (const file of files) {
    try {
      const response = await axios.post<{ chunks_processed: number }>(
        `${AI_SERVICE_URL}/index/`,
        {
          file_path: file.path,
          content: file.content,
          language: file.language,
          repo_id: repoId,
          commit_sha: commitSha,
        },
        { timeout: 120_000 },
      );
      totalChunks += response.data.chunks_processed;
    } catch (err) {
      logger.error(`Failed to index file ${file.path}:`, err);
    }
  }

  return totalChunks;
}

// ─── Full index processor ─────────────────────────────────────

async function processFullIndex(
  repositoryId: string,
  dbJobId: string,
): Promise<{ totalChunks: number; totalFiles: number }> {
  const { token, repo } = await getUserTokenForRepo(repositoryId);
  const [owner, repoName] = repo.fullName.split("/");
  if (!owner || !repoName) throw new Error("Invalid repo fullName");

  // Get latest commit SHA
  const commitSha = await getLatestCommitSha(owner, repoName, repo.defaultBranch, token);

  // Fetch full tree
  const tree = await getRepoTree(owner, repoName, commitSha, token);

  // Filter to processable files
  const processableFiles = tree.filter((item: GitHubTreeItem) => shouldProcess(item.path));
  const totalFiles = processableFiles.length;

  logger.info(`Full index: ${totalFiles} files to process for ${repo.fullName}`);

  await updateJobProgress(repositoryId, dbJobId, 0, 0, totalFiles);

  let totalChunks = 0;
  let processed = 0;

  // Process in batches
  for (let i = 0; i < processableFiles.length; i += BATCH_SIZE) {
    const batch = processableFiles.slice(i, i + BATCH_SIZE);

    // Fetch file contents in parallel
    const fileContents = await Promise.allSettled(
      batch.map(async (item: GitHubTreeItem) => {
        const content = await getFileContent(owner, repoName, item.path, token, commitSha);
        return {
          path: item.path,
          content,
          language: getLanguageFromPath(item.path),
        };
      }),
    );

    const successfulFiles = fileContents
      .filter((r): r is PromiseFulfilledResult<{ path: string; content: string; language: string }> =>
        r.status === "fulfilled",
      )
      .map((r) => r.value);

    // Index the batch
    const chunks = await indexFileBatch(successfulFiles, repositoryId, commitSha);
    totalChunks += chunks;
    processed += batch.length;

    const progress = Math.round((processed / totalFiles) * 100);
    await updateJobProgress(repositoryId, dbJobId, progress, processed, totalFiles);
  }

  // Generate and save architecture diagram
  let diagram: string | null = null;
  try {
    logger.info(`Generating architecture diagram for repo ${repositoryId}...`);
    const resp = await axios.get(`${AI_SERVICE_URL}/graph/${repositoryId}/mermaid`, {
      timeout: 60_000,
    });
    diagram = resp.data;
  } catch (err) {
    logger.error(`Failed to generate diagram during full index for repo ${repositoryId}:`, err);
  }

  // Update repository record
  await db
    .update(repositories)
    .set({
      lastIndexedSha: commitSha,
      totalChunks,
      totalFiles,
      indexStatus: "indexed",
      lastIndexedAt: new Date(),
      updatedAt: new Date(),
      ...(diagram ? { diagram } : {}),
    })
    .where(eq(repositories.id, repositoryId));

  return { totalChunks, totalFiles };
}

// ─── Delta index processor ────────────────────────────────────

async function processDeltaIndex(
  repositoryId: string,
  dbJobId: string,
): Promise<{ totalChunks: number; totalFiles: number }> {
  const { token, repo } = await getUserTokenForRepo(repositoryId);
  const [owner, repoName] = repo.fullName.split("/");
  if (!owner || !repoName) throw new Error("Invalid repo fullName");

  if (!repo.lastIndexedSha) {
    logger.info(`No previous SHA for ${repo.fullName}, falling back to full index`);
    return processFullIndex(repositoryId, dbJobId);
  }

  const latestSha = await getLatestCommitSha(owner, repoName, repo.defaultBranch, token);

  if (latestSha === repo.lastIndexedSha) {
    logger.info(`No changes detected for ${repo.fullName}`);
    return { totalChunks: repo.totalChunks, totalFiles: repo.totalFiles };
  }

  const changedFiles = await detectChangedFiles(
    owner, repoName, repo.lastIndexedSha, latestSha, token,
  );

  const processableChanges = changedFiles.filter((f) => shouldProcess(f.filename));
  const totalFiles = processableChanges.length;

  logger.info(`Delta index: ${totalFiles} changed files for ${repo.fullName}`);
  await updateJobProgress(repositoryId, dbJobId, 0, 0, totalFiles);

  let totalChunks = 0;
  let processed = 0;

  for (let i = 0; i < processableChanges.length; i += BATCH_SIZE) {
    const batch = processableChanges.slice(i, i + BATCH_SIZE);

    const fileContents = await Promise.allSettled(
      batch
        .filter((f) => f.status !== "removed")
        .map(async (f) => {
          const content = await getFileContent(owner, repoName, f.filename, token, latestSha);
          return {
            path: f.filename,
            content,
            language: getLanguageFromPath(f.filename),
          };
        }),
    );

    const successfulFiles = fileContents
      .filter((r): r is PromiseFulfilledResult<{ path: string; content: string; language: string }> =>
        r.status === "fulfilled",
      )
      .map((r) => r.value);

    const chunks = await indexFileBatch(successfulFiles, repositoryId, latestSha);
    totalChunks += chunks;
    processed += batch.length;

    const progress = Math.round((processed / totalFiles) * 100);
    await updateJobProgress(repositoryId, dbJobId, progress, processed, totalFiles);
  }

  // Fetch and summarize delta commits
  let commitSummary: string | null = null;
  try {
    const commitMessages = await getCompareCommits(owner, repoName, repo.lastIndexedSha, latestSha, token);
    if (commitMessages && commitMessages.length > 0) {
      logger.info(`Fetched ${commitMessages.length} commit messages, generating summary...`);
      const summaryResp = await axios.post<{ summary: string }>(`${AI_SERVICE_URL}/query/summarize-commits`, {
        commits: commitMessages,
        repo_id: repositoryId,
      }, { timeout: 25_000 });
      commitSummary = summaryResp.data.summary;
    }
  } catch (err) {
    logger.error(`Failed to generate commit summaries for repo ${repositoryId}:`, err);
  }

  await db
    .update(repositories)
    .set({
      lastIndexedSha: latestSha,
      totalChunks: repo.totalChunks + totalChunks,
      totalFiles: repo.totalFiles + totalFiles,
      indexStatus: "indexed",
      lastIndexedAt: new Date(),
      updatedAt: new Date(),
      ...(commitSummary ? { lastCommitSummary: commitSummary } : {}),
    })
    .where(eq(repositories.id, repositoryId));

  return { totalChunks, totalFiles };
}

// ─── Worker ───────────────────────────────────────────────────

interface IndexJobPayload {
  repositoryId: string;
  jobType: "full_index" | "delta_index";
}

const worker = new Worker<IndexJobPayload>(
  "repo-indexing",
  async (job: Job<IndexJobPayload>) => {
    const { repositoryId, jobType } = job.data;
    logger.info(`Starting ${jobType} for repo ${repositoryId} (job: ${job.id})`);

    // Find the DB job record
    const [dbJob] = await db
      .select()
      .from(indexJobs)
      .where(eq(indexJobs.repositoryId, repositoryId))
      .limit(1);

    const dbJobId = dbJob?.id ?? repositoryId;

    // Update job + repo status to processing
    await db
      .update(indexJobs)
      .set({ status: "processing", startedAt: new Date() })
      .where(eq(indexJobs.id, dbJobId));

    await db
      .update(repositories)
      .set({ indexStatus: "indexing", updatedAt: new Date() })
      .where(eq(repositories.id, repositoryId));

    try {
      const result = jobType === "delta_index"
        ? await processDeltaIndex(repositoryId, dbJobId)
        : await processFullIndex(repositoryId, dbJobId);

      // Mark job as completed
      await db
        .update(indexJobs)
        .set({
          status: "completed",
          progress: 100,
          completedAt: new Date(),
          metadata: JSON.stringify(result),
        })
        .where(eq(indexJobs.id, dbJobId));

      // Publish completion event
      await redis.publish(
        `indexing:${repositoryId}`,
        JSON.stringify({ status: "completed", ...result }),
      );

      logger.info(`Indexing complete for repo ${repositoryId}: ${result.totalChunks} chunks from ${result.totalFiles} files`);
      return result;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Unknown error";
      logger.error(`Indexing failed for repo ${repositoryId}:`, err);

      await db
        .update(indexJobs)
        .set({
          status: "failed",
          errorMessage: errMsg,
          completedAt: new Date(),
        })
        .where(eq(indexJobs.id, dbJobId));

      await db
        .update(repositories)
        .set({ indexStatus: "failed", updatedAt: new Date() })
        .where(eq(repositories.id, repositoryId));

      await redis.publish(
        `indexing:${repositoryId}`,
        JSON.stringify({ status: "failed", error: errMsg }),
      );

      throw err;
    }
  },
  {
    connection: redis.duplicate({ maxRetriesPerRequest: null }),
    concurrency: 3,
    limiter: { max: 5, duration: 60_000 },
  },
);

worker.on("completed", (job) => {
  logger.info(`Worker job completed: ${job.id}`);
});

worker.on("failed", (job, err) => {
  logger.error(`Worker job failed: ${job?.id}`, err);
});

worker.on("error", (err) => {
  logger.error("Worker error:", err);
});

export { worker };
