import { NextRequest, NextResponse } from "next/server";
import { GITHUB_API, githubHeaders, contentsApiPath } from "../_github";

export async function GET(req: NextRequest) {
  const owner = req.nextUrl.searchParams.get("owner");
  const repo = req.nextUrl.searchParams.get("repo");
  const path = req.nextUrl.searchParams.get("path") ?? "";
  const ref = req.nextUrl.searchParams.get("ref") ?? "";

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

  const encoded = contentsApiPath(path);
  const base = `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents`;
  const url = encoded ? `${base}/${encoded}` : base;
  const urlWithRef = ref ? `${url}?ref=${encodeURIComponent(ref)}` : url;

  const gh = await fetch(urlWithRef, { headers: githubHeaders(token), next: { revalidate: 0 } });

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

  const data = await gh.json();
  if (!Array.isArray(data)) {
    return NextResponse.json({
      success: true,
      data: [],
    });
  }

  const items = (data as Array<Record<string, unknown>>)
    .map((item) => ({
      name: item["name"] as string,
      path: item["path"] as string,
      type: item["type"] === "dir" ? ("dir" as const) : ("file" as const),
      size: item["size"] as number | undefined,
      sha: (item["sha"] as string) || "",
    }))
    .sort((a, b) => {
      if (a.type === "dir" && b.type !== "dir") return -1;
      if (a.type !== "dir" && b.type === "dir") return 1;
      return a.name.localeCompare(b.name);
    });

  return NextResponse.json({ success: true, data: items });
}
