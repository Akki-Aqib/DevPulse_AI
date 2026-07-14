import { Queue, type JobsOptions } from "bullmq";
import { redis } from "./redis.js";
import { logger } from "./logger.js";

// ─── Queue instance ───────────────────────────────────────────
export const repoIndexingQueue = new Queue("repo-indexing", {
  connection: redis.duplicate({ maxRetriesPerRequest: null }),
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 5_000,
    },
    removeOnComplete: { count: 200 },
    removeOnFail: { count: 100 },
  },
});

repoIndexingQueue.on("error", (err) => {
  logger.error("Queue error:", err);
});

// ─── Helper to enqueue indexing jobs ──────────────────────────
export type IndexJobType = "full_index" | "delta_index";

interface IndexJobPayload {
  repositoryId: string;
  jobType: IndexJobType;
}

export async function addIndexingJob(
  repositoryId: string,
  jobType: IndexJobType,
  priority?: number,
): Promise<string> {
  const payload: IndexJobPayload = { repositoryId, jobType };

  const opts: JobsOptions = {};
  if (priority !== undefined) {
    opts.priority = priority;
  }

  const job = await repoIndexingQueue.add(
    `index:${repositoryId}:${jobType}`,
    payload,
    opts,
  );

  logger.info(`Indexing job queued: ${job.id} for repo ${repositoryId} (${jobType})`);
  return job.id ?? repositoryId;
}

// ─── Queue for PR Reviews ─────────────────────────────────────
export const prReviewQueue = new Queue("pr-review", {
  connection: redis.duplicate({ maxRetriesPerRequest: null }),
  defaultJobOptions: {
    attempts: 2,
    backoff: {
      type: "exponential",
      delay: 5_000,
    },
    removeOnComplete: { count: 200 },
    removeOnFail: { count: 100 },
  },
});

prReviewQueue.on("error", (err) => {
  logger.error("PR Review Queue error:", err);
});

interface PRReviewJobPayload {
  repositoryId: string;
  prNumber: number;
  userId: string;
}

export async function addPRReviewJob(
  repositoryId: string,
  prNumber: number,
  userId: string,
): Promise<string> {
  const payload: PRReviewJobPayload = { repositoryId, prNumber, userId };
  const job = await prReviewQueue.add(
    `review:${repositoryId}:pr-${prNumber}`,
    payload,
  );
  logger.info(`PR review job queued: ${job.id} for repo ${repositoryId} (PR: ${prNumber})`);
  return job.id ?? repositoryId;
}
