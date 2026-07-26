import { prisma } from "@/lib/prisma";
import {
  fetchGitHubCommitFiles,
  fetchGitHubCommits,
  fetchGitHubPullRequests
} from "@/lib/github";

export async function backfillRepo(repoId: string, owner: string, name: string, token: string) {
  await prisma.repo.update({ where: { id: repoId }, data: { backfillStatus: "in_progress" } });

  try {
    const pullRequests = await fetchGitHubPullRequests(owner, name, token);
    for (const pr of pullRequests) {
      await prisma.pullRequest.upsert({
        where: { repoId_number: { repoId, number: pr.number } },
        create: {
          repoId,
          githubId: pr.node_id,
          number: pr.number,
          title: pr.title,
          authorLogin: pr.user.login,
          state: pr.state,
          openedAt: new Date(pr.created_at),
          firstReviewedAt: null,
          mergedAt: pr.merged_at ? new Date(pr.merged_at) : null,
          closedAt: pr.closed_at ? new Date(pr.closed_at) : null,
          additions: pr.additions ?? 0,
          deletions: pr.deletions ?? 0,
          changedFiles: pr.changed_files ?? 0
        },
        update: {
          githubId: pr.node_id,
          title: pr.title,
          state: pr.state,
          mergedAt: pr.merged_at ? new Date(pr.merged_at) : null,
          closedAt: pr.closed_at ? new Date(pr.closed_at) : null,
          additions: pr.additions ?? 0,
          deletions: pr.deletions ?? 0,
          changedFiles: pr.changed_files ?? 0
        }
      });
    }

    const commits = await fetchGitHubCommits(owner, name, token);
    for (const commit of commits) {
      const authorLogin = commit.author?.login ?? commit.commit.author?.name ?? "unknown";
      const changedAt = commit.commit.author?.date ? new Date(commit.commit.author.date) : new Date();
      try {
        const files = await fetchGitHubCommitFiles(owner, name, commit.sha, token);

        for (const file of files) {
          await prisma.fileChange.upsert({
            where: { repoId_path_commitSha: { repoId, path: file.filename, commitSha: commit.sha } },
            create: {
              repoId,
              path: file.filename,
              authorLogin,
              commitSha: commit.sha,
              changedAt,
              additions: file.additions,
              deletions: file.deletions
            },
            update: {
              authorLogin,
              changedAt,
              additions: file.additions,
              deletions: file.deletions
            }
          });
        }
      } catch (error) {
        console.error(`Failed to backfill files for commit ${commit.sha}:`, error);
      }
    }

    await prisma.repo.update({ where: { id: repoId }, data: { backfillStatus: "complete" } });
  } catch (error) {
    await prisma.repo.update({ where: { id: repoId }, data: { backfillStatus: "failed" } });
    throw error;
  }
}
