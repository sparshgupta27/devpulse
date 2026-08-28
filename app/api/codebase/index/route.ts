import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enqueueGitHubEvent } from "@/lib/queue";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

async function runIndexingDirectly(repoId: string) {
  try {
    await prisma.repo.update({ where: { id: repoId }, data: { codeIndexStatus: "in_progress" } });
    const repoData = await prisma.repo.findUnique({
      where: { id: repoId },
      select: {
        owner: true,
        name: true,
        githubId: true,
        members: {
          where: { user: { githubAccessToken: { not: null } } },
          select: { user: { select: { githubAccessToken: true } } },
          take: 1
        }
      }
    });

    if (!repoData) return;

    const token = repoData.members[0]?.user.githubAccessToken;
    const isDemoRepo = repoData.githubId.startsWith("demo-repo-");

    let chunks;
    if (isDemoRepo || !token) {
      const { chunkRepository } = await import("@/lib/chunker");
      chunks = await chunkRepository(process.cwd());
    } else {
      const { chunkGitHubRepository } = await import("@/lib/chunker");
      chunks = await chunkGitHubRepository(repoData.owner, repoData.name, token);
    }

    const { indexCodeChunks } = await import("@/lib/embeddings");
    await indexCodeChunks(repoId, chunks);
    await prisma.repo.update({ where: { id: repoId }, data: { codeIndexStatus: "complete" } });
  } catch (error) {
    console.error("Direct indexing error:", error);
    await prisma.repo.update({ where: { id: repoId }, data: { codeIndexStatus: "failed" } }).catch(() => {});
  }
}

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

  // Best-effort BullMQ enqueue (worker may not be running locally)
  enqueueGitHubEvent({ type: "index_codebase", repoId: repo.id }).catch(() => {});
  // Run indexing directly — intentionally not awaited so the POST returns immediately,
  // but errors are caught inside runIndexingDirectly and update codeIndexStatus to "failed".
  runIndexingDirectly(repo.id).catch(() => {});

  return NextResponse.json({ status: "in_progress", repoId: repo.id });
}
