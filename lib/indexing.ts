import { Prisma } from "@prisma/client";
import { isTransientDbError, prisma } from "@/lib/prisma";
import type { CodeChunkInput } from "@/lib/chunker";

// Longer than the worst-case embedding retry backoff, so a slow-but-alive run is never declared dead.
const STALE_AFTER_MS = 5 * 60_000;

// Prisma's 5s default is too tight for a few round trips to a remote serverless database on a slow link.
const TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 20_000 };

const runSummarySelect = {
  id: true,
  status: true,
  stage: true,
  filesTotal: true,
  filesDone: true,
  chunksTotal: true,
  chunksDone: true,
  embeddingModel: true,
  error: true,
  startedAt: true,
  finishedAt: true
} satisfies Prisma.IndexRunSelect;

export type IndexRunSummary = Prisma.IndexRunGetPayload<{ select: typeof runSummarySelect }>;

export class RunSupersededError extends Error {}

async function failStaleRuns(repoId: string, db: Prisma.TransactionClient = prisma) {
  const { count } = await db.indexRun.updateMany({
    where: { repoId, status: "running", heartbeatAt: { lt: new Date(Date.now() - STALE_AFTER_MS) } },
    data: {
      status: "failed",
      error: "Indexing stopped responding (the server restarted or the job was killed). Retry to resume.",
      finishedAt: new Date()
    }
  });

  if (count > 0) {
    await db.repo.update({ where: { id: repoId }, data: { codeIndexStatus: "failed" } });
  }
}

