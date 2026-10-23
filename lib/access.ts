import type { Prisma } from "@prisma/client";
import { prisma, withDbRetry } from "@/lib/prisma";

export const DEMO_REPO_PREFIX = "demo-repo-";

// Signed-in users see repos they're members of; everyone sees the public demo repos.
export function accessibleRepoWhere(userId: string | null): Prisma.RepoWhereInput {
  const demo: Prisma.RepoWhereInput = { githubId: { startsWith: DEMO_REPO_PREFIX } };
  return userId ? { OR: [{ members: { some: { userId } } }, demo] } : demo;
}

export async function findAccessibleRepo<S extends Prisma.RepoSelect>(
  userId: string | null,
  repoId: string | null | undefined,
  select: S
) {
  if (!repoId || repoId === "all") return null;
  return withDbRetry(
    () =>
      prisma.repo.findFirst({
        where: { AND: [accessibleRepoWhere(userId), { id: repoId }] },
        select
      }) as Promise<Prisma.RepoGetPayload<{ select: S }> | null>
  );
}
