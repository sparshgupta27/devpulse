import { readFileSync } from "node:fs";
import path from "node:path";
import type { Job } from "bullmq";
import type { GitHubJobData } from "../lib/queue";

function loadLocalEnv() {
  const envPath = path.join(process.cwd(), ".env");
  try {
    for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!match || process.env[match[1]]) continue;
      process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
    }
  } catch {
    // Production environments provide variables through the process manager.
  }
}

loadLocalEnv();

async function main() {
  const { Worker } = await import("bullmq");
  const { getRedisConnection } = await import("../lib/queue");
  const { prisma } = await import("../lib/prisma");
  const { ingestPullRequest, ingestPullRequestReview, ingestPush } = await import("../lib/webhook");
  const { backfillRepo } = await import("../lib/backfill");
  const { indexCodeChunks } = await import("../lib/embeddings");

  async function processJob(job: Job<GitHubJobData>) {
    switch (job.data.type) {
      case "push":
        await ingestPush(job.data.payload as Parameters<typeof ingestPush>[0]);
        return;
      case "pull_request":
        await ingestPullRequest(job.data.payload as Parameters<typeof ingestPullRequest>[0]);
        return;
      case "pull_request_review":
        await ingestPullRequestReview(job.data.payload as Parameters<typeof ingestPullRequestReview>[0]);
        return;
      case "backfill": {
        const repo = await prisma.repo.findUnique({
          where: { id: job.data.repoId },
          select: {
            members: {
              select: { user: { select: { githubAccessToken: true } } },
              take: 1
            }
          }
        });
        const token = repo?.members[0]?.user.githubAccessToken;
        if (!token) throw new Error(`No GitHub token available for repo ${job.data.repoId}`);
        await backfillRepo(job.data.repoId, job.data.owner, job.data.repo, token);
        return;
      }
      case "index_codebase": {
        await prisma.repo.update({ where: { id: job.data.repoId }, data: { codeIndexStatus: "in_progress" } });
        try {
          const repoData = await prisma.repo.findUnique({
            where: { id: job.data.repoId },
            select: {
              owner: true,
              name: true,
              githubId: true,
              members: {
                where: { user: { githubAccessToken: { not: null } } },
                select: { user: { select: { githubAccessToken: true } } },
                take: 1
              }
            }
          });
          if (!repoData) throw new Error(`Repo ${job.data.repoId} not found`);

          const token = repoData.members[0]?.user.githubAccessToken;
          const isDemoRepo = repoData.githubId.startsWith("demo-repo-");

          let chunks;
          if (isDemoRepo) {
            // Demo repos aren't real GitHub repos, so there's nothing to fetch —
            // index DevPulse's own source as sample content for the Q&A demo.
            const { chunkRepository } = await import("../lib/chunker");
            chunks = await chunkRepository(process.cwd());
          } else {
            if (!token) {
              throw new Error(
                `No GitHub access token available for ${repoData.owner}/${repoData.name}. ` +
                  "A connected member needs to sign in with GitHub again before this repo can be indexed."
              );
            }
            const { chunkGitHubRepository } = await import("../lib/chunker");
            chunks = await chunkGitHubRepository(repoData.owner, repoData.name, token);
          }
          await indexCodeChunks(job.data.repoId, chunks);
          await prisma.repo.update({ where: { id: job.data.repoId }, data: { codeIndexStatus: "complete" } });
        } catch (error) {
          await prisma.repo.update({ where: { id: job.data.repoId }, data: { codeIndexStatus: "failed" } });
          throw error;
        }
        return;
      }
    }
  }

  const worker = new Worker<GitHubJobData>("github-events", processJob, {
    connection: getRedisConnection(),
    concurrency: 5
  });

  worker.on("completed", (job) => console.log(`Job ${job.id} completed`));
  worker.on("failed", (job, error) => console.error(`Job ${job?.id ?? "unknown"} failed:`, error.message));
  console.log("GitHub event worker started");

  async function shutdown() {
    await worker.close();
    await prisma.$disconnect();
    process.exit(0);
  }

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error) => {
  console.error("GitHub event worker failed to start:", error);
  process.exitCode = 1;
});
