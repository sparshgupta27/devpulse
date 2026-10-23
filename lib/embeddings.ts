import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma, withDbRetry } from "@/lib/prisma";
import type { CodeChunkInput } from "@/lib/chunker";

const EMBEDDING_DIMENSIONS = 1536;
const MAX_EMBED_CHARS = 24000;
const MAX_RATE_LIMIT_RETRIES = 3;

type TaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

type EmbeddingProvider = {
  model: string;
  batchSize: number;
  minDelayMs: number;
  embed: (texts: string[], taskType: TaskType, maxRetries?: number) => Promise<number[][]>;
};

export class EmbeddingQuotaError extends Error {}

// A short-term (per-minute) limit: safe to retry after `retryAfterMs`.
export class EmbeddingRateLimitError extends EmbeddingQuotaError {
  constructor(message: string, readonly retryAfterMs: number) {
    super(message);
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalize(vector: number[]) {
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  return magnitude ? vector.map((value) => value / magnitude) : vector;
}

// Token-hash embeddings: no API key needed, but retrieval is keyword-level only.
function hashEmbed(text: string) {
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  const tokens = text.toLowerCase().slice(0, MAX_EMBED_CHARS).match(/[a-z0-9_$./-]+/g) ?? [];

  for (const token of tokens) {
    const digest = createHash("sha256").update(token).digest();
    const index = digest.readUInt32BE(0) % EMBEDDING_DIMENSIONS;
    vector[index] += digest[4] % 2 === 0 ? 1 : -1;
  }

  return normalize(vector);
}

// Gemini's 429 body carries a RetryInfo delay; prefer it over guessing.
function parseGeminiRetryDelayMs(body: string): number | null {
  try {
    const details = JSON.parse(body)?.error?.details as Array<{ "@type"?: string; retryDelay?: string }> | undefined;
    const retryDelay = details?.find((detail) => detail["@type"]?.includes("RetryInfo"))?.retryDelay;
    const seconds = retryDelay ? Number(retryDelay.replace(/s$/, "")) : NaN;
    return Number.isFinite(seconds) ? seconds * 1000 : null;
  } catch {
    return null;
  }
}

async function postWithRetry(
  url: string,
  init: RequestInit,
  providerName: string,
  retryDelayFromBody: (body: string) => number | null = () => null,
  maxRetries = MAX_RATE_LIMIT_RETRIES
): Promise<Response> {
  for (let attempt = 0; ; attempt += 1) {
    // Without a timeout, a half-open connection stalls indexing for minutes instead of failing and retrying.
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
    if (response.ok) return response;

    const body = await response.text();
    if (response.status === 429) {
      // Daily quotas don't reset within any reasonable retry window, so fail fast and keep staged progress.
      if (/PerDay|per day|daily/i.test(body)) {
        throw new EmbeddingQuotaError(`${providerName} daily embedding quota reached. Progress is saved; retry later to resume.`);
      }
      const delayMs = retryDelayFromBody(body) ?? 15000 * (attempt + 1);
      if (attempt < maxRetries) {
        await sleep(delayMs);
        continue;
      }
      throw new EmbeddingRateLimitError(
        `${providerName} rate limit persisted after retries. Progress is saved; retry to resume.`,
        delayMs
      );
    }

    throw new Error(`${providerName} embeddings request failed (${response.status}): ${body.slice(0, 300)}`);
  }
}

const geminiProvider = (apiKey: string): EmbeddingProvider => ({
  model: "gemini-embedding-001",
  batchSize: 25,
  minDelayMs: 200,
  async embed(texts, taskType, maxRetries) {
    const response = await postWithRetry(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:batchEmbedContents",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          requests: texts.map((text) => ({
            model: "models/gemini-embedding-001",
            content: { parts: [{ text: text.slice(0, MAX_EMBED_CHARS) }] },
            taskType,
            outputDimensionality: EMBEDDING_DIMENSIONS
          }))
        })
      },
      "Gemini",
      parseGeminiRetryDelayMs,
      maxRetries
    );
    const data = (await response.json()) as { embeddings: Array<{ values: number[] }> };
    return data.embeddings.map((item) => normalize(item.values));
  }
});

