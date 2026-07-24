import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { fetchGitHubRepos } from "@/lib/github";
import {
  fetchGitHubCommitFiles,
  fetchGitHubCommits,
  fetchGitHubPullRequests,
  installGitHubWebhook
} from "@/lib/github";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const userId = getSessionUserId();

  if (!userId) {
    return NextResponse.json({ message: "Not authenticated." }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { githubAccessToken: true }
  });

  if (!user?.githubAccessToken) {
    return NextResponse.json({ message: "GitHub account not connected." }, { status: 401 });
  }

  const repos = await fetchGitHubRepos(user.githubAccessToken);

  return NextResponse.json({
    repos: repos.map((repo) => ({
      githubId: String(repo.id),
      owner: repo.owner.login,
      name: repo.name,
      fullName: repo.full_name,
      private: repo.private
    }))
  });
}

export async function POST(request: NextRequest) {
  const userId = getSessionUserId();

  if (!userId) {
    return NextResponse.json({ message: "Not authenticated." }, { status: 401 });
  }

  const body = (await request.json()) as {
    githubId?: string;
    owner?: string;
    name?: string;
    fullName?: string;
    private?: boolean;
  };

  if (!body.githubId || !body.owner || !body.name || !body.fullName) {
    return NextResponse.json({ message: "Repository payload is incomplete." }, { status: 400 });
  }

  const repo = await prisma.repo.upsert({
    where: { githubId: body.githubId },
    create: {
      githubId: body.githubId,
      owner: body.owner,
      name: body.name,
      fullName: body.fullName,
      private: Boolean(body.private)
    },
    update: {
      owner: body.owner,
      name: body.name,
      fullName: body.fullName,
      private: Boolean(body.private),
      backfillStatus: "pending"
    }
  });

  await prisma.repoMember.upsert({
    where: {
      userId_repoId: {
        userId,
        repoId: repo.id
      }
    },
    create: {
      userId,
      repoId: repo.id,
      role: "owner"
    },
    update: {
      role: "owner"
    }
  });

  let webhookInstalled = false;
  let webhookError: string | null = null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { githubAccessToken: true }
  });

  if (user?.githubAccessToken && process.env.GITHUB_WEBHOOK_SECRET) {
    try {
      const webhookId = await installGitHubWebhook(body.owner, body.name, user.githubAccessToken);
      await prisma.repo.update({ where: { id: repo.id }, data: { webhookId } });
      webhookInstalled = true;
    } catch (error) {
      webhookError = error instanceof Error ? error.message : "Webhook installation failed.";
      console.error("GitHub webhook installation failed:", error);
    }
  } else {
    webhookError = "GITHUB_WEBHOOK_SECRET is not configured.";
  }

  if (user?.githubAccessToken) {
    void backfillRepo(repo.id, body.owner, body.name, user.githubAccessToken);
  }

  return NextResponse.json({
    status: "connected",
    repo,
    webhookInstalled,
    webhookError,
    message: "Repository connected. Historical data is importing in the background."
  });
}

async function backfillRepo(repoId: string, owner: string, name: string, token: string) {
  try {
    await prisma.repo.update({ where: { id: repoId }, data: { backfillStatus: "in_progress" } });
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
    }

    await prisma.repo.update({ where: { id: repoId }, data: { backfillStatus: "complete" } });
  } catch (error) {
    console.error(`GitHub backfill failed for ${owner}/${name}:`, error);
    await prisma.repo.update({ where: { id: repoId }, data: { backfillStatus: "failed" } });
  }
}
