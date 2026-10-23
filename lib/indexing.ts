import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { CodeChunkInput } from "@/lib/chunker";

// Longer than the worst-case embedding retry backoff, so a slow-but-alive run is never declared dead.
const STALE_AFTER_MS = 5 * 60_000;

const runSummarySelect = {
  id: true,
  status: true,
  stage: true,
  filesTotal: true,
  filesDone: true,
  chunksTotal: true,
  chunksDone: true,
  error: true,
  startedAt: true,
  finishedAt: true
} satisfies Prisma.IndexRunSelect;

export type IndexRunSummary = Prisma.IndexRunGetPayload<{ select: typeof runSummarySelect }>;

class RunSupersededError extends Error {}

async function failStaleRuns(repoId: string, db: Prisma.TransactionClient = prisma) {
  const { count } = await db.indexRun.updateMany({
    where: { repoId, status: "running", heartbeatAt: { lt: new Date(Date.now() - STALE_AFTER_MS) } },
    data: {
      status: "failed",
      error: "Indexing stopped responding (the server restarted or the job was killed). Retry to start a fresh run.",
      finishedAt: new Date()
    }
  });

  if (count > 0) {
    await db.repo.update({ where: { id: repoId }, data: { codeIndexStatus: "failed" } });
  }
}

export async function startIndexRun(repoId: string) {
  return prisma.$transaction(async (tx) => {
    // Serialises concurrent starts (double click, click + webhook) so only one run per repo can exist.
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${repoId}))`;
    await failStaleRuns(repoId, tx);

    const active = await tx.indexRun.findFirst({ where: { repoId, status: "running" }, select: runSummarySelect });
    if (active) return { run: active, started: false };

    const run = await tx.indexRun.create({ data: { repoId }, select: runSummarySelect });
    await tx.repo.update({ where: { id: repoId }, data: { codeIndexStatus: "in_progress" } });
    return { run, started: true };
  });
}

export async function getIndexState(repoId: string) {
  await failStaleRuns(repoId);

  const [repo, chunks, run] = await Promise.all([
    prisma.repo.findUniqueOrThrow({ where: { id: repoId }, select: { codeIndexStatus: true } }),
    prisma.codeChunk.count({ where: { repoId } }),
    prisma.indexRun.findFirst({ where: { repoId }, orderBy: { startedAt: "desc" }, select: runSummarySelect })
  ]);

  return { status: repo.codeIndexStatus, chunks, run };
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
  if (message.includes("(429)")) {
    return "The embedding provider's rate limit was hit. Wait a minute, then retry.";
  }
  return message.slice(0, 500);
}

// Never throws: the outcome is recorded on the IndexRun row and mirrored to Repo.codeIndexStatus.
export async function runIndex(runId: string) {
  const { repoId } = await prisma.indexRun.findUniqueOrThrow({ where: { id: runId }, select: { repoId: true } });

  async function progress(data: Prisma.IndexRunUpdateManyMutationInput) {
    const { count } = await prisma.indexRun.updateMany({
      where: { id: runId, status: "running" },
      data: { ...data, heartbeatAt: new Date() }
    });
    if (count === 0) throw new RunSupersededError(`Index run ${runId} was superseded`);
  }

  async function finish(data: { status: "complete" | "failed"; error?: string }) {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.indexRun.updateMany({
        where: { id: runId, status: "running" },
        data: { ...data, stage: "done", finishedAt: new Date() }
      });
      if (count > 0) {
        await tx.repo.update({ where: { id: repoId }, data: { codeIndexStatus: data.status } });
      }
    });
  }

  try {
    await progress({ stage: "fetching" });
    const chunks = await loadRepoChunks(repoId, (filesDone, filesTotal) => progress({ filesDone, filesTotal }));
    if (chunks.length === 0) throw new Error("No indexable source files were found in this repository.");

    const { chunkEmbeddingText, embedDocuments, replaceCodeChunks } = await import("@/lib/embeddings");

    await progress({ stage: "embedding", chunksTotal: chunks.length, chunksDone: 0 });
    const embeddings = await embedDocuments(chunks.map(chunkEmbeddingText), (chunksDone) => progress({ chunksDone }));

    await progress({ stage: "saving" });
    await replaceCodeChunks(repoId, chunks, embeddings);
    await finish({ status: "complete" });
  } catch (error) {
    if (error instanceof RunSupersededError) return;
    console.error(`Index run ${runId} failed:`, error);
    await finish({ status: "failed", error: describeError(error) }).catch((finishError) => {
      console.error(`Could not record failure for index run ${runId}:`, finishError);
    });
  }
}
