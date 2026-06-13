import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { fetchGitHubRepos } from "@/lib/github";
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
      private: Boolean(body.private)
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

  return NextResponse.json({ status: "connected", repo });
}
