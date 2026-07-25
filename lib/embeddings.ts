import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { CodeChunkInput } from "@/lib/chunker";

export async function embedText(text: string) {
  // Keep embeddings local so Groq is the only external API required by RAG.
  // Feature hashing gives stable vectors with the same pgvector dimension.
  const dimensions = 1536;
  const vector = new Array<number>(dimensions).fill(0);
  const tokens = text
    .toLowerCase()
    .slice(0, 24000)
    .match(/[a-z0-9_$./-]+/g) ?? [];

  for (const token of tokens) {
    const digest = createHash("sha256").update(token).digest();
    const index = digest.readUInt32BE(0) % dimensions;
    const sign = digest[4] % 2 === 0 ? 1 : -1;
    vector[index] += sign;
  }

  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  return magnitude ? vector.map((value) => value / magnitude) : vector;
}

export async function indexCodeChunks(repoId: string, chunks: CodeChunkInput[]) {
  await prisma.codeChunk.deleteMany({ where: { repoId } });

  for (let index = 0; index < chunks.length; index += 20) {
    const batch = chunks.slice(index, index + 20);
    const embeddings = await Promise.all(
      batch.map((chunk) => embedText(`File: ${chunk.filePath}\n\n${chunk.content}`))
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

export async function searchChunks(repoId: string, query: string, limit = 5) {
  const embedding = await embedText(query);
  const vector = `[${embedding.join(",")}]`;

  return prisma.$queryRaw<Array<{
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
    LIMIT ${limit}
  `;
}
