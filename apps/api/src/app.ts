import express, { type Express } from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import morgan from "morgan";
import cookieParser from "cookie-parser";

import { errorHandler } from "./middleware/errorHandler.js";
import { notFoundHandler } from "./middleware/notFoundHandler.js";
import { rateLimiter } from "./middleware/rateLimiter.js";

import { healthRouter } from "./routes/health.js";
import { authRouter } from "./routes/auth.js";
import { repoRouter } from "./routes/repositories.js";
import { queryRouter } from "./routes/query.js";
import { slackRouter } from "./routes/slack.js";

const app: Express = express();

// ─── Security ─────────────────────────────────────────────────
app.use(helmet());

app.use(cors({
  origin: process.env["APP_URL"] || "http://localhost:3000",
  credentials: true,
}));

// ─── Performance ──────────────────────────────────────────────
app.use(compression());

// ─── Parsing ──────────────────────────────────────────────────
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// ─── Logging ──────────────────────────────────────────────────
if (process.env["NODE_ENV"] !== "test") {
  app.use(morgan("combined"));
}

// ─── Rate limiting ────────────────────────────────────────────
app.use("/api/", rateLimiter);

// ─── Routes ───────────────────────────────────────────────────
app.use("/health", healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/repos", repoRouter);
app.use("/api/query", queryRouter);
app.use("/api/slack", slackRouter);

// More routes added in Phase 7+

// ─── Error handling ───────────────────────────────────────────
app.use(notFoundHandler);
app.use(errorHandler);

export default app;