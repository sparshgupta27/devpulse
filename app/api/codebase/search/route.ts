import { NextResponse } from "next/server";
import { cachedFetch } from "@/lib/redis";
import { prisma, withDbRetry } from "@/lib/prisma";
import { EmbeddingQuotaError, getEmbeddingProvider, searchChunks } from "@/lib/embeddings";
import { answerWithContext } from "@/lib/llm";
import { getSessionUserId } from "@/lib/session";
import { findAccessibleRepo } from "@/lib/access";
import { checkRateLimit, clientKey } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const MAX_QUERY_LENGTH = 500;

export async function POST(request: Request) {
  const userId = getSessionUserId();
  const body = (await request.json()) as { query?: string; repoId?: string };
  const query = body.query?.trim();

  if (!query || query.length < 3) {
    return NextResponse.json({ error: "Ask a question with at least 3 characters." }, { status: 400 });
  }
  if (query.length > MAX_QUERY_LENGTH) {
    return NextResponse.json({ error: `Keep questions under ${MAX_QUERY_LENGTH} characters.` }, { status: 400 });
  }

  if (!process.env.GROQ_API_KEY) {
    return NextResponse.json({ error: "Add GROQ_API_KEY to .env to enable RAG Q&A." }, { status: 503 });
  }

  const repo = await findAccessibleRepo(userId, body.repoId, { id: true, activeIndexRunId: true });
  if (!repo) {
    return NextResponse.json({ error: "Connect or seed a repository first." }, { status: 404 });
  }

  const limit = await checkRateLimit("qa", clientKey(request, userId), 20, 600);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many questions. Try again in ${Math.ceil(limit.retryAfterSeconds / 60)} min.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }
  const repoId = repo.id;
  const activeRunId = repo.activeIndexRunId;
  const activeRun = activeRunId
    ? await withDbRetry(() => prisma.indexRun.findUnique({ where: { id: activeRunId }, select: { embeddingModel: true } }))
    : null;
  const currentModel = getEmbeddingProvider().model;
  if (activeRun?.embeddingModel && activeRun.embeddingModel !== currentModel) {
    return NextResponse.json(
      { error: `This repo was indexed with ${activeRun.embeddingModel}, but the server now embeds with ${currentModel}. Re-index to keep answering.` },
      { status: 409 }
    );
  }

  try {
    // Search isn't cached: an empty/weak result is cheap to recompute and caching
    // it would lock in a stale "nothing found" answer for an hour every time the
    // index, threshold, or prompt changes - exactly the bug that bit us here.
    const chunks = await searchChunks(repoId, query, 5);
    if (!chunks.length) {
      return NextResponse.json({ answer: "No indexed code matched that question. Index the codebase first.", sources: [] });
    }

    const cacheKey = `qa:${repoId}:${repo.activeIndexRunId ?? "legacy"}:${query.toLowerCase().replace(/\s+/g, " ").slice(0, 200)}`;

    const response = await cachedFetch(cacheKey, async () => {
      const context = chunks
        .map((chunk, index) => `[${index + 1}] ${chunk.filePath}:${chunk.startLine}-${chunk.endLine}\n\`\`\`${chunk.language}\n${chunk.content}\n\`\`\``)
        .join("\n\n");

      const answer = await answerWithContext(query, context);

      return {
        answer,
        sources: chunks.map((chunk) => ({
          filePath: chunk.filePath,
          startLine: chunk.startLine,
          endLine: chunk.endLine,
          functionName: chunk.functionName,
          similarity: Math.round(Number(chunk.similarity) * 100)
        }))
      };
    }, 3600);

    return NextResponse.json(response);
  } catch (error) {
    console.error("Codebase Q&A failed:", error);
    if (error instanceof EmbeddingQuotaError) {
      return NextResponse.json({ error: "The embedding provider's quota is exhausted right now. Try again later." }, { status: 429 });
    }
    return NextResponse.json({ error: "The answer could not be generated. Check GROQ_API_KEY and the server logs." }, { status: 502 });
  }
}
