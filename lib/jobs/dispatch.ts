import { failRun, runIndex, startIndexRun } from "@/lib/indexing";
import { inngest, isDurableJobsEnabled } from "@/lib/jobs/client";

async function sendToInngest(repoId: string) {
  const result = await startIndexRun(repoId);
  if (!result.started) return result;

  try {
    await inngest.send({ name: "devpulse/index.requested", data: { runId: result.run.id, repoId } });
  } catch (error) {
    await failRun(result.run.id, error);
    throw error;
  }
  return result;
}

export async function startIndexing(repoId: string) {
  if (isDurableJobsEnabled()) return sendToInngest(repoId);

  // Without durable jobs the run executes in-process, which only completes on a long-lived server.
  const result = await startIndexRun(repoId);
  if (result.started) void runIndex(result.run.id);
  return result;
}

export async function requestIndexingFromWebhook(repoId: string) {
  if (isDurableJobsEnabled()) {
    await sendToInngest(repoId);
    return;
  }
  // Lazy: importing the queue opens a Redis connection, which index requests shouldn't pay for.
  const { enqueueGitHubEvent } = await import("@/lib/queue");
  await enqueueGitHubEvent({ type: "index_codebase", repoId });
}
