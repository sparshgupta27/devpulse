import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const userId = getSessionUserId();

  const repos = await prisma.repo.findMany({
    where: userId
      ? {
          OR: [
            { members: { some: { userId } } },
            { githubId: { startsWith: "demo-repo-" } }
          ]
        }
      : {
          githubId: {
            startsWith: "demo-repo-"
          }
        },
    orderBy: { connectedAt: "desc" },
    select: {
      id: true,
      fullName: true,
      owner: true,
      name: true,
      backfillStatus: true
    }
  });

  return NextResponse.json({ repos });
}
