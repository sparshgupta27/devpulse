import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { cachedFetch } from "@/lib/redis";
import { computeThisWeek } from "@/lib/insights/queries/thisWeek";
import { computeStalledPrs } from "@/lib/insights/queries/stalledPrs";
import { computeReviewLatency } from "@/lib/insights/queries/reviewLatency";
import { computeSingleOwnerFiles } from "@/lib/insights/queries/singleOwnerFiles";
import type { InsightResponse } from "@/lib/insights/types";
import { rateLimitGuard } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const questions: Record<string, (repoId: string, windowDays: number) => Promise<InsightResponse>> = {
  "this-week": computeThisWeek,
  "stalled-prs": computeStalledPrs,
  "review-latency": computeReviewLatency,
  "single-owner-files": computeSingleOwnerFiles
};

const allowedWindows = new Set([7, 30, 90]);

export async function GET(request: NextRequest, { params }: { params: { repoId: string; question: string } }) {
  const compute = questions[params.question];
  if (!compute) {
    return NextResponse.json({ message: "Unknown insight question." }, { status: 404 });
  }

  // Keyed per question (not one shared budget across the whole route) so
  // switching the 7d/30d/90d window doesn't exhaust the limit after a
  // single change - each of the four tabs gets its own 5-per-10-min budget.
  const limited = await rateLimitGuard(request, `insights-${params.question}`);
  if (limited) return limited;

  const userId = getSessionUserId();
  const repo = await prisma.repo.findFirst({
    where: {
      id: params.repoId,
      OR: [
        ...(userId ? [{ members: { some: { userId } } }] : []),
        { githubId: { startsWith: "demo-repo-" } }
      ]
    },
    select: { id: true }
  });

  if (!repo) {
    return NextResponse.json({ message: "Repository not found." }, { status: 404 });
  }

  const requestedWindow = Number(request.nextUrl.searchParams.get("windowDays"));
  const windowDays = allowedWindows.has(requestedWindow) ? requestedWindow : 30;

  const result = await cachedFetch(
    `insight:${repo.id}:${params.question}:${windowDays}`,
    () => compute(repo.id, windowDays),
    600
  );

  return NextResponse.json(result);
}
