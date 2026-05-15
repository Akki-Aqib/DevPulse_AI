import axios from "axios";
import { logger } from "../lib/logger.js";

const GITHUB_TOKEN_URL  = "https://github.com/login/oauth/access_token";
const GITHUB_API_BASE   = "https://api.github.com";

export interface GitHubUser {
  id:         number;
  login:      string;
  email:      string | null;
  avatar_url: string;
  name:       string | null;
}

export interface GitHubTokenResponse {
  access_token: string;
  token_type:   string;
  scope:        string;
}

export async function exchangeCodeForToken(code: string): Promise<string> {
  const response = await axios.post<GitHubTokenResponse>(
    GITHUB_TOKEN_URL,
    {
      client_id:     process.env["GITHUB_CLIENT_ID"],
      client_secret: process.env["GITHUB_CLIENT_SECRET"],
      code,
    },
    {
      headers: { Accept: "application/json" },
      timeout: 10_000,
    }
  );

  const { access_token } = response.data;
  if (!access_token) {
    throw new Error("GitHub did not return an access token");
  }

  logger.info("GitHub token exchanged successfully");
  return access_token;
}

export async function getGitHubUser(accessToken: string): Promise<GitHubUser> {
  const response = await axios.get<GitHubUser>(`${GITHUB_API_BASE}/user`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    timeout: 10_000,
  });

  return response.data;
}

export async function getUserEmails(accessToken: string): Promise<string | null> {
  try {
    const response = await axios.get<Array<{ email: string; primary: boolean; verified: boolean }>>(
      `${GITHUB_API_BASE}/user/emails`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/vnd.github+json",
        },
        timeout: 10_000,
      }
    );
    const primary = response.data.find((e) => e.primary && e.verified);
    return primary?.email ?? null;
  } catch {
    return null;
  }
}