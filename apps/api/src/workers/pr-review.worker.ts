import { Worker, type Job } from "bullmq";
import { eq } from "drizzle-orm";
import axios from "axios";

import { redis } from "../lib/redis.js";
import { db } from "../lib/db.js";
import { repositories, users } from "../db/schema.js";
import { logger } from "../lib/logger.js";
import { decrypt } from "../lib/crypto.js";
import {
  getPullRequestDiff,
  submitPullRequestReview,
} from "../services/github-repo.service.js";

const AI_SERVICE_URL = process.env["AI_SERVICE_URL"] ?? "http://localhost:8000";

interface PRReviewJobPayload {
  repositoryId: string;
  prNumber: number;
  userId: string;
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

const prReviewWorker = new Worker<PRReviewJobPayload>(
  "pr-review",
  async (job: Job<PRReviewJobPayload>) => {
    const { repositoryId, prNumber } = job.data;
    logger.info(`Starting PR Review for repo ${repositoryId}, PR #${prNumber} (job: ${job.id})`);

    try {
      const { token, repo } = await getUserTokenForRepo(repositoryId);
      const [owner, repoName] = repo.fullName.split("/");
      if (!owner || !repoName) throw new Error("Invalid repo fullName");

      logger.info(`Fetching diff for ${repo.fullName} PR #${prNumber}...`);
      const diffContent = await getPullRequestDiff(owner, repoName, prNumber, token);
      
      if (!diffContent.trim()) {
        logger.info(`Diff for PR #${prNumber} is empty`);
        return { count: 0 };
      }

      logger.info(`Requesting AI review for diff...`);
      const reviewResponse = await axios.post<Array<{ path: string; line: number; severity: string; comment: string }>>(
        `${AI_SERVICE_URL}/query/review-diff`,
        {
          diff_content: diffContent,
          repo_id: repositoryId,
        },
        { timeout: 90_000 }
      );

      const comments = reviewResponse.data;

      if (comments && comments.length > 0) {
        logger.info(`Submitting ${comments.length} review comments to GitHub PR #${prNumber}...`);
        
        const mappedComments = comments.map(c => ({
          path: c.path,
          line: Number(c.line),
          body: `**[DevPulse AI - ${c.severity.toUpperCase()}]**\n${c.comment}`,
        }));

        await submitPullRequestReview(
          owner,
          repoName,
          prNumber,
          token,
          "DevPulse AI Code Review completed. Code analyzed for bugs and structural issues.",
          mappedComments
        );
      } else {
        logger.info(`No review issues found for PR #${prNumber}`);
      }

      logger.info(`PR Review finished successfully for PR #${prNumber}`);
      return { count: comments ? comments.length : 0 };

    } catch (err) {
      logger.error(`PR Review failed for repo ${repositoryId} PR #${prNumber}:`, err);
      throw err;
    }
  },
  {
    connection: redis.duplicate({ maxRetriesPerRequest: null }),
    concurrency: 2,
  }
);

prReviewWorker.on("completed", (job) => {
  logger.info(`PR Review job completed: ${job.id}`);
});

prReviewWorker.on("failed", (job, err) => {
  logger.error(`PR Review job failed: ${job?.id}`, err);
});

export { prReviewWorker };
