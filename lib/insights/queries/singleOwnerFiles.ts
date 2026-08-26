import { prisma } from "@/lib/prisma";
import type { InsightResponse } from "@/lib/insights/types";

export async function computeSingleOwnerFiles(repoId: string, windowDays: number): Promise<InsightResponse> {
  const now = new Date();
  const windowStart = new Date(now);
  windowStart.setDate(windowStart.getDate() - windowDays);
  const question = "Which files in this repo depend on one person?";

  const changes = await prisma.fileChange.findMany({
    where: { repoId, changedAt: { gte: windowStart } },
    select: { path: true, authorLogin: true, changedAt: true }
  });

  const fileStats = new Map<string, { authors: Set<string>; commits: number; lastTouched: Date }>();

  for (const change of changes) {
    const stat = fileStats.get(change.path) ?? {
      authors: new Set<string>(),
      commits: 0,
      lastTouched: change.changedAt
    };
    stat.authors.add(change.authorLogin);
    stat.commits += 1;
    if (change.changedAt > stat.lastTouched) stat.lastTouched = change.changedAt;
    fileStats.set(change.path, stat);
  }

  const totalFiles = fileStats.size;

  if (totalFiles === 0) {
    return {
      question,
      verdict: `No file change history in the last ${windowDays} days.`,
      badge: null,
      evidence: { columns: ["File", "Sole author", "Commits", "Last touched"], rows: [] },
      meta: { windowDays, computedAt: now.toISOString(), sampleSize: 0 }
    };
  }

  const singleOwner = [...fileStats.entries()]
    .filter(([, stat]) => stat.authors.size === 1)
    .map(([path, stat]) => ({
      path,
      author: [...stat.authors][0],
      commits: stat.commits,
      lastTouched: stat.lastTouched
    }))
    .sort((a, b) => b.commits - a.commits);

  const pct = (singleOwner.length / totalFiles) * 100;

  const verdict = `${pct.toFixed(0)}% of files (${singleOwner.length} of ${totalFiles}) have only ever been touched by one contributor in the last ${windowDays} days.`;

  const badge = pct < 20 ? "pass" : pct <= 40 ? "warn" : "fail";

  return {
    question,
    verdict,
    badge,
    evidence: {
      columns: ["File", "Sole author", "Commits", "Last touched"],
      rows: singleOwner
        .slice(0, 20)
        .map((f) => [f.path, f.author, f.commits, f.lastTouched.toISOString().slice(0, 10)])
    },
    meta: { windowDays, computedAt: now.toISOString(), sampleSize: totalFiles }
  };
}
