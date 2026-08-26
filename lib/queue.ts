import { Queue } from "bullmq";
import { withinRateLimit } from "@/lib/rate-limit";

export type GitHubJobData =
  | { type: "push"; repoId: string; payload: unknown }
  | { type: "pull_request"; repoId: string; payload: unknown }
  | { type: "pull_request_review"; repoId: string; payload: unknown }
  | { type: "backfill"; repoId: string; owner: string; repo: string }
  | { type: "index_codebase"; repoId: string };

function redisConnection() {
  const url = new URL(process.env.REDIS_URL ?? "redis://localhost:6379");
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    password: url.password || undefined,
    db: url.pathname.length > 1 ? Number(url.pathname.slice(1)) : undefined,
    maxRetriesPerRequest: null as null,
    ...(url.protocol === "rediss:" ? { tls: {} } : {})
  };
}

export const githubQueue = new Queue<GitHubJobData>("github-events", {
  connection: redisConnection(),
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 1000 },
    removeOnComplete: 100,
    removeOnFail: 200
  }
});

async function triggerWorkerDispatch() {
  const token = process.env.GH_WORKFLOW_DISPATCH_TOKEN;
  const repo = process.env.GH_WORKFLOW_DISPATCH_REPO;
  if (!token || !repo) return;

  // Repeatedly loading a repo page can enqueue the same kind of job many
  // times before it's actually processed (e.g. Code Chat re-checking index
  // status and re-triggering indexing on every mount while it's still
  // "pending") - without this, each one fires its own workflow_dispatch and
  // queues up redundant Actions runs. A skipped dispatch doesn't lose the
  // job: it's already in Redis, and either an already-queued run drains it
  // or the 6-hour cron safety-net in worker.yml eventually does.
  const allowed = await withinRateLimit("workflow-dispatch", "github-actions");
  if (!allowed) return;

  try {
    await fetch(`https://api.github.com/repos/${repo}/actions/workflows/worker.yml/dispatches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28"
      },
      body: JSON.stringify({ ref: process.env.GH_WORKFLOW_DISPATCH_REF || "master" })
    });
  } catch {
    // Best effort — the scheduled fallback run in worker.yml will pick this job up eventually.
  }
}

export async function enqueueGitHubEvent(data: GitHubJobData) {
  const job = await githubQueue.add(data.type, data, {
    jobId: `${data.type}-${data.repoId}-${Date.now()}`
  });
  await triggerWorkerDispatch();
  return job;
}

export function getRedisConnection() {
  return redisConnection();
}
