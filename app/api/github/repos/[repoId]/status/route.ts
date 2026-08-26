import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

// Not rate limited: the connector polls this every 2s while a backfill runs -
// a cheap DB read, not an external API call.
export async function GET(
  _request: Request,
  { params }: { params: { repoId: string } }
) {
  const userId = getSessionUserId();
  if (!userId) return NextResponse.json({ message: "Not authenticated." }, { status: 401 });

  const repo = await prisma.repo.findFirst({
    where: { id: params.repoId, members: { some: { userId } } },
    select: {
      backfillStatus: true,
      _count: { select: { fileChanges: true, pullRequests: true } }
    }
  });

  if (!repo) return NextResponse.json({ message: "Repository not found." }, { status: 404 });

  return NextResponse.json({
    status: repo.backfillStatus,
    fileChanges: repo._count.fileChanges,
    pullRequests: repo._count.pullRequests
  });
}
