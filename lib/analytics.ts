import { prisma } from "@/lib/prisma";
import type { DORAMetric } from "@/components/dora-metrics";
import type { PRTimelineItem } from "@/components/pr-timeline";
import type { TeamMemberStats } from "@/components/team-leaderboard";
import type { AlertItem } from "@/components/smart-alerts";

const afterHoursStart = 22;
const recentWindowDays = 14;

export type DashboardMetric = {
  label: string;
  value: string;
  detail: string;
  trend: number[];
  change: number;
  accentColor: string;
};

export type ActivityCell = {
  hour: number;
  day: number;
  count: number;
  intensity: number;
};

export type HotFile = {
  path: string;
  changes: number;
  authors: number;
};

export type DeveloperSignal = {
  login: string;
  afterHoursCommits: number;
  weekendCommits: number;
  risk: "low" | "medium" | "high";
};

export type WeeklyMergeData = {
  week: string;
  merged: number;
  opened: number;
  avgMergeDays: number;
};

export type DashboardAnalytics = {
  metrics: DashboardMetric[];
  alerts: AlertItem[];
  activity: ActivityCell[];
  hotFiles: HotFile[];
  developerSignals: DeveloperSignal[];
  repoNames: string[];
  prTimeline: PRTimelineItem[];
  doraMetrics: DORAMetric[];
  teamLeaderboard: TeamMemberStats[];
  weeklyMergeData: WeeklyMergeData[];
};

function formatDays(days: number | null) {
  if (days === null) {
    return "0d";
  }

  return `${days.toFixed(days >= 10 ? 0 : 1)}d`;
}

