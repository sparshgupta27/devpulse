import { NextResponse } from "next/server";
import { findAccessibleRepo } from "@/lib/access";
import { getIndexState } from "@/lib/indexing";
import { withDbRetry } from "@/lib/prisma";
import { startIndexing } from "@/lib/jobs/dispatch";
import { checkRateLimit, clientKey } from "@/lib/rate-limit";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const repo = await findAccessibleRepo(getSessionUserId(), url.searchParams.get("repoId"), { id: true });
  if (!repo) return NextResponse.json({ error: "Connect or seed a repository first." }, { status: 404 });

  return NextResponse.json({ repoId: repo.id, ...(await withDbRetry(() => getIndexState(repo.id))) });
}

export async function POST(request: Request) {
  const userId = getSessionUserId();
  const body = (await request.json()) as { repoId?: string };
  const repo = await findAccessibleRepo(userId, body.repoId, { id: true });
  if (!repo) return NextResponse.json({ error: "Connect or seed a repository first." }, { status: 404 });

  if (!process.env.GROQ_API_KEY) {
    return NextResponse.json({ error: "Add GROQ_API_KEY to .env before indexing." }, { status: 503 });
  }

  const limit = await checkRateLimit("index", clientKey(request, userId), 6, 600);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many indexing requests. Try again in ${Math.ceil(limit.retryAfterSeconds / 60)} min.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const { run, started } = await startIndexing(repo.id);

  return NextResponse.json({ status: "in_progress", repoId: repo.id, run, alreadyRunning: !started });
}
