import OpenAI from "openai";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { CodeChunkInput } from "@/lib/chunker";

function getOpenAIClient() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not configured.");
  return new OpenAI({ apiKey });
}

export async function embedText(text: string) {
  const response = await getOpenAIClient().embeddings.create({
    model: "text-embedding-3-small",
    input: text.slice(0, 24000)
  });
  return response.data[0]?.embedding ?? [];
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
