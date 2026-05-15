import { eq, and, gt } from "drizzle-orm";
import { db } from "../lib/db.js";
import { users, refreshTokens } from "../db/schema.js";
import { encrypt, decrypt } from "../lib/crypto.js";
import { generateTokenPair, hashToken } from "./jwt.service.js";
import { exchangeCodeForToken, getGitHubUser, getUserEmails } from "./github.service.js";
import { logger } from "../lib/logger.js";
import type { User } from "../db/schema.js";
import type { TokenPair } from "./jwt.service.js";

export interface AuthResult {
  user:      User;
  tokens:    TokenPair;
  isNewUser: boolean;
}

export async function handleGitHubCallback(
  code: string,
  userAgent?: string,
  ipAddress?: string,
): Promise<AuthResult> {

  // 1. Exchange code for GitHub token
  const githubToken = await exchangeCodeForToken(code);

  // 2. Fetch GitHub user profile + primary email
  const [githubUser, primaryEmail] = await Promise.all([
    getGitHubUser(githubToken),
    getUserEmails(githubToken),
  ]);

  // 3. Encrypt GitHub token for storage
  const encryptedToken = encrypt(githubToken);

  // 4. Upsert user — create if new, update token if existing
  const [user] = await db
    .insert(users)
    .values({
      githubId:             String(githubUser.id),
      username:             githubUser.login,
      email:                primaryEmail ?? githubUser.email,
      avatarUrl:            githubUser.avatar_url,
      githubTokenEncrypted: encryptedToken,
    })
    .onConflictDoUpdate({
      target: users.githubId,
      set: {
        username:             githubUser.login,
        avatarUrl:            githubUser.avatar_url,
        githubTokenEncrypted: encryptedToken,
        updatedAt:            new Date(),
      },
    })
    .returning();

  if (!user) throw new Error("Failed to upsert user");

  const isNewUser = user.createdAt.getTime() === user.updatedAt.getTime();

  // 5. Generate token pair
  const tokens = generateTokenPair({ id: user.id, username: user.username });

  // 6. Persist refresh token hash (never the raw token)
  await db.insert(refreshTokens).values({
    userId:    user.id,
    tokenHash: tokens.refreshTokenHash,
    expiresAt: tokens.refreshTokenExpiry,
    userAgent: userAgent ?? null,
    ipAddress: ipAddress ?? null,
  });

  logger.info("auth_callback_success", { userId: user.id, isNewUser });
  return { user, tokens, isNewUser };
}

export async function refreshAccessToken(
  rawRefreshToken: string,
  userAgent?: string,
  ipAddress?: string,
): Promise<TokenPair> {
  const tokenHash = hashToken(rawRefreshToken);
  const now = new Date();

  // 1. Find valid, non-revoked token
  const [storedToken] = await db
    .select()
    .from(refreshTokens)
    .where(
      and(
        eq(refreshTokens.tokenHash, tokenHash),
        eq(refreshTokens.revoked, false),
        gt(refreshTokens.expiresAt, now),
      )
    )
    .limit(1);

  if (!storedToken) {
    throw new Error("Invalid or expired refresh token");
  }

  // 2. Fetch user
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, storedToken.userId))
    .limit(1);

  if (!user) throw new Error("User not found");

  // 3. Rotate — revoke old token, issue new pair
  const newTokens = generateTokenPair({ id: user.id, username: user.username });

  await db.transaction(async (tx) => {
    // Revoke old refresh token (rotation — prevents token replay attacks)
    await tx
      .update(refreshTokens)
      .set({ revoked: true })
      .where(eq(refreshTokens.id, storedToken.id));

    // Insert new refresh token
    await tx.insert(refreshTokens).values({
      userId:    user.id,
      tokenHash: newTokens.refreshTokenHash,
      expiresAt: newTokens.refreshTokenExpiry,
      userAgent: userAgent ?? null,
      ipAddress: ipAddress ?? null,
    });
  });

  logger.info("token_refreshed", { userId: user.id });
  return newTokens;
}

export async function revokeRefreshToken(rawRefreshToken: string): Promise<void> {
  const tokenHash = hashToken(rawRefreshToken);
  await db
    .update(refreshTokens)
    .set({ revoked: true })
    .where(eq(refreshTokens.tokenHash, tokenHash));
}

export async function getUserById(userId: string): Promise<User | null> {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return user ?? null;
}