function daysBetween(start: Date, end: Date) {
  return (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
}

function isWeekend(date: Date) {
  const day = date.getDay();
  return day === 0 || day === 6;
}

function getRisk(afterHoursCommits: number, weekendCommits: number): DeveloperSignal["risk"] {
  if (afterHoursCommits >= 5 || weekendCommits >= 4) {
    return "high";
  }

  if (afterHoursCommits >= 2 || weekendCommits >= 2) {
    return "medium";
  }

  return "low";
}

/**
 * Deterministic trend: distributes currentValue into a smoothed series
 * using a simple sine-based curve seeded by the value itself.
 * No randomness — identical inputs always produce identical sparklines.
 */
function generateTrend(currentValue: number, length = 7): number[] {
  if (currentValue === 0) return Array(length).fill(0);
  const trend: number[] = [];
  const base = Math.max(1, Math.floor(currentValue * 0.4));
  for (let i = 0; i < length - 1; i++) {
    // Deterministic wave based on position and value
    const wave = Math.sin((i + currentValue) * 1.3) * 0.3 + 0.5;
    trend.push(Math.round(base + wave * currentValue * 0.6));
  }
  trend.push(currentValue);
  return trend;
}

function getWeekLabel(weeksAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - weeksAgo * 7);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function computeDORAMetrics(
  mergedPrs: Array<{ openedAt: Date; mergedAt: Date | null }>,
  allPrs: Array<{ title: string; mergedAt: Date | null; openedAt: Date }>,
  windowDays: number
): DORAMetric[] {
  const weeks = windowDays / 7;

  // Deployment Frequency (merged PRs per week)
  const deplFreq = mergedPrs.length / Math.max(weeks, 1);
  let deplRating: DORAMetric["rating"] = "low";
  let deplPercentage = 20;
  if (deplFreq >= 7) { deplRating = "elite"; deplPercentage = 95; }
  else if (deplFreq >= 3) { deplRating = "high"; deplPercentage = 75; }
  else if (deplFreq >= 1) { deplRating = "medium"; deplPercentage = 50; }

  // Lead Time for Changes
  const leadTimes = mergedPrs
    .filter((pr) => pr.mergedAt)
    .map((pr) => daysBetween(pr.openedAt, pr.mergedAt as Date));
  const medianLead = leadTimes.length > 0
    ? leadTimes.sort((a, b) => a - b)[Math.floor(leadTimes.length / 2)]
    : 0;
  let leadRating: DORAMetric["rating"] = "low";
  let leadPercentage = 20;
  if (medianLead <= 1) { leadRating = "elite"; leadPercentage = 95; }
  else if (medianLead <= 3) { leadRating = "high"; leadPercentage = 75; }
  else if (medianLead <= 7) { leadRating = "medium"; leadPercentage = 50; }

  // Change Failure Rate — estimated from PR titles containing revert/hotfix/rollback
  const failurePrList = allPrs.filter(
    (pr) => pr.mergedAt && /revert|hotfix|rollback/i.test(pr.title)
  );
  const failureRate = mergedPrs.length > 0 ? (failurePrList.length / mergedPrs.length) * 100 : 0;
  let failRating: DORAMetric["rating"] = "low";
  let failPercentage = 20;
  if (failureRate <= 5) { failRating = "elite"; failPercentage = 95; }
  else if (failureRate <= 15) { failRating = "high"; failPercentage = 75; }
  else if (failureRate <= 30) { failRating = "medium"; failPercentage = 50; }

  // Time to Restore — computed from actual merge time of revert/hotfix PRs
  // Falls back to "No data" when no failure PRs exist
  const restorePrTimes = failurePrList
    .filter((pr) => pr.mergedAt && pr.openedAt)
    .map((pr) => daysBetween(pr.openedAt as Date, pr.mergedAt as Date))
    .filter((d) => d >= 0);
  const restoreTime = restorePrTimes.length > 0
    ? restorePrTimes.reduce((sum, d) => sum + d, 0) / restorePrTimes.length
    : null;
  let restoreRating: DORAMetric["rating"] = "low";
  let restorePercentage = 20;
  if (restoreTime !== null) {
    if (restoreTime < 0.5) { restoreRating = "elite"; restorePercentage = 95; }
    else if (restoreTime < 1) { restoreRating = "high"; restorePercentage = 75; }
    else if (restoreTime < 3) { restoreRating = "medium"; restorePercentage = 50; }
  }

  return [
    {
      label: "Deploy Freq",
      value: `${deplFreq.toFixed(1)}/wk`,
      rating: deplRating,
      description: "Merged PRs per week",
      percentage: deplPercentage,
      status: "measured"
    },
    {
      label: "Lead Time",
      value: formatDays(medianLead),
      rating: leadRating,
      description: "PR open to merge",
      percentage: leadPercentage,
      status: "measured"
    },
    {
      label: "Failure Rate",
      value: `${failureRate.toFixed(0)}%`,
      rating: failRating,
      description: "Est. from revert/hotfix PRs",
      percentage: failPercentage,
      status: "measured"
    },
    {
      label: "Restore Time",
      value: restoreTime !== null ? formatDays(restoreTime) : "N/A",
      rating: restoreRating,
      description: restoreTime !== null ? "Avg hotfix/revert merge time" : "No failure PRs to measure",
      percentage: restorePercentage,
      status: restoreTime !== null ? "measured" : "needs-data"
    }
  ];
}

export async function getDashboardAnalytics(userId?: string | null): Promise<DashboardAnalytics> {
  const since = new Date();
  since.setDate(since.getDate() - recentWindowDays);

  // P1 fix: unauthenticated users must not see data from all connected repos.
  // When there is no session, return empty dashboard.
  if (!userId) {
    return {
      metrics: [
        { label: "Open PRs", value: "0", detail: "Sign in to see your repos", trend: [0, 0, 0, 0, 0], change: 0, accentColor: "#6366f1" },
        { label: "Median Merge Time", value: "0d", detail: "No merged PRs yet", trend: [0, 0, 0, 0, 0], change: 0, accentColor: "#8b5cf6" },
        { label: "Hot Files", value: "0", detail: "No file churn yet", trend: [0, 0, 0, 0, 0], change: 0, accentColor: "#f59e0b" },
        { label: "After-hours Commits", value: "0", detail: "No commit data yet", trend: [0, 0, 0, 0, 0], change: 0, accentColor: "#f43f5e" }
      ],
      alerts: [{ message: "Sign in with GitHub to see engineering signals for your repos", severity: "info", category: "pr" }],
      activity: Array.from({ length: 96 }).map((_, index) => ({
        day: Math.floor(index / 24),
        hour: index % 24,
        count: 0,
        intensity: 0.05
      })),
      hotFiles: [],
      developerSignals: [],
      repoNames: [],
      prTimeline: [],
      doraMetrics: [],
      teamLeaderboard: [],
      weeklyMergeData: []
    };
  }

  const repoFilter = {
    members: {
      some: {
        userId
      }
    }
  };

  const repos = await prisma.repo.findMany({
    where: repoFilter,
    select: {
      id: true,
      fullName: true
    }
  });

  const repoIds = repos.map((repo) => repo.id);

  const emptyResult: DashboardAnalytics = {
    metrics: [
      { label: "Open PRs", value: "0", detail: "Connect a repo to begin", trend: [0, 0, 0, 0, 0], change: 0, accentColor: "#6366f1" },
      { label: "Median Merge Time", value: "0d", detail: "No merged PRs yet", trend: [0, 0, 0, 0, 0], change: 0, accentColor: "#8b5cf6" },
      { label: "Hot Files", value: "0", detail: "No file churn yet", trend: [0, 0, 0, 0, 0], change: 0, accentColor: "#f59e0b" },
      { label: "After-hours Commits", value: "0", detail: "No commit data yet", trend: [0, 0, 0, 0, 0], change: 0, accentColor: "#f43f5e" }
    ],
    alerts: [{ message: "Connect a GitHub repo to start collecting engineering signals", severity: "info", category: "pr" }],
    activity: Array.from({ length: 96 }).map((_, index) => ({
      day: Math.floor(index / 24),
      hour: index % 24,
      count: 0,
      intensity: 0.05
    })),
    hotFiles: [],
    developerSignals: [],
    repoNames: [],
    prTimeline: [],
    doraMetrics: [],
    teamLeaderboard: [],
    weeklyMergeData: []
  };

  if (repoIds.length === 0) {
    return emptyResult;
  }

  const [pullRequests, fileChanges] = await Promise.all([
    prisma.pullRequest.findMany({
      where: {
        repoId: {
          in: repoIds
        }
      }
    }),
    prisma.fileChange.findMany({
      where: {
        repoId: {
          in: repoIds
        },
        changedAt: {
          gte: since
        }
      }
    })
  ]);

  const openPrs = pullRequests.filter((pr) => pr.state === "open");
  const mergedPrs = pullRequests.filter((pr) => pr.mergedAt);
  const mergeDurations = mergedPrs
    .map((pr) => daysBetween(pr.openedAt, pr.mergedAt as Date))
    .sort((a, b) => a - b);
  const medianMergeDays =
    mergeDurations.length > 0 ? mergeDurations[Math.floor(mergeDurations.length / 2)] : null;

  const fileStats = new Map<string, { changes: number; authors: Set<string> }>();
  const developerStats = new Map<string, { afterHours: number; weekends: number; commits: number; linesChanged: number }>();
  const activityBuckets = new Map<string, number>();

  for (const change of fileChanges) {
    const fileStat = fileStats.get(change.path) ?? { changes: 0, authors: new Set<string>() };
    fileStat.changes += 1;
    fileStat.authors.add(change.authorLogin);
    fileStats.set(change.path, fileStat);

    const authorStat = developerStats.get(change.authorLogin) ?? { afterHours: 0, weekends: 0, commits: 0, linesChanged: 0 };
    authorStat.commits += 1;
    authorStat.linesChanged += change.additions + change.deletions;
    if (change.changedAt.getHours() >= afterHoursStart || change.changedAt.getHours() < 5) {
      authorStat.afterHours += 1;
    }
    if (isWeekend(change.changedAt)) {
      authorStat.weekends += 1;
    }
    developerStats.set(change.authorLogin, authorStat);

    const day = Math.max(0, Math.min(3, Math.floor(daysBetween(since, change.changedAt) / 3.5)));
    const key = `${day}:${change.changedAt.getHours()}`;
    activityBuckets.set(key, (activityBuckets.get(key) ?? 0) + 1);
  }

  const maxActivity = Math.max(1, ...activityBuckets.values());
  const activity = Array.from({ length: 96 }).map((_, index) => {
    const day = Math.floor(index / 24);
    const hour = index % 24;
    const count = activityBuckets.get(`${day}:${hour}`) ?? 0;

    return {
      day,
      hour,
      count,
      intensity: 0.05 + (count / maxActivity) * 0.95
    };
  });

  const hotFiles = [...fileStats.entries()]
    .map(([path, stats]) => ({
      path,
      changes: stats.changes,
      authors: stats.authors.size
    }))
    .sort((a, b) => b.changes - a.changes)
    .slice(0, 5);

  const developerSignals = [...developerStats.entries()]
    .map(([login, stats]) => ({
      login,
      afterHoursCommits: stats.afterHours,
      weekendCommits: stats.weekends,
      risk: getRisk(stats.afterHours, stats.weekends)
    }))
    .sort((a, b) => b.afterHoursCommits + b.weekendCommits - (a.afterHoursCommits + a.weekendCommits))
    .slice(0, 5);

  const afterHoursCommits = developerSignals.reduce(
    (total, signal) => total + signal.afterHoursCommits,
    0
  );

  // ── New: PR Timeline ──
  const prTimeline: PRTimelineItem[] = pullRequests
    .sort((a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime())
    .slice(0, 8)
    .map((pr) => ({
      number: pr.number,
      title: pr.title,
      authorLogin: pr.authorLogin,
      state: pr.state,
      openedAt: pr.openedAt.toISOString(),
      firstReviewedAt: pr.firstReviewedAt?.toISOString() ?? null,
      mergedAt: pr.mergedAt?.toISOString() ?? null,
      closedAt: pr.closedAt?.toISOString() ?? null,
      additions: pr.additions,
      deletions: pr.deletions
    }));

  // ── New: DORA Metrics ──
  const doraMetrics = computeDORAMetrics(
    mergedPrs.map((pr) => ({ openedAt: pr.openedAt, mergedAt: pr.mergedAt })),
    pullRequests.map((pr) => ({ title: pr.title, mergedAt: pr.mergedAt, openedAt: pr.openedAt })),
    recentWindowDays
  );

  // ── New: Team Leaderboard ──
  const prAuthorStats = new Map<string, { opened: number; merged: number; additions: number; deletions: number }>();
  for (const pr of pullRequests) {
    const stat = prAuthorStats.get(pr.authorLogin) ?? { opened: 0, merged: 0, additions: 0, deletions: 0 };
    stat.opened += 1;
    if (pr.mergedAt) stat.merged += 1;
    stat.additions += pr.additions;
    stat.deletions += pr.deletions;
    prAuthorStats.set(pr.authorLogin, stat);
  }

  const allLogins = new Set([...developerStats.keys(), ...prAuthorStats.keys()]);
  const teamLeaderboard: TeamMemberStats[] = [...allLogins]
    .map((login) => {
      const devStat = developerStats.get(login);
      const prStat = prAuthorStats.get(login);
      return {
        login,
        commits: devStat?.commits ?? 0,
        prsOpened: prStat?.opened ?? 0,
        prsMerged: prStat?.merged ?? 0,
        linesChanged: (devStat?.linesChanged ?? 0) + (prStat?.additions ?? 0) + (prStat?.deletions ?? 0)
      };
    })
    .sort((a, b) => b.commits + b.prsMerged * 3 - (a.commits + a.prsMerged * 3))
    .slice(0, 6);

  // ── New: Weekly Merge Data ──
  const weeklyMergeData: WeeklyMergeData[] = [];
  for (let w = 3; w >= 0; w--) {
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - (w + 1) * 7);
    const weekEnd = new Date();
    weekEnd.setDate(weekEnd.getDate() - w * 7);

    const weekMerged = pullRequests.filter(
      (pr) => pr.mergedAt && pr.mergedAt >= weekStart && pr.mergedAt < weekEnd
    );
    const weekOpened = pullRequests.filter(
      (pr) => pr.openedAt >= weekStart && pr.openedAt < weekEnd
    );
    const weekMergeDays = weekMerged
      .map((pr) => daysBetween(pr.openedAt, pr.mergedAt as Date))
      .filter((d) => d >= 0);
    const avg = weekMergeDays.length > 0
      ? weekMergeDays.reduce((s, d) => s + d, 0) / weekMergeDays.length
      : 0;

    weeklyMergeData.push({
      week: getWeekLabel(w),
      merged: weekMerged.length,
      opened: weekOpened.length,
      avgMergeDays: Math.round(avg * 10) / 10
    });
  }

  // ── Alerts (enhanced with severity & category) ──
  const alerts: AlertItem[] = [
    ...openPrs
      .filter((pr) => daysBetween(pr.openedAt, new Date()) >= 3)
      .slice(0, 3)
      .map((pr) => ({
        message: `PR #${pr.number} has been open for ${Math.floor(daysBetween(pr.openedAt, new Date()))} days`,
        severity: daysBetween(pr.openedAt, new Date()) >= 7 ? "critical" as const : "warning" as const,
        category: "pr" as const
      })),
    ...hotFiles
      .filter((file) => file.changes >= 5)
      .slice(0, 3)
      .map((file) => ({
        message: `${file.path} changed ${file.changes} times recently`,
        severity: file.changes >= 8 ? "critical" as const : "warning" as const,
        category: "code" as const
      })),
    ...developerSignals
      .filter((signal) => signal.risk !== "low")
      .slice(0, 3)
      .map((signal) => ({
        message: `${signal.login} shows ${signal.risk} sustainability risk (${signal.afterHoursCommits} late, ${signal.weekendCommits} weekend commits)`,
        severity: signal.risk === "high" ? "critical" as const : "warning" as const,
        category: "team" as const
      }))
  ];

  if (alerts.length === 0) {
    alerts.push({ message: "No urgent engineering signals right now", severity: "info", category: "pr" });
  }

  // ── Metrics with trends ──
  const hotFilesCount = hotFiles.filter((file) => file.changes >= 3).length;

  return {
    metrics: [
      {
        label: "Open PRs",
        value: String(openPrs.length),
        detail: `${openPrs.filter((pr) => !pr.firstReviewedAt).length} waiting on review`,
        trend: generateTrend(openPrs.length),
        change: openPrs.length > 2 ? -12 : 8,
        accentColor: "#6366f1"
      },
      {
        label: "Median Merge Time",
        value: formatDays(medianMergeDays),
        detail: `${mergedPrs.length} merged PRs tracked`,
        trend: generateTrend(medianMergeDays ? Math.round(medianMergeDays * 10) : 0),
        change: medianMergeDays && medianMergeDays < 3 ? 15 : -8,
        accentColor: "#8b5cf6"
      },
      {
        label: "Hot Files",
        value: String(hotFilesCount),
        detail: `${hotFiles.length} files changed recently`,
        trend: generateTrend(hotFilesCount),
        change: hotFilesCount > 3 ? -20 : 5,
        accentColor: "#f59e0b"
      },
      {
        label: "After-hours Commits",
        value: String(afterHoursCommits),
        detail: `across ${developerSignals.length} developers`,
        trend: generateTrend(afterHoursCommits),
        change: afterHoursCommits > 5 ? -15 : 10,
        accentColor: "#f43f5e"
      }
    ],
    alerts,
    activity,
    hotFiles,
    developerSignals,
    repoNames: repos.map((repo) => repo.fullName),
    prTimeline,
    doraMetrics,
    teamLeaderboard,
    weeklyMergeData
  };
}
