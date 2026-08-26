import { prisma } from "@/lib/prisma";
import type { InsightResponse } from "@/lib/insights/types";

function bucketIndex(date: Date, windowStart: Date, bucketDays: number, bucketCount: number) {
  const offsetDays = Math.floor((date.getTime() - windowStart.getTime()) / (1000 * 60 * 60 * 24));
  return Math.min(bucketCount - 1, Math.max(0, Math.floor(offsetDays / bucketDays)));
}

export async function computeThisWeek(repoId: string, windowDays: number): Promise<InsightResponse> {
  const now = new Date();
  const windowStart = new Date(now);
  windowStart.setDate(windowStart.getDate() - windowDays);
  const priorStart = new Date(windowStart);
  priorStart.setDate(priorStart.getDate() - windowDays);

  const [currentPrs, priorPrs] = await Promise.all([
    prisma.pullRequest.findMany({
      where: { repoId, openedAt: { gte: windowStart } },
      select: { authorLogin: true, openedAt: true, mergedAt: true }
    }),
    prisma.pullRequest.findMany({
      where: { repoId, openedAt: { gte: priorStart, lt: windowStart } },
      select: { openedAt: true, mergedAt: true }
    })
  ]);

  const opened = currentPrs.length;
  const merged = currentPrs.filter((pr) => pr.mergedAt && pr.mergedAt >= windowStart).length;
  const authors = new Set(currentPrs.map((pr) => pr.authorLogin)).size;

  const priorOpened = priorPrs.length;
  const priorMerged = priorPrs.filter(
    (pr) => pr.mergedAt && pr.mergedAt >= priorStart && pr.mergedAt < windowStart
  ).length;

  const mergeRate = opened > 0 ? merged / opened : null;
  const priorMergeRate = priorOpened > 0 ? priorMerged / priorOpened : null;

  let trend: "up" | "down" | "flat" | undefined;
  let trendClause = "";
  if (mergeRate !== null && priorMergeRate !== null && priorMergeRate > 0) {
    const pctChange = ((mergeRate - priorMergeRate) / priorMergeRate) * 100;
    trend = pctChange > 5 ? "up" : pctChange < -5 ? "down" : "flat";
    trendClause = ` — merge rate ${pctChange >= 0 ? "up" : "down"} ${Math.abs(pctChange).toFixed(0)}% vs the prior ${windowDays}-day period.`;
  }

  const verdict =
    opened === 0 && merged === 0
      ? `No PR activity in the last ${windowDays} days.`
      : `${opened} PR${opened === 1 ? "" : "s"} opened, ${merged} merged, ${authors} author${authors === 1 ? "" : "s"} active.${trendClause}`;

  const bucketDays = windowDays <= 14 ? 1 : 7;
  const bucketCount = Math.ceil(windowDays / bucketDays);
  const openedBuckets = new Array(bucketCount).fill(0);
  const mergedBuckets = new Array(bucketCount).fill(0);

  for (const pr of currentPrs) {
    openedBuckets[bucketIndex(pr.openedAt, windowStart, bucketDays, bucketCount)] += 1;
    if (pr.mergedAt && pr.mergedAt >= windowStart) {
      mergedBuckets[bucketIndex(pr.mergedAt, windowStart, bucketDays, bucketCount)] += 1;
    }
  }

  const rows = openedBuckets.map((count, idx) => {
    const bucketStart = new Date(windowStart);
    bucketStart.setDate(bucketStart.getDate() + idx * bucketDays);
    const label =
      bucketDays === 1
        ? bucketStart.toLocaleDateString(undefined, { month: "short", day: "numeric" })
        : `Week of ${bucketStart.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
    return [label, count, mergedBuckets[idx]];
  });

  return {
    question: "What happened in this repo over the selected window?",
    verdict,
    badge: null,
    evidence: {
      columns: ["Period", "Opened", "Merged"],
      rows
    },
    meta: {
      windowDays,
      computedAt: now.toISOString(),
      sampleSize: opened,
      trend
    }
  };
}
