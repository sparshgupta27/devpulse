import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { fetchGitHubRepos } from "@/lib/github";
import {
  installGitHubWebhook
} from "@/lib/github";
import { enqueueGitHubEvent } from "@/lib/queue";
import { getSessionUserId } from "@/lib/session";
import { rateLimitGuard } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const limited = await rateLimitGuard(request, "github-repos-list");
  if (limited) return limited;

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
  const limited = await rateLimitGuard(request, "github-repos-connect");
  if (limited) return limited;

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
    await enqueueGitHubEvent({
      type: "backfill",
      repoId: repo.id,
      owner: body.owner,
      repo: body.name
    });
  }

  return NextResponse.json({
    status: "connected",
    repo,
    webhookInstalled,
    webhookError,
    message: "Repository connected. Historical data is importing in the background."
  });
}
