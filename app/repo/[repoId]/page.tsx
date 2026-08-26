import { notFound } from "next/navigation";
import { TopNav } from "@/components/top-nav";
import { RepoWorkspace } from "@/components/repo-workspace";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function RepoPage({ params }: { params: { repoId: string } }) {
  const userId = getSessionUserId();
  const repo = await prisma.repo.findFirst({
    where: {
      id: params.repoId,
      OR: [
        ...(userId ? [{ members: { some: { userId } } }] : []),
        { githubId: { startsWith: "demo-repo-" } }
      ]
    },
    select: { id: true, fullName: true }
  });

  if (!repo) {
    notFound();
  }

  return (
    <main className="min-h-screen">
      <TopNav activeRepoId={repo.id} subtitle={repo.fullName} />
      <RepoWorkspace repoFullName={repo.fullName} repoId={repo.id} />
    </main>
  );
}
