import jwt, { Secret, SignOptions } from "jsonwebtoken";
import { createHash, randomBytes } from "crypto";
import type { User } from "../db/schema.js";

const ACCESS_SECRET: Secret =
  process.env["JWT_SECRET"] || "devpulse_secret";

const ACCESS_EXPIRY: NonNullable<SignOptions["expiresIn"]> = (
  process.env["JWT_EXPIRES_IN"] || "15m"
) as NonNullable<SignOptions["expiresIn"]>;

const REFRESH_EXPIRY =
  process.env["JWT_REFRESH_EXPIRES_IN"] || "7d";

export interface JwtPayload {
  sub: string;
  username: string;
  iat?: number;
  exp?: number;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  refreshTokenHash: string;
  refreshTokenExpiry: Date;
}

export function signAccessToken(
  user: Pick<User, "id" | "username">
): string {
  const payload: JwtPayload = {
    sub: user.id,
    username: user.username,
  };

  const options: SignOptions = {
    expiresIn: ACCESS_EXPIRY,
    algorithm: "HS256",
  };

  return jwt.sign(payload, ACCESS_SECRET, options);

}

export function verifyAccessToken(
  token: string
): JwtPayload {
  return jwt.verify(
    token,
    ACCESS_SECRET
  ) as JwtPayload;
}

export function generateTokenPair(
  user: Pick<User, "id" | "username">
): TokenPair {
  const accessToken = signAccessToken(user);

  const refreshToken =
    randomBytes(48).toString("hex");

  const refreshTokenHash = createHash("sha256")
    .update(refreshToken)
    .digest("hex");

  const days = parseInt(
    REFRESH_EXPIRY.replace("d", ""),
    10
  );

  const refreshTokenExpiry = new Date(
    Date.now() + days * 24 * 60 * 60 * 1000
  );

  return {
    accessToken,
    refreshToken,
    refreshTokenHash,
    refreshTokenExpiry,
  };
}

export function hashToken(token: string): string {
  return createHash("sha256")
    .update(token)
    .digest("hex");
}