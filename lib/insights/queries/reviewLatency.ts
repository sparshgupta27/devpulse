import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { InsightResponse } from "@/lib/insights/types";

const minPrsPerAuthor = 2;
const minSampleForVerdict = 5;

type AuthorMedianRow = { authorLogin: string; n: number; median: number };

export async function computeReviewLatency(repoId: string, windowDays: number): Promise<InsightResponse> {
  const now = new Date();
  const windowStart = new Date(now);
  windowStart.setDate(windowStart.getDate() - windowDays);
  const question = "Whose PRs wait longest for a first review?";

  const [medianRows, authorRows, distinctAuthorRows, sampleSize] = await Promise.all([
    prisma.$queryRaw<{ median: number | null }[]>(Prisma.sql`
      SELECT percentile_cont(0.5) WITHIN GROUP (
        ORDER BY EXTRACT(EPOCH FROM ("firstReviewedAt" - "openedAt")) / 86400.0
      ) AS median
      FROM "PullRequest"
      WHERE "repoId" = ${repoId} AND "firstReviewedAt" IS NOT NULL AND "openedAt" >= ${windowStart}
    `),
    prisma.$queryRaw<AuthorMedianRow[]>(Prisma.sql`
      SELECT "authorLogin",
        count(*)::int AS n,
        percentile_cont(0.5) WITHIN GROUP (
          ORDER BY EXTRACT(EPOCH FROM ("firstReviewedAt" - "openedAt")) / 86400.0
        ) AS median
      FROM "PullRequest"
      WHERE "repoId" = ${repoId} AND "firstReviewedAt" IS NOT NULL AND "openedAt" >= ${windowStart}
      GROUP BY "authorLogin"
      HAVING count(*) >= ${minPrsPerAuthor}
      ORDER BY median DESC
    `),
    prisma.$queryRaw<{ total: number }[]>(Prisma.sql`
      SELECT count(DISTINCT "authorLogin")::int AS total
      FROM "PullRequest"
      WHERE "repoId" = ${repoId} AND "firstReviewedAt" IS NOT NULL AND "openedAt" >= ${windowStart}
    `),
    prisma.pullRequest.count({
      where: { repoId, firstReviewedAt: { not: null }, openedAt: { gte: windowStart } }
    })
  ]);

  const median = medianRows[0]?.median ?? null;

  if (median === null || sampleSize < minSampleForVerdict) {
    return {
      question,
      verdict: `Not enough reviewed PRs in the last ${windowDays} days to measure review latency (found ${sampleSize}, need ${minSampleForVerdict}+).`,
      badge: null,
      evidence: { columns: ["Author", "PRs", "Median wait (days)", "Ratio to repo median"], rows: [] },
      meta: {
        windowDays,
        computedAt: now.toISOString(),
        sampleSize,
        excluded: "insufficient reviewed PRs"
      }
    };
  }

  const authors = authorRows.map((row) => ({
    authorLogin: row.authorLogin,
    n: row.n,
    median: row.median,
    ratio: median > 0 ? row.median / median : 1
  }));

  const slowest = authors[0] ?? null;

  const verdict =
    slowest && slowest.ratio > 1.2
      ? `PRs from ${slowest.authorLogin} wait ${slowest.ratio.toFixed(1)}× longer for first review than the repo median (${slowest.median.toFixed(1)}d vs ${median.toFixed(1)}d).`
      : `Review latency is even across authors — repo median is ${median.toFixed(1)}d to first review across ${sampleSize} PRs.`;

  const maxRatio = slowest?.ratio ?? 1;
  const badge = maxRatio <= 2 ? "pass" : maxRatio <= 3 ? "warn" : "fail";

  const excludedAuthorCount = (distinctAuthorRows[0]?.total ?? authors.length) - authors.length;

  return {
    question,
    verdict,
    badge,
    evidence: {
      columns: ["Author", "PRs", "Median wait (days)", "Ratio to repo median"],
      rows: authors.map((a) => [a.authorLogin, a.n, a.median.toFixed(1), `${a.ratio.toFixed(2)}×`])
    },
    meta: {
      windowDays,
      computedAt: now.toISOString(),
      sampleSize,
      excluded:
        excludedAuthorCount > 0
          ? `${excludedAuthorCount} author${excludedAuthorCount === 1 ? "" : "s"} excluded (< ${minPrsPerAuthor} reviewed PRs)`
          : undefined
    }
  };
}