export async function startIndexRun(repoId: string) {
  const { getEmbeddingProvider } = await import("@/lib/embeddings");
  const model = getEmbeddingProvider().model;

  return prisma.$transaction(async (tx) => {
    // Serialises concurrent starts (double click, click + webhook) so only one run per repo can exist.
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${repoId}))`;
    await failStaleRuns(repoId, tx);

    const active = await tx.indexRun.findFirst({ where: { repoId, status: "running" }, select: runSummarySelect });
    if (active) return { run: active, started: false };

    const repo = await tx.repo.findUniqueOrThrow({ where: { id: repoId }, select: { activeIndexRunId: true } });
    const latest = await tx.indexRun.findFirst({ where: { repoId }, orderBy: { startedAt: "desc" }, select: runSummarySelect });

    // A run that failed after staging its chunks (e.g. on an embedding quota) resumes instead of starting over.
    const resumable =
      latest &&
      latest.status === "failed" &&
      latest.id !== repo.activeIndexRunId &&
      latest.embeddingModel === model &&
      (latest.stage === "embedding" || latest.stage === "saving") &&
      (await tx.codeChunk.count({ where: { runId: latest.id } })) > 0;

    const run = resumable
      ? await tx.indexRun.update({
          where: { id: latest.id },
          data: { status: "running", error: null, finishedAt: null, heartbeatAt: new Date() },
          select: runSummarySelect
        })
      : await tx.indexRun.create({ data: { repoId, embeddingModel: model }, select: runSummarySelect });

    if (!resumable) {
      // Drop chunks staged by earlier unfinished runs; the active index (and legacy null-run chunks) stay.
      await tx.codeChunk.deleteMany({
        where: {
          repoId,
          runId: repo.activeIndexRunId ? { not: null, notIn: [repo.activeIndexRunId] } : { not: null }
        }
      });
    }

    await tx.repo.update({ where: { id: repoId }, data: { codeIndexStatus: "in_progress" } });
    return { run, started: true };
  }, TRANSACTION_OPTIONS);
}

export async function getIndexState(repoId: string) {
  await failStaleRuns(repoId);
  const { getEmbeddingProvider } = await import("@/lib/embeddings");

  const repo = await prisma.repo.findUniqueOrThrow({
    where: { id: repoId },
    select: { codeIndexStatus: true, activeIndexRunId: true }
  });

  const [chunks, run, activeRun] = await Promise.all([
    prisma.codeChunk.count({ where: { repoId, runId: repo.activeIndexRunId } }),
    prisma.indexRun.findFirst({ where: { repoId }, orderBy: { startedAt: "desc" }, select: runSummarySelect }),
    repo.activeIndexRunId
      ? prisma.indexRun.findUnique({ where: { id: repo.activeIndexRunId }, select: { embeddingModel: true } })
      : null
  ]);

  const currentModel = getEmbeddingProvider().model;
  const modelMismatch = Boolean(activeRun?.embeddingModel && activeRun.embeddingModel !== currentModel);

  return { status: repo.codeIndexStatus, chunks, run, modelMismatch };
}

async function loadRepoChunks(
  repoId: string,
  onFiles: (filesDone: number, filesTotal: number) => Promise<void>
): Promise<CodeChunkInput[]> {
  const repo = await prisma.repo.findUniqueOrThrow({
    where: { id: repoId },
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

  const { chunkRepository, chunkGitHubRepository } = await import("@/lib/chunker");

  // Demo repos aren't real GitHub repos, so they index DevPulse's own source as sample content.
  if (repo.githubId.startsWith("demo-repo-")) {
    return chunkRepository(process.cwd());
  }

  const token = repo.members[0]?.user.githubAccessToken;
  if (!token) {
    throw new Error(
      `No GitHub access token for ${repo.owner}/${repo.name}. Sign out and sign in with GitHub again, then retry.`
    );
  }

  return chunkGitHubRepository(repo.owner, repo.name, token, onFiles);
}

function describeError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return message.slice(0, 500);
}

async function heartbeat(runId: string, data: Prisma.IndexRunUpdateManyMutationInput = {}) {
  const { count } = await prisma.indexRun.updateMany({
    where: { id: runId, status: "running" },
    data: { ...data, heartbeatAt: new Date() }
  });
  if (count === 0) throw new RunSupersededError(`Index run ${runId} is no longer running`);
}

// Step 1: fetch and chunk the repo, stage the chunks, and reuse embeddings for unchanged ones.
export async function prepareRun(runId: string) {
  const run = await prisma.indexRun.findUniqueOrThrow({ where: { id: runId }, select: { repoId: true, embeddingModel: true } });
  const { stageChunks, reuseActiveEmbeddings, countStagedChunks } = await import("@/lib/embeddings");

  await heartbeat(runId, { stage: "fetching" });
  const chunks = await loadRepoChunks(run.repoId, (filesDone, filesTotal) => heartbeat(runId, { filesDone, filesTotal }));
  if (chunks.length === 0) throw new Error("No indexable source files were found in this repository.");

  await stageChunks(runId, run.repoId, chunks);
  await reuseActiveEmbeddings(runId, run.repoId, run.embeddingModel ?? "");
  const { total, embedded } = await countStagedChunks(runId);
  await heartbeat(runId, { stage: "embedding", chunksTotal: total, chunksDone: embedded });
}

// Step 2 (repeated): embed one batch. Returns false once nothing is left to embed.
export async function embedRunBatch(runId: string, maxRetries?: number) {
  const { embedNextBatch, countStagedChunks } = await import("@/lib/embeddings");
  const embeddedNow = await embedNextBatch(runId, maxRetries);
  const { total, embedded } = await countStagedChunks(runId);
  await heartbeat(runId, { chunksTotal: total, chunksDone: embedded });
  return embeddedNow > 0;
}

// Step 3: make the new chunks the live index and mark the run complete.
export async function completeRun(runId: string) {
  const { repoId } = await prisma.indexRun.findUniqueOrThrow({ where: { id: runId }, select: { repoId: true } });
  const { activateRun } = await import("@/lib/embeddings");

  await heartbeat(runId, { stage: "saving" });
  await activateRun(runId, repoId);
  await finishRun(runId, { status: "complete" });
}

async function finishRun(runId: string, data: { status: "complete" | "failed"; error?: string }) {
  await prisma.$transaction(async (tx) => {
    const run = await tx.indexRun.findUniqueOrThrow({ where: { id: runId }, select: { repoId: true } });
    const { count } = await tx.indexRun.updateMany({
      where: { id: runId, status: "running" },
      data: data.status === "complete" ? { ...data, stage: "done", finishedAt: new Date() } : { ...data, finishedAt: new Date() }
    });
    if (count > 0) {
      await tx.repo.update({ where: { id: run.repoId }, data: { codeIndexStatus: data.status } });
    }
  }, TRANSACTION_OPTIONS);
}

export async function failRun(runId: string, error: unknown) {
  await finishRun(runId, { status: "failed", error: describeError(error) });
}

export async function getRunState(runId: string) {
  const { status, stage } = await prisma.indexRun.findUniqueOrThrow({ where: { id: runId }, select: { status: true, stage: true } });
  return { isRunning: status === "running", needsPrepare: stage === "queued" || stage === "fetching" };
}

// Every step is safe to repeat (staging clears first, embedding only picks unembedded rows, activation is guarded),
// so a dropped database connection costs a retry instead of the whole run.
async function retryTransient<T>(step: () => Promise<T>, attempts = 3): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await step();
    } catch (error) {
      if (attempt >= attempts || !isTransientDbError(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }
}

// Never throws: the outcome is recorded on the IndexRun row and mirrored to Repo.codeIndexStatus.
export async function runIndex(runId: string) {
  try {
    if ((await retryTransient(() => getRunState(runId))).needsPrepare) await retryTransient(() => prepareRun(runId));
    while (await retryTransient(() => embedRunBatch(runId))) {
      // Keep embedding until every staged chunk has a vector.
    }
    await retryTransient(() => completeRun(runId));
  } catch (error) {
    if (error instanceof RunSupersededError) return;
    console.error(`Index run ${runId} failed:`, error);
    await failRun(runId, error).catch((finishError) => {
      console.error(`Could not record failure for index run ${runId}:`, finishError);
    });
  }
}
