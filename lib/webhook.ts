import { createHmac, timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type GitHubRepository = {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  owner: {
    login: string;
  };
};

type PushPayload = {
  ref: string;
  repository: GitHubRepository;
  commits: Array<{
    id: string;
    timestamp: string;
    author?: {
      username?: string;
      name?: string;
    };
    added?: string[];
    modified?: string[];
    removed?: string[];
  }>;
};

type PullRequestPayload = {
  action: string;
  repository: GitHubRepository;
  pull_request: {
    id: number;
    number: number;
    title: string;
    state: string;
    user: {
      login: string;
    };
    created_at: string;
    merged_at: string | null;
    closed_at: string | null;
    additions?: number;
    deletions?: number;
    changed_files?: number;
  };
};

type PullRequestReviewPayload = {
  repository: GitHubRepository;
  pull_request: {
    number: number;
    user?: { login: string };
  };
  review: {
    submitted_at: string | null;
    user?: { login: string } | null;
  };
};

function safeEqual(value: string, expected: string) {
  const valueBuffer = Buffer.from(value);
  const expectedBuffer = Buffer.from(expected);

  return valueBuffer.length === expectedBuffer.length && timingSafeEqual(valueBuffer, expectedBuffer);
}

export function verifyGitHubSignature(body: string, signature: string | null) {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;

  if (!secret) {
    return false;
  }

  if (!signature?.startsWith("sha256=")) {
    return false;
  }

  const expected = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
  return safeEqual(signature, expected);
}

export function isGitHubWebhookConfigured() {
  return Boolean(process.env.GITHUB_WEBHOOK_SECRET);
}

async function upsertRepo(repository: GitHubRepository) {
  return prisma.repo.upsert({
    where: {
      githubId: String(repository.id)
    },
    create: {
      githubId: String(repository.id),
      owner: repository.owner.login,
      name: repository.name,
      fullName: repository.full_name,
      private: repository.private
    },
    update: {
      owner: repository.owner.login,
      name: repository.name,
      fullName: repository.full_name,
      private: repository.private
    }
  });
}

export async function storeGitHubEvent(event: string, deliveryId: string | null, payload: unknown) {
  const repository = (payload as { repository?: GitHubRepository }).repository;

  if (!repository) {
    return null;
  }

  const repo = await upsertRepo(repository);

  try {
    await prisma.gitHubEvent.create({
      data: {
        repoId: repo.id,
        type: event,
        githubId: deliveryId,
        payload: payload as object
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { repo, duplicate: true };
    }
    throw error;
  }

  return { repo, duplicate: false };
}

export async function ingestPush(payload: PushPayload) {
  const repo = await upsertRepo(payload.repository);
  const changes = payload.commits.flatMap((commit) => {
    const authorLogin = commit.author?.username ?? commit.author?.name ?? "unknown";
    const changedAt = new Date(commit.timestamp);
    const paths = [...(commit.added ?? []), ...(commit.modified ?? []), ...(commit.removed ?? [])];

    return paths.map((path) => ({
      repoId: repo.id,
      path,
      authorLogin,
      commitSha: commit.id,
      changedAt
    }));
  });

  if (changes.length > 0) {
    await prisma.fileChange.createMany({
      data: changes,
      skipDuplicates: true
    });
  }

  return { repo, changes: changes.length };
}

export async function ingestPullRequest(payload: PullRequestPayload) {
  const repo = await upsertRepo(payload.repository);
  const pr = payload.pull_request;

  return prisma.pullRequest.upsert({
    where: {
      repoId_number: {
        repoId: repo.id,
        number: pr.number
      }
    },
    create: {
      repoId: repo.id,
      githubId: String(pr.id),
      number: pr.number,
      title: pr.title,
      authorLogin: pr.user.login,
      state: pr.state,
      openedAt: new Date(pr.created_at),
      mergedAt: pr.merged_at ? new Date(pr.merged_at) : null,
      closedAt: pr.closed_at ? new Date(pr.closed_at) : null,
      additions: pr.additions ?? 0,
      deletions: pr.deletions ?? 0,
      changedFiles: pr.changed_files ?? 0
    },
    update: {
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

export async function ingestPullRequestReview(payload: PullRequestReviewPayload) {
  const repo = await upsertRepo(payload.repository);

  // A PR author reviewing their own PR isn't a first review (matches the historical backfill).
  const reviewer = payload.review.user?.login;
  if (reviewer && reviewer === payload.pull_request.user?.login) return { count: 0 };

  const submittedAt = payload.review.submitted_at ? new Date(payload.review.submitted_at) : new Date();

  return prisma.pullRequest.updateMany({
    where: {
      repoId: repo.id,
      number: payload.pull_request.number,
      firstReviewedAt: null
    },
    data: {
      firstReviewedAt: submittedAt
    }
  });
}
