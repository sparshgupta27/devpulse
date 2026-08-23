import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { CodeChunkInput } from "@/lib/chunker";

const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 1536;

function normalize(vector: number[]) {
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  return magnitude ? vector.map((value) => value / magnitude) : vector;
}

// Used only when GEMINI_API_KEY is not configured, so Code Q&A still works
// without a second API key. Real embeddings (below) give much better retrieval.
function hashEmbed(text: string) {
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  const tokens = text.toLowerCase().slice(0, 24000).match(/[a-z0-9_$./-]+/g) ?? [];

  for (const token of tokens) {
    const digest = createHash("sha256").update(token).digest();
    const index = digest.readUInt32BE(0) % EMBEDDING_DIMENSIONS;
    const sign = digest[4] % 2 === 0 ? 1 : -1;
    vector[index] += sign;
  }

  return normalize(vector);
}

type GeminiTaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Gemini's 429 body includes a RetryInfo detail telling us exactly how long
// to back off (e.g. "38s") - prefer that over guessing.
function parseRetryDelayMs(body: string): number | null {
  try {
    const details = JSON.parse(body)?.error?.details as Array<{ "@type"?: string; retryDelay?: string }> | undefined;
    const retryDelay = details?.find((detail) => detail["@type"]?.includes("RetryInfo"))?.retryDelay;
    const seconds = retryDelay ? Number(retryDelay.replace(/s$/, "")) : NaN;
    return Number.isFinite(seconds) ? seconds * 1000 : null;
  } catch {
    return null;
  }
}

const MAX_RATE_LIMIT_RETRIES = 3;

async function geminiEmbedBatch(texts: string[], taskType: GeminiTaskType, attempt = 0): Promise<number[][]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return texts.map(hashEmbed);

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:batchEmbedContents?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requests: texts.map((text) => ({
          model: `models/${EMBEDDING_MODEL}`,
          content: { parts: [{ text: text.slice(0, 24000) }] },
          taskType,
          outputDimensionality: EMBEDDING_DIMENSIONS
        }))
      })
    }
  );

  if (response.status === 429 && attempt < MAX_RATE_LIMIT_RETRIES) {
    const retryDelayMs = parseRetryDelayMs(await response.text()) ?? 15000 * (attempt + 1);
    await sleep(retryDelayMs);
    return geminiEmbedBatch(texts, taskType, attempt + 1);
  }

  if (!response.ok) {
    throw new Error(`Gemini embeddings request failed (${response.status}): ${await response.text()}`);
  }

  const data = (await response.json()) as { embeddings: Array<{ values: number[] }> };
  return data.embeddings.map((item) => normalize(item.values));
}

export async function embedText(text: string, taskType: GeminiTaskType = "RETRIEVAL_DOCUMENT") {
  const [embedding] = await geminiEmbedBatch([text], taskType);
  return embedding;
}

export async function indexCodeChunks(repoId: string, chunks: CodeChunkInput[]) {
  await prisma.codeChunk.deleteMany({ where: { repoId } });

  for (let index = 0; index < chunks.length; index += 20) {
    // Gemini's free tier allows 100 embedContent calls/minute; a 20-item batch
    // counts as 20, so pace batches ~13s apart to mostly avoid 429s rather
    // than relying solely on the reactive retry below.
    if (index > 0) await sleep(13000);

    const batch = chunks.slice(index, index + 20);
    const embeddings = await geminiEmbedBatch(
      batch.map((chunk) => `File: ${chunk.filePath}\n\n${chunk.content}`),
      "RETRIEVAL_DOCUMENT"
    );

    for (let item = 0; item < batch.length; item += 1) {
      const chunk = batch[item];
      const embedding = embeddings[item];
      const vector = `[${embedding.join(",")}]`;

      await prisma.$executeRaw`
        INSERT INTO "CodeChunk" ("id", "repoId", "filePath", "functionName", "content", "startLine", "endLine", "language", "embedding")
        VALUES (${randomUUID()}, ${repoId}, ${chunk.filePath}, ${chunk.functionName ?? null}, ${chunk.content}, ${chunk.startLine}, ${chunk.endLine}, ${chunk.language}, ${vector}::vector)
      `;
    }
  }
}

// Deliberately low: real embedding cosine similarity for on-topic code/query
// pairs commonly sits well under what intuition suggests (often 0.15-0.3),
// so a stricter floor here was filtering out genuinely relevant chunks. This
// only exists to drop true noise (pgvector always returns *a* nearest
// neighbor); the LLM's own instructions are the primary defense against
// answering confidently from weak context.
const MIN_SIMILARITY = 0.1;

export async function searchChunks(repoId: string, query: string, limit = 5) {
  const embedding = await embedText(query, "RETRIEVAL_QUERY");
  const vector = `[${embedding.join(",")}]`;

  const candidates = await prisma.$queryRaw<Array<{
    filePath: string;
    functionName: string | null;
    content: string;
    startLine: number;
    endLine: number;
    language: string;
    similarity: number;
  }>>`
    SELECT "filePath", "functionName", content, "startLine", "endLine", language,
      1 - (embedding <=> ${vector}::vector) AS similarity
    FROM "CodeChunk"
    WHERE "repoId" = ${repoId} AND embedding IS NOT NULL
    ORDER BY embedding <=> ${vector}::vector
    LIMIT ${limit * 3}
  `;

  return candidates.filter((chunk) => Number(chunk.similarity) >= MIN_SIMILARITY).slice(0, limit);
}
