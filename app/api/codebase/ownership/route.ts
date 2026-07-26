import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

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
  const repoId = url.searchParams.get("repoId");
  const path = url.searchParams.get("path");
  const userId = getSessionUserId();

  if (!repoId || repoId === "all") {
    return NextResponse.json({ error: "Please select a specific repository." }, { status: 400 });
  }
  if (!path) {
    return NextResponse.json({ error: "Please provide a file or folder path." }, { status: 400 });
  }

  const accessibleRepo = await getAccessibleRepo(userId, repoId);
  if (!accessibleRepo) {
    return NextResponse.json({ error: "Repository not found or unauthorized." }, { status: 404 });
  }

  // Find all file changes that match this path (or are inside this directory)
  const changes = await prisma.fileChange.findMany({
    where: {
      repoId: accessibleRepo.id,
      path: { startsWith: path }
    },
    select: {
      authorLogin: true
    }
  });

  const ownership: Record<string, number> = {};
  for (const change of changes) {
    const author = change.authorLogin || "unknown";
    ownership[author] = (ownership[author] || 0) + 1;
  }

  const totalCommits = changes.length;
  const contributors = Object.entries(ownership)
    .map(([author, commits]) => ({
      author,
      commits,
      percentage: totalCommits > 0 ? (commits / totalCommits) * 100 : 0
    }))
    .sort((a, b) => b.commits - a.commits);

  return NextResponse.json({
    path,
    totalCommits,
    contributors
  });
}
