import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enqueueGitHubEvent } from "@/lib/queue";
import { getSessionUserId } from "@/lib/session";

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

  return prisma.repo.findFirst({
    where,
    orderBy: { connectedAt: "desc" },
    select: { id: true }
  });
}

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
  const body = (await request.json()) as { repoId?: string };
  const repo = await getAccessibleRepo(getSessionUserId(), body.repoId);
  if (!repo) return NextResponse.json({ error: "Connect or seed a repository first." }, { status: 404 });

  if (!process.env.GROQ_API_KEY) {
    return NextResponse.json({ error: "Add GROQ_API_KEY to .env before indexing." }, { status: 503 });
  }

  await enqueueGitHubEvent({ type: "index_codebase", repoId: repo.id });

  return NextResponse.json({ status: "queued", repoId: repo.id });
}
