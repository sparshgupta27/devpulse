import { NextResponse } from "next/server";
import { cachedFetch } from "@/lib/redis";
import { prisma } from "@/lib/prisma";
import { searchChunks } from "@/lib/embeddings";
import { answerWithContext } from "@/lib/llm";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

async function getAccessibleRepo(userId: string | null) {
  return prisma.repo.findFirst({
    where: userId
      ? { members: { some: { userId } } }
      : { githubId: { startsWith: "demo-repo-" } },
    orderBy: { connectedAt: "desc" },
    select: { id: true }
  });
}

export async function POST(request: Request) {
  const userId = getSessionUserId();
  const body = (await request.json()) as { query?: string; repoId?: string };
  const query = body.query?.trim();

  if (!query || query.length < 3) {
    return NextResponse.json({ error: "Ask a question with at least 3 characters." }, { status: 400 });
  }
  if (!process.env.OPENAI_API_KEY || !process.env.GROQ_API_KEY) {
    return NextResponse.json({ error: "Add OPENAI_API_KEY and GROQ_API_KEY to .env to enable RAG Q&A." }, { status: 503 });
  }

  const accessibleRepo = await getAccessibleRepo(userId);
  const repoId = body.repoId ?? accessibleRepo?.id;
  if (!repoId || !accessibleRepo || repoId !== accessibleRepo.id) {
    return NextResponse.json({ error: "Connect or seed a repository first." }, { status: 404 });
  }

  const cacheKey = `qa:${repoId}:${query.toLowerCase().replace(/\s+/g, " ").slice(0, 200)}`;
  const response = await cachedFetch(cacheKey, async () => {
    const chunks = await searchChunks(repoId, query, 5);
    if (!chunks.length) {
      return { answer: "No indexed code matched that question. Index the codebase first.", sources: [] };
    }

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
}
