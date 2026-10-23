import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getIndexState, runIndex, startIndexRun } from "@/lib/indexing";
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

  return null;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const repo = await getAccessibleRepo(getSessionUserId(), url.searchParams.get("repoId"));
  if (!repo) return NextResponse.json({ error: "Connect or seed a repository first." }, { status: 404 });

  return NextResponse.json({ repoId: repo.id, ...(await getIndexState(repo.id)) });
}

export async function POST(request: Request) {
  const body = (await request.json()) as { repoId?: string };
  const repo = await getAccessibleRepo(getSessionUserId(), body.repoId);
  if (!repo) return NextResponse.json({ error: "Connect or seed a repository first." }, { status: 404 });

  if (!process.env.GROQ_API_KEY) {
    return NextResponse.json({ error: "Add GROQ_API_KEY to .env before indexing." }, { status: 503 });
  }

  const { run, started } = await startIndexRun(repo.id);

  // In-process: completes on a long-lived server (next dev / next start), but serverless hosts freeze it after the response.
  if (started) void runIndex(run.id);

  return NextResponse.json({ status: "in_progress", repoId: repo.id, run, alreadyRunning: !started });
}
