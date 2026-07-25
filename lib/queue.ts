import { Queue } from "bullmq";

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
    maxRetriesPerRequest: null as null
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

export async function enqueueGitHubEvent(data: GitHubJobData) {
  return githubQueue.add(data.type, data, {
    jobId: `${data.type}-${data.repoId}-${Date.now()}`
  });
}

export function getRedisConnection() {
  return redisConnection();
}
