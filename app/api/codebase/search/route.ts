import { NextResponse } from "next/server";
import { cachedFetch } from "@/lib/redis";
import { prisma } from "@/lib/prisma";
import { searchChunks } from "@/lib/embeddings";
import { answerWithContext } from "@/lib/llm";
import { getSessionUserId } from "@/lib/session";
import { rateLimitGuard } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

async function getAccessibleRepo(userId: string | null, requestedRepoId?: string | null) {
  const where = userId
    ? {
        OR: [
          { members: { some: { userId } } },
          { githubId: { startsWith: "demo-repo-" } }
        ]
      }
    : { githubId: { startsWith: "demo-repo-" } };

  if (requestedRepoId && requestedRepoId !== "all") {
    return prisma.repo.findFirst({
      where: { ...where, id: requestedRepoId },
      select: { id: true }
    });
  }

  return null;
}

export async function POST(request: Request) {
  const limited = await rateLimitGuard(request, "codebase-search");
  if (limited) return limited;

  const userId = getSessionUserId();
  const body = (await request.json()) as { query?: string; repoId?: string };
  const query = body.query?.trim();

  if (!query || query.length < 3) {
    return NextResponse.json({ error: "Ask a question with at least 3 characters." }, { status: 400 });
  }
  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json({ error: "Add GEMINI_API_KEY to .env to enable RAG Q&A." }, { status: 503 });
  }
  if (!process.env.GROQ_API_KEY) {
    return NextResponse.json({ error: "Add GROQ_API_KEY to .env to enable RAG Q&A." }, { status: 503 });
  }

  const accessibleRepo = await getAccessibleRepo(userId, body.repoId);
  const repoId = accessibleRepo?.id;
  if (!repoId) {
    return NextResponse.json({ error: "Connect or seed a repository first." }, { status: 404 });
  }

  try {
    // Search isn't cached: an empty/weak result is cheap to recompute and caching
    // it would lock in a stale "nothing found" answer for an hour every time the
    // index, threshold, or prompt changes - exactly the bug that bit us here.
    const chunks = await searchChunks(repoId, query, 5);
    if (!chunks.length) {
      return NextResponse.json({ answer: "No indexed code matched that question. Index the codebase first.", sources: [] });
    }

    const chunkCount = await prisma.codeChunk.count({ where: { repoId } });
    const cacheKey = `qa:${repoId}:${chunkCount}:${query.toLowerCase().replace(/\s+/g, " ").slice(0, 200)}`;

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
    return NextResponse.json({ error: "The Gemini or Groq API rejected the request - check GEMINI_API_KEY and GROQ_API_KEY in .env." }, { status: 502 });
  }
}
