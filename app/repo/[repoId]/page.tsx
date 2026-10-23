import { notFound } from "next/navigation";
import { TopNav } from "@/components/top-nav";
import { RepoWorkspace } from "@/components/repo-workspace";
import { findAccessibleRepo } from "@/lib/access";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function RepoPage({ params }: { params: { repoId: string } }) {
  const repo = await findAccessibleRepo(getSessionUserId(), params.repoId, { id: true, fullName: true });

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
