import axios, { type AxiosError, type AxiosRequestConfig } from "axios";
import { logger } from "../lib/logger.js";

const GITHUB_API = "https://api.github.com";
const API_VERSION = "2022-11-28";

// ─── Types ────────────────────────────────────────────────────

export interface GitHubRepo {
  id: number;
  full_name: string;
  name: string;
  description: string | null;
  private: boolean;
  language: string | null;
  default_branch: string;
  stargazers_count: number;
  updated_at: string;
  owner: { login: string; avatar_url: string };
}

export interface GitHubTreeItem {
  path: string;
  mode: string;
  type: "blob" | "tree";
  sha: string;
  size?: number;
}

export interface GitHubCompareFile {
  sha: string;
  filename: string;
  status: "added" | "removed" | "modified" | "renamed";
  additions: number;
  deletions: number;
}

// ─── Helpers ──────────────────────────────────────────────────

function headers(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": API_VERSION,
  };
}

async function ghRequest<T>(
  url: string,
  token: string,
  config?: AxiosRequestConfig,
): Promise<T> {
  try {
    const resp = await axios.get<T>(url, {
      headers: headers(token),
      timeout: 30_000,
      ...config,
    });
    return resp.data;
  } catch (err) {
    const axErr = err as AxiosError;

    // Handle rate limiting
    if (axErr.response?.status === 403) {
      const retryAfter = axErr.response.headers["retry-after"];
      if (retryAfter) {
        const waitMs = parseInt(String(retryAfter), 10) * 1_000;
        logger.warn(`GitHub rate limited. Retrying after ${waitMs}ms`);
        await new Promise((r) => setTimeout(r, waitMs));
        return ghRequest<T>(url, token, config);
      }
    }

    // Handle secondary rate limit (abuse detection)
    if (axErr.response?.status === 429) {
      const retryAfter = axErr.response.headers["retry-after"] ?? "60";
      const waitMs = parseInt(String(retryAfter), 10) * 1_000;
      logger.warn(`GitHub secondary rate limit. Waiting ${waitMs}ms`);
      await new Promise((r) => setTimeout(r, waitMs));
      return ghRequest<T>(url, token, config);
    }

    if (axErr.response?.status === 404) {
      throw new Error(`GitHub resource not found: ${url}`);
    }

    throw err;
  }
}

// ─── Service functions ────────────────────────────────────────

/**
 * List all repositories the authenticated user has access to.
 * Paginates through all pages (100 per page).
 */
export async function listUserRepos(githubToken: string): Promise<GitHubRepo[]> {
  const allRepos: GitHubRepo[] = [];
  let page = 1;
  const perPage = 100;

  while (true) {
    const url = `${GITHUB_API}/user/repos?per_page=${perPage}&page=${page}&sort=updated&direction=desc&type=all`;
    const repos = await ghRequest<GitHubRepo[]>(url, githubToken);

    allRepos.push(...repos);

    if (repos.length < perPage) break;
    page++;

    // Safety limit — max 5000 repos
    if (allRepos.length >= 5_000) break;
  }

  logger.info(`Fetched ${allRepos.length} repos from GitHub`);
  return allRepos;
}

/**
 * Get the full recursive file tree for a repo at a given SHA.
 */
export async function getRepoTree(
  owner: string,
  repo: string,
  sha: string,
  token: string,
): Promise<GitHubTreeItem[]> {
  const url = `${GITHUB_API}/repos/${owner}/${repo}/git/trees/${sha}?recursive=1`;

  interface TreeResponse {
    sha: string;
    tree: GitHubTreeItem[];
    truncated: boolean;
  }

  const data = await ghRequest<TreeResponse>(url, token);

  if (data.truncated) {
    logger.warn(`Tree for ${owner}/${repo} was truncated (repo too large)`);
  }

  // Return only blobs (files), not tree entries (directories)
  return data.tree.filter((item) => item.type === "blob");
}

/**
 * Get raw file content from a repository.
 */
export async function getFileContent(
  owner: string,
  repo: string,
  path: string,
  token: string,
  ref?: string,
): Promise<string> {
  const url = `${GITHUB_API}/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}${ref ? `?ref=${ref}` : ""}`;

  interface ContentResponse {
    content: string;
    encoding: string;
    size: number;
  }

  const data = await ghRequest<ContentResponse>(url, token);

  if (data.encoding === "base64") {
    return Buffer.from(data.content, "base64").toString("utf-8");
  }

  return data.content;
}

/**
 * Detect changed files between two commits using the compare API.
 */
export async function detectChangedFiles(
  owner: string,
  repo: string,
  baseSha: string,
  headSha: string,
  token: string,
): Promise<GitHubCompareFile[]> {
  const url = `${GITHUB_API}/repos/${owner}/${repo}/compare/${baseSha}...${headSha}`;

  interface CompareResponse {
    files: GitHubCompareFile[];
    total_commits: number;
  }

  const data = await ghRequest<CompareResponse>(url, token);
  logger.info(`Detected ${data.files.length} changed files (${data.total_commits} commits)`);
  return data.files;
}

/**
 * Get the latest commit SHA for a branch.
 */
export async function getLatestCommitSha(
  owner: string,
  repo: string,
  branch: string,
  token: string,
): Promise<string> {
  const url = `${GITHUB_API}/repos/${owner}/${repo}/commits/${branch}`;

  interface CommitResponse {
    sha: string;
  }

  const data = await ghRequest<CommitResponse>(url, token);
  return data.sha;
}

/**
 * Search user's repos by name (for connect modal).
 */
export async function searchUserRepos(
  githubToken: string,
  query: string,
): Promise<GitHubRepo[]> {
  const allRepos = await listUserRepos(githubToken);
  const q = query.toLowerCase();
  return allRepos.filter(
    (r) =>
      r.full_name.toLowerCase().includes(q) ||
      r.name.toLowerCase().includes(q),
  );
}

/**
 * Fetch a PR diff as raw text.
 */
export async function getPullRequestDiff(
  owner: string,
  repo: string,
  prNumber: number,
  token: string,
): Promise<string> {
  const url = `${GITHUB_API}/repos/${owner}/${repo}/pulls/${prNumber}`;
  const response = await axios.get<string>(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github.diff",
      "X-GitHub-Api-Version": API_VERSION,
    },
    timeout: 30_000,
  });
  return response.data;
}

/**
 * Submit structured review comments back to a GitHub PR.
 */
export async function submitPullRequestReview(
  owner: string,
  repo: string,
  prNumber: number,
  token: string,
  body: string,
  comments: Array<{ path: string; line: number; body: string }>,
): Promise<void> {
  const url = `${GITHUB_API}/repos/${owner}/${repo}/pulls/${prNumber}/reviews`;
  
  const formattedComments = comments.map(c => ({
    path: c.path,
    line: c.line,
    body: c.body,
    side: "RIGHT",
  }));

  await axios.post(
    url,
    {
      body,
      event: "COMMENT",
      comments: formattedComments,
    },
    {
      headers: headers(token),
      timeout: 30_000,
    },
  );
}

/**
 * Compare two commits and return commit messages.
 */
export async function getCompareCommits(
  owner: string,
  repo: string,
  base: string,
  head: string,
  token: string,
): Promise<string[]> {
  const url = `${GITHUB_API}/repos/${owner}/${repo}/compare/${base}...${head}`;
  const response = await axios.get<{ commits: Array<{ commit: { message: string } }> }>(url, {
    headers: headers(token),
    timeout: 20_000,
  });
  return (response.data.commits || []).map((c) => c.commit.message);
}