const mistralProvider = (apiKey: string): EmbeddingProvider => ({
  model: "codestral-embed",
  batchSize: 32,
  minDelayMs: 1100,
  async embed(texts, _taskType, maxRetries) {
    const response = await postWithRetry(
      "https://api.mistral.ai/v1/embeddings",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: "codestral-embed",
          input: texts.map((text) => text.slice(0, MAX_EMBED_CHARS)),
          output_dimension: EMBEDDING_DIMENSIONS,
          output_dtype: "float"
        })
      },
      "Mistral",
      undefined,
      maxRetries
    );
    const data = (await response.json()) as { data: Array<{ index: number; embedding: number[] }> };
    return [...data.data].sort((a, b) => a.index - b.index).map((item) => normalize(item.embedding));
  }
});

const hashProvider: EmbeddingProvider = {
  model: "hash-1536",
  batchSize: 100,
  minDelayMs: 0,
  async embed(texts) {
    return texts.map(hashEmbed);
  }
};

export function getEmbeddingProvider(): EmbeddingProvider {
  if (process.env.MISTRAL_API_KEY) return mistralProvider(process.env.MISTRAL_API_KEY);
  if (process.env.GEMINI_API_KEY) return geminiProvider(process.env.GEMINI_API_KEY);
  return hashProvider;
}

export async function embedText(text: string, taskType: TaskType = "RETRIEVAL_DOCUMENT") {
  const [embedding] = await getEmbeddingProvider().embed([text], taskType);
  return embedding;
}

export function chunkEmbeddingText(chunk: {
  filePath: string;
  language: string;
  functionName?: string | null;
  content: string;
}) {
  const header = [`File: ${chunk.filePath}`, `Language: ${chunk.language}`];
  if (chunk.functionName) header.push(`Symbol: ${chunk.functionName}`);
  return `${header.join("\n")}\n\n${chunk.content}`;
}

function toVectorLiteral(embedding: number[]) {
  return `[${embedding.join(",")}]`;
}

// Kept small: multi-hundred-KB statements were reset mid-upload on flaky links, and retries resend the whole batch.
const STAGE_INSERT_BATCH = 50;

// Staged rows are invisible to search until the run is activated, so Q&A keeps using the previous index meanwhile.
export async function stageChunks(runId: string, repoId: string, chunks: CodeChunkInput[]) {
  await prisma.codeChunk.deleteMany({ where: { runId } });

  for (let index = 0; index < chunks.length; index += STAGE_INSERT_BATCH) {
    const rows = chunks.slice(index, index + STAGE_INSERT_BATCH).map((chunk) => {
      const contentHash = createHash("sha256").update(chunkEmbeddingText(chunk)).digest("hex");
      return Prisma.sql`(${randomUUID()}, ${repoId}, ${runId}, ${contentHash}, ${chunk.filePath}, ${chunk.functionName ?? null}, ${chunk.content}, ${chunk.startLine}, ${chunk.endLine}, ${chunk.language})`;
    });

    await prisma.$executeRaw`
      INSERT INTO "CodeChunk" ("id", "repoId", "runId", "contentHash", "filePath", "functionName", "content", "startLine", "endLine", "language")
      VALUES ${Prisma.join(rows)}
    `;
  }
}

// Copies embeddings for unchanged chunks from the active index, so re-indexing only pays for changed code.
export async function reuseActiveEmbeddings(runId: string, repoId: string, model: string) {
  return prisma.$executeRaw`
    UPDATE "CodeChunk" AS staged
    SET "embedding" = active."embedding"
    FROM "CodeChunk" AS active
    JOIN "Repo" AS repo ON repo."id" = active."repoId" AND active."runId" = repo."activeIndexRunId"
    JOIN "IndexRun" AS activeRun ON activeRun."id" = repo."activeIndexRunId"
    WHERE staged."runId" = ${runId}
      AND staged."embedding" IS NULL
      AND repo."id" = ${repoId}
      AND activeRun."embeddingModel" = ${model}
      AND active."contentHash" = staged."contentHash"
      AND active."embedding" IS NOT NULL
  `;
}

