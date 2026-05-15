import { NextRequest, NextResponse } from "next/server";
import { GITHUB_API, githubHeaders } from "../_github";

/** Flat file list entry (matches RepoFileItem used by the repo browser). */
interface TreeFileRow {
  name: string;
  path: string;
  type: "file" | "dir";
  size?: number;
  sha: string;
}

export async function GET(req: NextRequest) {
  const owner = req.nextUrl.searchParams.get("owner");
  const repo = req.nextUrl.searchParams.get("repo");
  const branch = req.nextUrl.searchParams.get("branch")?.trim() || "main";

  if (!owner?.trim() || !repo?.trim()) {
    return NextResponse.json(
      { success: false, data: [], error: "owner and repo are required" },
      { status: 400 },
    );
  }

  const token =
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "")?.trim() ||
    req.headers.get("x-github-token")?.trim() ||
    null;

  const url = `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`;

  const gh = await fetch(url, { headers: githubHeaders(token), next: { revalidate: 0 } });

  if (!gh.ok) {
    const errText = await gh.text().catch(() => "");
    return NextResponse.json(
      {
        success: false,
        data: [],
        error: `GitHub ${gh.status}: ${errText.slice(0, 200)}`,
      },
      { status: gh.status === 404 ? 404 : 502 },
    );
  }

  const payload = (await gh.json()) as {
    tree?: Array<{ path?: string; type?: string; size?: number; sha?: string }>;
    truncated?: boolean;
  };

  const rows: TreeFileRow[] = (payload.tree || [])
    .filter((item) => item.type === "blob" && item.path)
    .map((item) => {
      const p = item.path as string;
      const name = p.split("/").pop() || p;
      return {
        name,
        path: p,
        type: "file" as const,
        size: item.size,
        sha: item.sha || "",
      };
    })
    .sort((a, b) => a.path.localeCompare(b.path));

  return NextResponse.json({
    success: true,
    data: rows,
    meta: { truncated: Boolean(payload.truncated) },
  });
}
