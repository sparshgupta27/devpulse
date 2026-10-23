import { NonRetriableError, RetryAfterError } from "inngest";
import { EmbeddingQuotaError, EmbeddingRateLimitError } from "@/lib/embeddings";
import { completeRun, embedRunBatch, failRun, getRunState, prepareRun, RunSupersededError } from "@/lib/indexing";
import { inngest } from "@/lib/jobs/client";

// Translates domain errors into Inngest's retry semantics.
async function asStep<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof EmbeddingRateLimitError) throw new RetryAfterError(error.message, error.retryAfterMs);
    if (error instanceof EmbeddingQuotaError || error instanceof RunSupersededError) {
      throw new NonRetriableError(error.message, { cause: error });
    }
    throw error;
  }
}

// Each step is a separate short HTTP invocation, so no single serverless call has to outlive its time limit,
// and a crash or deploy mid-run resumes from the last completed step.
export const indexCodebase = inngest.createFunction(
  {
    id: "index-codebase",
    retries: 4,
    concurrency: { key: "event.data.repoId", limit: 1 },
    onFailure: async ({ event, error }) => {
      await failRun(event.data.event.data.runId, error).catch(() => {});
    }
  },
  { event: "devpulse/index.requested" },
  async ({ event, step }) => {
    const { runId } = event.data;

    // A duplicate event (e.g. a retry clicked while an earlier attempt was still backing off) finds the run settled.
    const state = await step.run("check-stage", () => getRunState(runId));
    if (!state.isRunning) return { runId, skipped: true };
    if (state.needsPrepare) await step.run("prepare", () => asStep(() => prepareRun(runId)));

    for (let batch = 0; ; batch += 1) {
      const more = await step.run(`embed-${batch}`, () => asStep(() => embedRunBatch(runId, 0)));
      if (!more) break;
    }

    await step.run("activate", () => asStep(() => completeRun(runId)));
    return { runId, skipped: false };
  }
);

export const functions = [indexCodebase];
