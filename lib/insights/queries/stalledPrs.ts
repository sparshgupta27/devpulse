import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { InsightResponse } from "@/lib/insights/types";

const minMergedForBaseline = 3;

function daysBetween(start: Date, end: Date) {
  return (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
}

export async function computeStalledPrs(repoId: string, windowDays: number): Promise<InsightResponse> {
  const now = new Date();
  const question = "Which open PRs are taking abnormally long?";

  const [percentileRows, mergedCount, openPrs] = await Promise.all([
    prisma.$queryRaw<{ p75: number | null }[]>(Prisma.sql`
      SELECT percentile_cont(0.75) WITHIN GROUP (
        ORDER BY EXTRACT(EPOCH FROM ("mergedAt" - "openedAt")) / 86400.0
      ) AS p75
      FROM "PullRequest"
      WHERE "repoId" = ${repoId} AND "mergedAt" IS NOT NULL
    `),
    prisma.pullRequest.count({ where: { repoId, mergedAt: { not: null } } }),
    prisma.pullRequest.findMany({
      where: { repoId, state: "open" },
      select: { number: true, title: true, authorLogin: true, openedAt: true }
    })
  ]);

  const p75 = percentileRows[0]?.p75 ?? null;

  if (p75 === null || mergedCount < minMergedForBaseline) {
    return {
      question,
      verdict: `Not enough merge history yet to establish a baseline (${mergedCount} merged PR${mergedCount === 1 ? "" : "s"} found, need ${minMergedForBaseline}+).`,
      badge: null,
      evidence: { columns: ["PR", "Title", "Author", "Age (days)"], rows: [] },
      meta: {
        windowDays,
        computedAt: now.toISOString(),
        sampleSize: mergedCount,
        excluded: "insufficient merge history"
      }
    };
  }

  const withAge = openPrs
    .map((pr) => ({ ...pr, age: daysBetween(pr.openedAt, now) }))
    .sort((a, b) => b.age - a.age);

  const stalled = withAge.filter((pr) => pr.age > p75);

  const verdict =
    stalled.length === 0
      ? `No open PRs exceed this repo's typical merge time (p75: ${p75.toFixed(1)}d).`
      : `${stalled.length} PR${stalled.length === 1 ? "" : "s"} ${stalled.length === 1 ? "has" : "have"} been open longer than this repo's own p75 (${p75.toFixed(1)}d). The oldest has waited ${Math.floor(withAge[0].age)}d.`;

  const badge = stalled.length === 0 ? "pass" : stalled.length <= 3 ? "warn" : "fail";

  return {
    question,
    verdict,
    badge,
    evidence: {
      columns: ["PR", "Title", "Author", "Age (days)"],
      rows: withAge.slice(0, 20).map((pr) => [`#${pr.number}`, pr.title, pr.authorLogin, Math.floor(pr.age)])
    },
    meta: {
      windowDays,
      computedAt: now.toISOString(),
      sampleSize: mergedCount
    }
  };
}
