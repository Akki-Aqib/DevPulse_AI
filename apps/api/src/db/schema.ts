import {
  pgTable, uuid, text, varchar, boolean,
  integer, timestamp, pgEnum, index, uniqueIndex, jsonb, real,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { sql } from "drizzle-orm";

export const messageRoleEnum = pgEnum("message_role", ["user", "assistant"]);

// ─── Enums ────────────────────────────────────────────────────
export const indexStatusEnum = pgEnum("index_status", [
  "pending", "indexing", "indexed", "failed", "stale",
]);

export const jobTypeEnum = pgEnum("job_type", [
  "full_index", "delta_index", "reindex",
]);

export const jobStatusEnum = pgEnum("job_status", [
  "queued", "processing", "completed", "failed", "cancelled",
]);

// ─── Users ────────────────────────────────────────────────────
export const users = pgTable("users", {
  id:                   uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  githubId:             varchar("github_id", { length: 50 }).notNull().unique(),
  username:             varchar("username", { length: 100 }).notNull(),
  email:                varchar("email", { length: 255 }),
  avatarUrl:            text("avatar_url"),
  githubTokenEncrypted: text("github_token_encrypted").notNull(),
  createdAt:            timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt:            timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  githubIdIdx: uniqueIndex("users_github_id_idx").on(t.githubId),
}));

// ─── Refresh tokens ───────────────────────────────────────────
export const refreshTokens = pgTable("refresh_tokens", {
  id:        uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId:    uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revoked:   boolean("revoked").notNull().default(false),
  userAgent: text("user_agent"),
  ipAddress: varchar("ip_address", { length: 45 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  userIdIdx:    index("refresh_tokens_user_id_idx").on(t.userId),
  tokenHashIdx: uniqueIndex("refresh_tokens_token_hash_idx").on(t.tokenHash),
}));

// ─── Repositories ─────────────────────────────────────────────
export const repositories = pgTable("repositories", {
  id:               uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId:           uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  githubRepoId:     varchar("github_repo_id", { length: 50 }).notNull(),
  fullName:         varchar("full_name", { length: 255 }).notNull(),
  description:      text("description"),
  defaultBranch:    varchar("default_branch", { length: 100 }).notNull().default("main"),
  isPrivate:        boolean("is_private").notNull().default(false),
  language:         varchar("language", { length: 50 }),
  lastIndexedSha:   varchar("last_indexed_sha", { length: 40 }),
  indexStatus:      indexStatusEnum("index_status").notNull().default("pending"),
  totalChunks:      integer("total_chunks").notNull().default(0),
  totalFiles:       integer("total_files").notNull().default(0),
  lastIndexedAt:    timestamp("last_indexed_at", { withTimezone: true }),
  diagram:          text("diagram"),
  lastCommitSummary: text("last_commit_summary"),
  createdAt:        timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt:        timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  userIdIdx:      index("repositories_user_id_idx").on(t.userId),
  fullNameIdx:    index("repositories_full_name_idx").on(t.fullName),
  uniqueUserRepo: uniqueIndex("repositories_user_repo_idx").on(t.userId, t.githubRepoId),
}));

// ─── Index jobs ───────────────────────────────────────────────
export const indexJobs = pgTable("index_jobs", {
  id:             uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  repositoryId:   uuid("repository_id").notNull().references(() => repositories.id, { onDelete: "cascade" }),
  status:         jobStatusEnum("status").notNull().default("queued"),
  jobType:        jobTypeEnum("job_type").notNull().default("full_index"),
  progress:       integer("progress").notNull().default(0),
  totalItems:     integer("total_items"),
  processedItems: integer("processed_items").notNull().default(0),
  errorMessage:   text("error_message"),
  metadata:       text("metadata"),
  startedAt:      timestamp("started_at", { withTimezone: true }),
  completedAt:    timestamp("completed_at", { withTimezone: true }),
  createdAt:      timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  repoIdIdx:  index("index_jobs_repo_id_idx").on(t.repositoryId),
  statusIdx:  index("index_jobs_status_idx").on(t.status),
}));

// ─── Query sessions ───────────────────────────────────────────
export const querySessions = pgTable("query_sessions", {
  id:           uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId:       uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  repositoryId: uuid("repository_id").notNull().references(() => repositories.id, { onDelete: "cascade" }),
  title:        varchar("title", { length: 255 }).notNull().default("New session"),
  createdAt:    timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt:    timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  userIdIdx: index("query_sessions_user_id_idx").on(t.userId),
  repoIdIdx: index("query_sessions_repo_id_idx").on(t.repositoryId),
}));

// ─── Query messages ───────────────────────────────────────────
export const queryMessages = pgTable("query_messages", {
  id:         uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId:  uuid("session_id").notNull().references(() => querySessions.id, { onDelete: "cascade" }),
  role:       messageRoleEnum("role").notNull(),
  content:    text("content").notNull(),
  sources:    text("sources"),
  tokensUsed: integer("tokens_used").notNull().default(0),
  promptTokens: integer("prompt_tokens").notNull().default(0),
  completionTokens: integer("completion_tokens").notNull().default(0),
  model:      varchar("model", { length: 50 }),
  costUsd:    real("cost_usd").notNull().default(0),
  latencyMs:  integer("latency_ms").notNull().default(0),
  createdAt:  timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  sessionIdIdx: index("query_messages_session_id_idx").on(t.sessionId),
}));

// ─── Relations ────────────────────────────────────────────────
export const usersRelations = relations(users, ({ many }) => ({
  refreshTokens:  many(refreshTokens),
  repositories:   many(repositories),
  querySessions:  many(querySessions),
}));

export const repositoriesRelations = relations(repositories, ({ one, many }) => ({
  user:          one(users, { fields: [repositories.userId], references: [users.id] }),
  indexJobs:     many(indexJobs),
  querySessions: many(querySessions),
}));

export const refreshTokensRelations = relations(refreshTokens, ({ one }) => ({
  user: one(users, { fields: [refreshTokens.userId], references: [users.id] }),
}));

export const querySessionsRelations = relations(querySessions, ({ one, many }) => ({
  user:     one(users, { fields: [querySessions.userId], references: [users.id] }),
  repo:     one(repositories, { fields: [querySessions.repositoryId], references: [repositories.id] }),
  messages: many(queryMessages),
}));

export const queryMessagesRelations = relations(queryMessages, ({ one }) => ({
  session: one(querySessions, { fields: [queryMessages.sessionId], references: [querySessions.id] }),
}));

// ─── Type exports ─────────────────────────────────────────────
export type User          = typeof users.$inferSelect;
export type NewUser       = typeof users.$inferInsert;
export type Repository    = typeof repositories.$inferSelect;
export type NewRepository = typeof repositories.$inferInsert;
export type IndexJob      = typeof indexJobs.$inferSelect;
export type RefreshToken  = typeof refreshTokens.$inferSelect;
export type QuerySession  = typeof querySessions.$inferSelect;
export type QueryMessage  = typeof queryMessages.$inferSelect;