import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enqueueGitHubEvent } from "@/lib/queue";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

async function getAccessibleRepo(userId: string | null) {
  return prisma.repo.findFirst({
    where: userId
      ? { members: { some: { userId } } }
      : { githubId: { startsWith: "demo-repo-" } },
    orderBy: { connectedAt: "desc" },
    select: { id: true }
  });
}

export async function GET() {
  const repo = await getAccessibleRepo(getSessionUserId());
  if (!repo) return NextResponse.json({ error: "Connect or seed a repository first." }, { status: 404 });

  const [repoStatus, count] = await Promise.all([
    prisma.repo.findUnique({ where: { id: repo.id }, select: { codeIndexStatus: true } }),
    prisma.codeChunk.count({ where: { repoId: repo.id } })
  ]);

  return NextResponse.json({ repoId: repo.id, status: repoStatus?.codeIndexStatus ?? "pending", chunks: count });
}

export async function POST() {
  const repo = await getAccessibleRepo(getSessionUserId());
  if (!repo) return NextResponse.json({ error: "Connect or seed a repository first." }, { status: 404 });

  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json({ error: "Add OPENAI_API_KEY to .env before indexing." }, { status: 503 });
  }

  await enqueueGitHubEvent({ type: "index_codebase", repoId: repo.id });

  return NextResponse.json({ status: "queued", repoId: repo.id });
}
