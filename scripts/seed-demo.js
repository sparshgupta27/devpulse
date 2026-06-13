const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function main() {
  // ── Repos ──
  const repos = [];
  const repoData = [
    { githubId: "demo-repo-1", owner: "demo-team", name: "checkout-service", fullName: "demo-team/checkout-service" },
    { githubId: "demo-repo-2", owner: "demo-team", name: "api-gateway", fullName: "demo-team/api-gateway" },
    { githubId: "demo-repo-3", owner: "demo-team", name: "dashboard-ui", fullName: "demo-team/dashboard-ui" }
  ];

  for (const rd of repoData) {
    const repo = await prisma.repo.upsert({
      where: { githubId: rd.githubId },
      create: { githubId: rd.githubId, owner: rd.owner, name: rd.name, fullName: rd.fullName, private: false },
      update: { owner: rd.owner, name: rd.name, fullName: rd.fullName }
    });
    repos.push(repo);
  }

  const [checkout, gateway, dashboard] = repos;
  const now = new Date();
  const daysAgo = (days, hour = 10) => {
    const d = new Date(now);
    d.setDate(d.getDate() - days);
    d.setHours(hour, Math.floor(Math.random() * 60), 0, 0);
    return d;
  };

  // ── Pull Requests ──
  const pullRequests = [
    // checkout-service
    { repoId: checkout.id, githubId: "pr-101", number: 101, title: "Refactor checkout validation logic", authorLogin: "alex", state: "open", openedAt: daysAgo(6, 10), additions: 240, deletions: 61, changedFiles: 7 },
    { repoId: checkout.id, githubId: "pr-102", number: 102, title: "Fix payment retry edge case", authorLogin: "sam", state: "closed", openedAt: daysAgo(5, 12), firstReviewedAt: daysAgo(4, 15), mergedAt: daysAgo(3, 16), closedAt: daysAgo(3, 16), additions: 80, deletions: 12, changedFiles: 3 },
    { repoId: checkout.id, githubId: "pr-103", number: 103, title: "Add coupon validation endpoint", authorLogin: "maya", state: "closed", openedAt: daysAgo(8, 9), firstReviewedAt: daysAgo(7, 11), mergedAt: daysAgo(6, 14), closedAt: daysAgo(6, 14), additions: 156, deletions: 23, changedFiles: 5 },
    { repoId: checkout.id, githubId: "pr-104", number: 104, title: "Revert: coupon validation breaking prod", authorLogin: "jordan", state: "closed", openedAt: daysAgo(5, 22), firstReviewedAt: daysAgo(5, 22), mergedAt: daysAgo(5, 23), closedAt: daysAgo(5, 23), additions: 23, deletions: 156, changedFiles: 5 },
    // api-gateway
    { repoId: gateway.id, githubId: "pr-201", number: 201, title: "Rate limiting middleware", authorLogin: "riley", state: "open", openedAt: daysAgo(3, 14), firstReviewedAt: daysAgo(2, 10), additions: 320, deletions: 45, changedFiles: 8 },
    { repoId: gateway.id, githubId: "pr-202", number: 202, title: "Health check endpoint refactor", authorLogin: "casey", state: "closed", openedAt: daysAgo(10, 9), firstReviewedAt: daysAgo(9, 14), mergedAt: daysAgo(8, 11), closedAt: daysAgo(8, 11), additions: 95, deletions: 67, changedFiles: 4 },
    { repoId: gateway.id, githubId: "pr-203", number: 203, title: "JWT token rotation support", authorLogin: "alex", state: "closed", openedAt: daysAgo(7, 11), firstReviewedAt: daysAgo(6, 9), mergedAt: daysAgo(5, 10), closedAt: daysAgo(5, 10), additions: 210, deletions: 30, changedFiles: 6 },
    // dashboard-ui
    { repoId: dashboard.id, githubId: "pr-301", number: 301, title: "Dark mode theme system", authorLogin: "maya", state: "closed", openedAt: daysAgo(4, 10), firstReviewedAt: daysAgo(3, 14), mergedAt: daysAgo(2, 11), closedAt: daysAgo(2, 11), additions: 430, deletions: 120, changedFiles: 12 },
    { repoId: dashboard.id, githubId: "pr-302", number: 302, title: "Dashboard performance optimization", authorLogin: "sam", state: "open", openedAt: daysAgo(1, 15), additions: 180, deletions: 95, changedFiles: 6 },
    { repoId: dashboard.id, githubId: "pr-303", number: 303, title: "Add team activity heatmap component", authorLogin: "jordan", state: "closed", openedAt: daysAgo(9, 10), firstReviewedAt: daysAgo(8, 16), mergedAt: daysAgo(7, 9), closedAt: daysAgo(7, 9), additions: 275, deletions: 15, changedFiles: 4 }
  ];

  for (const pr of pullRequests) {
    await prisma.pullRequest.upsert({
      where: { repoId_number: { repoId: pr.repoId, number: pr.number } },
      create: pr,
      update: { ...pr, repoId: undefined }
    });
  }

  // ── File Changes ──
  const changes = [
    // checkout-service - heavy churn on checkout.ts
    [checkout.id, "src/checkout.ts", "alex", "sha-a1", daysAgo(0, 23)],
    [checkout.id, "src/checkout.ts", "alex", "sha-a2", daysAgo(1, 22)],
    [checkout.id, "src/checkout.ts", "sam", "sha-a3", daysAgo(2, 11)],
    [checkout.id, "src/checkout.ts", "maya", "sha-a4", daysAgo(3, 14)],
    [checkout.id, "src/checkout.ts", "jordan", "sha-a5", daysAgo(4, 16)],
    [checkout.id, "src/checkout.ts", "alex", "sha-a6", daysAgo(5, 23)],
    [checkout.id, "src/payment/retry.ts", "sam", "sha-b1", daysAgo(1, 10)],
    [checkout.id, "src/payment/retry.ts", "sam", "sha-b2", daysAgo(4, 16)],
    [checkout.id, "src/payment/retry.ts", "casey", "sha-b3", daysAgo(6, 11)],
    [checkout.id, "src/payment/stripe.ts", "riley", "sha-b4", daysAgo(2, 15)],
    [checkout.id, "src/payment/stripe.ts", "sam", "sha-b5", daysAgo(3, 22)],
    [checkout.id, "src/auth/session.ts", "maya", "sha-c1", daysAgo(5, 21)],
    [checkout.id, "src/auth/session.ts", "alex", "sha-c2", daysAgo(6, 23)],
    [checkout.id, "src/coupon/validate.ts", "maya", "sha-c3", daysAgo(7, 9)],

    // api-gateway
    [gateway.id, "src/middleware/rateLimit.ts", "riley", "sha-d1", daysAgo(0, 14)],
    [gateway.id, "src/middleware/rateLimit.ts", "riley", "sha-d2", daysAgo(1, 16)],
    [gateway.id, "src/middleware/rateLimit.ts", "casey", "sha-d3", daysAgo(2, 10)],
    [gateway.id, "src/middleware/auth.ts", "alex", "sha-e1", daysAgo(3, 11)],
    [gateway.id, "src/middleware/auth.ts", "alex", "sha-e2", daysAgo(5, 14)],
    [gateway.id, "src/routes/health.ts", "casey", "sha-f1", daysAgo(7, 9)],
    [gateway.id, "src/routes/health.ts", "casey", "sha-f2", daysAgo(9, 15)],
    [gateway.id, "src/config/jwt.ts", "alex", "sha-g1", daysAgo(6, 22)],

    // dashboard-ui - weekend/late work patterns
    [dashboard.id, "src/components/Heatmap.tsx", "jordan", "sha-h1", daysAgo(0, 10)],
    [dashboard.id, "src/components/Heatmap.tsx", "jordan", "sha-h2", daysAgo(2, 14)],
    [dashboard.id, "src/theme/dark.ts", "maya", "sha-i1", daysAgo(1, 23)],
    [dashboard.id, "src/theme/dark.ts", "maya", "sha-i2", daysAgo(3, 22)],
    [dashboard.id, "src/theme/dark.ts", "sam", "sha-i3", daysAgo(4, 21)],
    [dashboard.id, "src/pages/Dashboard.tsx", "sam", "sha-j1", daysAgo(0, 15)],
    [dashboard.id, "src/pages/Dashboard.tsx", "jordan", "sha-j2", daysAgo(1, 11)],
    [dashboard.id, "src/utils/perf.ts", "sam", "sha-k1", daysAgo(1, 0)],
    [dashboard.id, "src/utils/perf.ts", "riley", "sha-k2", daysAgo(3, 23)]
  ];

  for (const [repoId, path, authorLogin, commitSha, changedAt] of changes) {
    await prisma.fileChange.upsert({
      where: { repoId_path_commitSha: { repoId, path, commitSha } },
      create: { repoId, path, authorLogin, commitSha, changedAt },
      update: { authorLogin, changedAt }
    });
  }

  console.log("✅ Seeded DevPulse demo data:");
  console.log(`   ${repos.length} repos`);
  console.log(`   ${pullRequests.length} pull requests`);
  console.log(`   ${changes.length} file changes`);
  console.log(`   6 team members: alex, sam, maya, jordan, riley, casey`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
