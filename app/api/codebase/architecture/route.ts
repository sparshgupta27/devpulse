import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { getGroqClient } from "@/lib/llm";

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
      select: { id: true, fullName: true }
    });
  }

  return null;
}

export async function POST(request: Request) {
  const userId = getSessionUserId();
  const body = (await request.json()) as { repoId?: string; path?: string };
  const repoId = body.repoId;
  const path = body.path || "";

  if (!repoId || repoId === "all") {
    return NextResponse.json({ error: "Please select a specific repository." }, { status: 400 });
  }

  const accessibleRepo = await getAccessibleRepo(userId, repoId);
  if (!accessibleRepo) {
    return NextResponse.json({ error: "Repository not found or unauthorized." }, { status: 404 });
  }

  if (!process.env.GROQ_API_KEY) {
    return NextResponse.json({ error: "Add GROQ_API_KEY to .env to enable AI features." }, { status: 503 });
  }

  // Fetch up to 15 chunks from this path to understand the structure
  const chunks = await prisma.codeChunk.findMany({
    where: {
      repoId: accessibleRepo.id,
      filePath: { startsWith: path }
    },
    select: { filePath: true, content: true },
    take: 15
  });

  if (chunks.length === 0) {
    return NextResponse.json({ error: "No code chunks found in this path." }, { status: 404 });
  }

  const prompt = `You are a software architect. I will give you a list of files from the repository ${accessibleRepo.fullName} in the path "${path}".
  Your task is to generate a Mermaid.js diagram illustrating the high-level architecture or relationships between these components.
  - ONLY output valid Mermaid.js syntax inside a \`\`\`mermaid code block.
  - Do NOT output any other text or explanation.
  - Use graph TD or graph LR.
  - Connect related files/concepts.
  
  Files Context:
  ${chunks.map((c) => `File: ${c.filePath}\nSnippet: ${c.content.slice(0, 200)}...`).join("\n\n")}`;

  try {
    const groq = getGroqClient();
    const completion = await groq.chat.completions.create({
      messages: [{ role: "user", content: prompt }],
      model: "llama3-8b-8192",
      temperature: 0.2,
      max_tokens: 1024
    });

    const output = completion.choices[0]?.message?.content || "";
    
    // Extract mermaid block
    const match = output.match(/```mermaid\n([\s\S]*?)```/);
    const mermaidCode = match ? match[1].trim() : output.replace(/```mermaid/g, "").replace(/```/g, "").trim();

    return NextResponse.json({ mermaid: mermaidCode });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