export async function countStagedChunks(runId: string) {
  const [row] = await prisma.$queryRaw<Array<{ total: number; embedded: number }>>`
    SELECT count(*)::int AS total, count("embedding")::int AS embedded FROM "CodeChunk" WHERE "runId" = ${runId}
  `;
  return row;
}

// Returns how many chunks were embedded; 0 means the run has nothing left to embed.
// Durable job steps pass maxRetries 0 so the job runner, not this process, waits out rate limits.
export async function embedNextBatch(runId: string, maxRetries?: number) {
  const provider = getEmbeddingProvider();
  const pending = await prisma.$queryRaw<Array<{ id: string; filePath: string; language: string; functionName: string | null; content: string }>>`
    SELECT "id", "filePath", "language", "functionName", "content" FROM "CodeChunk"
    WHERE "runId" = ${runId} AND "embedding" IS NULL
    ORDER BY "filePath", "startLine"
    LIMIT ${provider.batchSize}
  `;
  if (pending.length === 0) return 0;

  const embeddings = await provider.embed(pending.map(chunkEmbeddingText), "RETRIEVAL_DOCUMENT", maxRetries);
  if (embeddings.length !== pending.length) {
    throw new Error(`Embedding count mismatch: got ${embeddings.length} for ${pending.length} chunks`);
  }

  const values = pending.map((chunk, index) => Prisma.sql`(${chunk.id}, ${toVectorLiteral(embeddings[index])})`);
  await prisma.$executeRaw`
    UPDATE "CodeChunk" AS chunk SET "embedding" = batch.embedding::vector
    FROM (VALUES ${Prisma.join(values)}) AS batch(id, embedding)
    WHERE chunk."id" = batch.id
  `;

  if (provider.minDelayMs) await sleep(provider.minDelayMs);
  return pending.length;
}

// Flips search to the new run's chunks and drops every other chunk set for the repo in one transaction.
export async function activateRun(runId: string, repoId: string) {
  await prisma.$transaction([
    prisma.repo.update({ where: { id: repoId }, data: { activeIndexRunId: runId } }),
    prisma.$executeRaw`DELETE FROM "CodeChunk" WHERE "repoId" = ${repoId} AND "runId" IS DISTINCT FROM ${runId}`
  ]);
}

// Deliberately low: real embedding cosine similarity for on-topic code/query pairs
// often sits around 0.15-0.3, so this only drops true noise; the LLM prompt is the
// primary defense against answering from weak context.
const MIN_SIMILARITY = 0.1;

export async function searchChunks(repoId: string, query: string, limit = 5) {
  const embedding = await embedText(query, "RETRIEVAL_QUERY");
  const vector = toVectorLiteral(embedding);

  const candidates = await withDbRetry(() => prisma.$queryRaw<Array<{
    filePath: string;
    functionName: string | null;
    content: string;
    startLine: number;
    endLine: number;
    language: string;
    similarity: number;
  }>>`
    SELECT c."filePath", c."functionName", c."content", c."startLine", c."endLine", c."language",
      1 - (c."embedding" <=> ${vector}::vector) AS similarity
    FROM "CodeChunk" c
    JOIN "Repo" r ON r."id" = c."repoId"
    WHERE c."repoId" = ${repoId}
      AND c."runId" IS NOT DISTINCT FROM r."activeIndexRunId"
      AND c."embedding" IS NOT NULL
    ORDER BY c."embedding" <=> ${vector}::vector
    LIMIT ${limit * 3}
  `);

  return candidates.filter((chunk) => Number(chunk.similarity) >= MIN_SIMILARITY).slice(0, limit);
}
