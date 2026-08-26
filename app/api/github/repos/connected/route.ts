import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { rateLimitGuard } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = await rateLimitGuard(request, "github-repos-connected");
  if (limited) return limited;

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
