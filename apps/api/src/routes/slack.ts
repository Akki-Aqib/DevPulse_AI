import { Router, type Request, type Response, type NextFunction } from "express";
import axios from "axios";
import { db } from "../lib/db.js";
import { querySessions, queryMessages, repositories } from "../db/schema.js";
import { eq } from "drizzle-orm";
import { logger } from "../lib/logger.js";

const AI_SERVICE_URL = process.env["AI_SERVICE_URL"] ?? "http://localhost:8000";

export const slackRouter: Router = Router();

// ─── POST /api/slack/events ────────────────────────────────────
slackRouter.post(
  "/events",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { type, challenge, event } = req.body as {
        type: string;
        challenge?: string;
        event?: {
          type: string;
          text: string;
          user: string;
          channel: string;
          bot_id?: string;
        };
      };

      // 1. Handle URL Verification Challenge
      if (type === "url_verification" && challenge) {
        res.status(200).send(challenge);
        return;
      }

      // 2. Ignore bot messages to prevent infinite loops
      if (event?.bot_id) {
        res.status(200).json({ success: true });
        return;
      }

      // 3. Process Bot Mentions (app_mention) or Direct Messages (message)
      if (
        event &&
        (event.type === "app_mention" || (event.type === "message" && event.channel.startsWith("D")))
      ) {
        const question = event.text.replace(/<@U[A-Z0-9]+>/g, "").trim(); // Strip user mention
        const channelId = event.channel;

        // Execute processing asynchronously so we can respond to Slack within 3 seconds
        void (async () => {
          try {
            // Find a repository to query (default to the first connected repo, or mock)
            const [firstRepo] = await db
              .select()
              .from(repositories)
              .limit(1);

            if (!firstRepo) {
              await postToSlack(channelId, "No repository is connected to DevPulse AI. Please connect a repository first.");
              return;
            }

            // Call FastAPI AI service directly (non-streaming)
            const aiResponse = await axios.post(
              `${AI_SERVICE_URL}/query/`,
              {
                question,
                repo_id: firstRepo.id,
                stream: false,
              },
              { timeout: 30_000 }
            );

            const answer = aiResponse.data?.answer || "Sorry, I couldn't formulate a response.";
            const sources = aiResponse.data?.sources || [];

            // Build formatted Slack message with sources markdown citations
            let slackMessage = `*DevPulse AI* response to: "${question}"\n\n${answer}`;
            if (sources.length > 0) {
              slackMessage += `\n\n*Sources considered:*`;
              sources.slice(0, 3).forEach((src: any) => {
                slackMessage += `\n- \`${src.file}\` (${src.lines})`;
              });
            }

            await postToSlack(channelId, slackMessage);
          } catch (err: any) {
            logger.error("Slack RAG pipeline processing failed:", err);
            await postToSlack(channelId, "An error occurred while compiling your code intelligence context.");
          }
        })();
      }

      res.status(200).json({ success: true });
      return;
    } catch (err) {
      next(err);
    }
  }
);

// Helper to post messages back to Slack using bot token
async function postToSlack(channel: string, text: string): Promise<void> {
  const token = process.env["SLACK_BOT_TOKEN"];
  if (!token) {
    logger.warn("SLACK_BOT_TOKEN is missing. Unable to send message to Slack channel:", channel);
    return;
  }
  try {
    await axios.post(
      "https://slack.com/api/chat.postMessage",
      { channel, text },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json; charset=utf-8",
        },
      }
    );
  } catch (err) {
    logger.error("Failed to post message to Slack API:", err);
  }
}
