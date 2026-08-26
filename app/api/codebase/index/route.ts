import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enqueueGitHubEvent } from "@/lib/queue";
import { getSessionUserId } from "@/lib/session";
import { rateLimitGuard } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

async function getAccessibleRepo(userId: string | null, requestedRepoId?: string | null) {
  const where = userId
    ? {
        OR: [
          { members: { some: { userId } } },
          { githubId: { startsWith: "demo-repo-" } }
        ]
      }
    : { githubId: { startsWith: "demo-repo-" } };

  if (requestedRepoId && requestedRepoId !== "all") {
    return prisma.repo.findFirst({
      where: { ...where, id: requestedRepoId },
      select: { id: true }
    });
  }

  return null;
}

// Not rate limited: this is the 2s status-poll the frontend hits while
// indexing runs, a cheap DB read with no external API call behind it.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const requestedRepoId = url.searchParams.get("repoId");
  const repo = await getAccessibleRepo(getSessionUserId(), requestedRepoId);
  if (!repo) return NextResponse.json({ error: "Connect or seed a repository first." }, { status: 404 });

  const [repoStatus, count] = await Promise.all([
    prisma.repo.findUnique({ where: { id: repo.id }, select: { codeIndexStatus: true } }),
    prisma.codeChunk.count({ where: { repoId: repo.id } })
  ]);

  return NextResponse.json({ repoId: repo.id, status: repoStatus?.codeIndexStatus ?? "pending", chunks: count });
}

export async function POST(request: Request) {
  const limited = await rateLimitGuard(request, "codebase-index");
  if (limited) return limited;

  const body = (await request.json()) as { repoId?: string };
  const repo = await getAccessibleRepo(getSessionUserId(), body.repoId);
  if (!repo) return NextResponse.json({ error: "Connect or seed a repository first." }, { status: 404 });

  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json({ error: "Add GEMINI_API_KEY to .env before indexing." }, { status: 503 });
  }

  await enqueueGitHubEvent({ type: "index_codebase", repoId: repo.id });

  return NextResponse.json({ status: "queued", repoId: repo.id });
}
