import { NextRequest, NextResponse } from "next/server";
import { GITHUB_API, githubHeaders, contentsApiPath } from "../_github";

export async function GET(req: NextRequest) {
  const owner = req.nextUrl.searchParams.get("owner");
  const repo = req.nextUrl.searchParams.get("repo");
  const path = req.nextUrl.searchParams.get("path") ?? "";
  const ref = req.nextUrl.searchParams.get("ref") ?? "";

  if (!owner?.trim() || !repo?.trim() || !path.trim()) {
    return NextResponse.json(
      { success: false, data: { content: "" }, error: "owner, repo, and path are required" },
      { status: 400 },
    );
  }

  const token =
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "")?.trim() ||
    req.headers.get("x-github-token")?.trim() ||
    null;

  const encoded = contentsApiPath(path);
  const url = `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encoded}`;
  const urlWithRef = ref ? `${url}?ref=${encodeURIComponent(ref)}` : url;

  const gh = await fetch(urlWithRef, {
    headers: {
      ...githubHeaders(token),
      Accept: "application/vnd.github.v3.raw",
    },
    next: { revalidate: 0 },
  });

  if (!gh.ok) {
    return NextResponse.json(
      { success: false, data: { content: `// Error: GitHub ${gh.status}` } },
      { status: 502 },
    );
  }

  const content = await gh.text();
  return NextResponse.json({ success: true, data: { content } });
}
