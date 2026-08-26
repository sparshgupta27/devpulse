import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { rateLimitGuard } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

type SearchResult = {
  file: string;
  line: number;
  preview: string;
};

export async function GET(request: NextRequest) {
  const limited = await rateLimitGuard(request, "code-search");
  if (limited) return limited;

  const userId = getSessionUserId();
  const rawQuery = request.nextUrl.searchParams.get("q")?.trim();
  const query = rawQuery?.toLowerCase() ?? "";

  // Avoid expensive searches on tiny queries
  if (!query || query.length < 3) {
    return NextResponse.json({ results: [] });
  }

  const results: SearchResult[] = [];

  const requestedRepoId = request.nextUrl.searchParams.get("repoId");

  // 1. Query database records for matched PRs and file changes within the active repositories
  try {
    const repoWhere = userId
      ? requestedRepoId && requestedRepoId !== "all"
        ? {
            id: requestedRepoId,
            OR: [
              { members: { some: { userId } } },
              { githubId: { startsWith: "demo-repo-" } }
            ]
          }
        : { members: { some: { userId } } }
      : {
          githubId: {
            startsWith: "demo-repo-"
          },
          ...(requestedRepoId && requestedRepoId !== "all" ? { id: requestedRepoId } : {})
        };

    const repos = await prisma.repo.findMany({
      where: repoWhere,
      select: {
        id: true,
        name: true,
        fullName: true
      }
    });

    const repoIds = repos.map((r) => r.id);

    if (repoIds.length > 0) {
      const [dbPRs, dbFiles] = await Promise.all([
        prisma.pullRequest.findMany({
          where: {
            repoId: { in: repoIds },
            OR: [
              { title: { contains: query, mode: "insensitive" } },
              { authorLogin: { contains: query, mode: "insensitive" } }
            ]
          },
          take: 20
        }),
        prisma.fileChange.findMany({
          where: {
            repoId: { in: repoIds },
            path: { contains: query, mode: "insensitive" }
          },
          take: 20
        })
      ]);

      for (const pr of dbPRs) {
        const repo = repos.find((r) => r.id === pr.repoId);
        results.push({
          file: `${repo?.fullName ?? "repo"}/pulls/${pr.number}`,
          line: pr.number,
          preview: `[PR #${pr.number}] ${pr.title} (by ${pr.authorLogin})`
        });
      }

      for (const fc of dbFiles) {
        const repo = repos.find((r) => r.id === fc.repoId);
        results.push({
          file: `${repo?.fullName ?? "repo"}/${fc.path}`,
          line: 1,
          preview: `[File Change] Commit ${fc.commitSha.slice(0, 7)} by ${fc.authorLogin} (+${fc.additions} -${fc.deletions})`
        });
      }
    }
  } catch (err) {
    console.error("Database search error:", err);
  }

  return NextResponse.json({ results: results.slice(0, 12) });
}

