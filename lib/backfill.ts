import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { mapWithConcurrency } from "@/lib/concurrency";
import { fetchGitHubCommitFiles, fetchGitHubCommits, githubGraphQL } from "@/lib/github";
import { prisma, withDbRetry } from "@/lib/prisma";

const BACKFILL_DAYS = 90;
const PR_PAGE_SIZE = 50;
const MAX_PR_PAGES = 20;
const COMMIT_FILE_CONCURRENCY = 8;
const WRITE_BATCH = 100;

type PullRequestNode = {
  databaseId: number;
  number: number;
  title: string;
  state: "OPEN" | "CLOSED" | "MERGED";
  createdAt: string;
  mergedAt: string | null;
  closedAt: string | null;
  additions: number;
  deletions: number;
  changedFiles: number;
  author: { login: string } | null;
  reviews: { nodes: Array<{ submittedAt: string | null; author: { login: string } | null }> };
};

type PullRequestsPage = {
  repository: {
    pullRequests: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: PullRequestNode[] };
  } | null;
};

export type PullRequestRow = {
  githubId: string;
  number: number;
  title: string;
  authorLogin: string;
  state: "open" | "closed";
  openedAt: Date;
  firstReviewedAt: Date | null;
  mergedAt: Date | null;
  closedAt: Date | null;
  additions: number;
  deletions: number;
  changedFiles: number;
};

// The REST list endpoint omits additions/deletions and reviews; GraphQL returns both in one paged query.
const PULL_REQUESTS_QUERY = `
  query ($owner: String!, $name: String!, $cursor: String, $pageSize: Int!) {
    repository(owner: $owner, name: $name) {
      pullRequests(first: $pageSize, after: $cursor, orderBy: { field: CREATED_AT, direction: DESC }) {
        pageInfo { hasNextPage endCursor }
        nodes {
          databaseId number title state createdAt mergedAt closedAt additions deletions changedFiles
          author { login }
          reviews(first: 20) { nodes { submittedAt author { login } } }
        }
      }
    }
  }
`;

export function toPullRequestRow(node: PullRequestNode): PullRequestRow {
  const authorLogin = node.author?.login ?? "ghost";
  // The first review by someone other than the author; self-reviews aren't review latency.
  const firstReview = node.reviews.nodes
    .filter((review) => review.submittedAt && review.author?.login !== authorLogin)
    .map((review) => review.submittedAt!)
    .sort()[0];

  return {
    githubId: String(node.databaseId),
    number: node.number,
    title: node.title,
    authorLogin,
    state: node.state === "OPEN" ? "open" : "closed",
    openedAt: new Date(node.createdAt),
    firstReviewedAt: firstReview ? new Date(firstReview) : null,
    mergedAt: node.mergedAt ? new Date(node.mergedAt) : null,
    closedAt: node.closedAt ? new Date(node.closedAt) : null,
    additions: node.additions,
    deletions: node.deletions,
    changedFiles: node.changedFiles
  };
}

export async function fetchRecentPullRequests(owner: string, name: string, token: string, days = BACKFILL_DAYS) {
  const since = Date.now() - days * 24 * 60 * 60 * 1000;
  const rows: PullRequestRow[] = [];
  let cursor: string | null = null;

  for (let page = 0; page < MAX_PR_PAGES; page += 1) {
    const data: PullRequestsPage = await githubGraphQL<PullRequestsPage>(
      PULL_REQUESTS_QUERY,
      { owner, name, cursor, pageSize: PR_PAGE_SIZE },
      token
    );
    const connection = data.repository?.pullRequests;
    if (!connection) throw new Error(`Repository ${owner}/${name} was not found or is not accessible.`);

    for (const node of connection.nodes) {
      if (new Date(node.createdAt).getTime() < since) return rows;
      rows.push(toPullRequestRow(node));
    }

    if (!connection.pageInfo.hasNextPage) break;
    cursor = connection.pageInfo.endCursor;
  }

  return rows;
}

async function upsertPullRequests(repoId: string, rows: PullRequestRow[]) {
  for (let index = 0; index < rows.length; index += WRITE_BATCH) {
    const values = rows.slice(index, index + WRITE_BATCH).map(
      (pr) => Prisma.sql`(${randomUUID()}, ${repoId}, ${pr.githubId}, ${pr.number}, ${pr.title}, ${pr.authorLogin}, ${pr.state},
        ${pr.openedAt}, ${pr.firstReviewedAt}, ${pr.mergedAt}, ${pr.closedAt}, ${pr.additions}, ${pr.deletions}, ${pr.changedFiles})`
    );

    await withDbRetry(
      () => prisma.$executeRaw`
        INSERT INTO "PullRequest" ("id", "repoId", "githubId", "number", "title", "authorLogin", "state",
          "openedAt", "firstReviewedAt", "mergedAt", "closedAt", "additions", "deletions", "changedFiles")
        VALUES ${Prisma.join(values)}
        ON CONFLICT ("repoId", "number") DO UPDATE SET
          "githubId" = EXCLUDED."githubId",
          "title" = EXCLUDED."title",
          "state" = EXCLUDED."state",
          "mergedAt" = EXCLUDED."mergedAt",
          "closedAt" = EXCLUDED."closedAt",
          "additions" = EXCLUDED."additions",
          "deletions" = EXCLUDED."deletions",
          "changedFiles" = EXCLUDED."changedFiles",
          "firstReviewedAt" = LEAST("PullRequest"."firstReviewedAt", EXCLUDED."firstReviewedAt")
      `
    );
  }
}

type FileChangeRow = {
  path: string;
  authorLogin: string;
  commitSha: string;
  changedAt: Date;
  additions: number;
  deletions: number;
};

async function upsertFileChanges(repoId: string, rows: FileChangeRow[]) {
  // One statement can't touch the same conflict key twice, so collapse duplicates first.
  const unique = [...new Map(rows.map((row) => [`${row.path}\u0000${row.commitSha}`, row])).values()];

  for (let index = 0; index < unique.length; index += WRITE_BATCH) {
    const values = unique.slice(index, index + WRITE_BATCH).map(
      (change) => Prisma.sql`(${randomUUID()}, ${repoId}, ${change.path}, ${change.authorLogin}, ${change.commitSha},
        ${change.changedAt}, ${change.additions}, ${change.deletions})`
    );

    await withDbRetry(
      () => prisma.$executeRaw`
        INSERT INTO "FileChange" ("id", "repoId", "path", "authorLogin", "commitSha", "changedAt", "additions", "deletions")
        VALUES ${Prisma.join(values)}
        ON CONFLICT ("repoId", "path", "commitSha") DO UPDATE SET
          "authorLogin" = EXCLUDED."authorLogin",
          "changedAt" = EXCLUDED."changedAt",
          "additions" = EXCLUDED."additions",
          "deletions" = EXCLUDED."deletions"
      `
    );
  }
}

export async function backfillRepo(repoId: string, owner: string, name: string, token: string) {
  await prisma.repo.update({ where: { id: repoId }, data: { backfillStatus: "in_progress" } });

  try {
    await upsertPullRequests(repoId, await fetchRecentPullRequests(owner, name, token));

    const commits = await fetchGitHubCommits(owner, name, token, BACKFILL_DAYS);
    const changesPerCommit = await mapWithConcurrency(commits, COMMIT_FILE_CONCURRENCY, async (commit) => {
      const authorLogin = commit.author?.login ?? commit.commit.author?.name ?? "unknown";
      const changedAt = commit.commit.author?.date ? new Date(commit.commit.author.date) : new Date();
      try {
        const files = await fetchGitHubCommitFiles(owner, name, commit.sha, token);
        return files.map((file) => ({
          path: file.filename,
          authorLogin,
          commitSha: commit.sha,
          changedAt,
          additions: file.additions,
          deletions: file.deletions
        }));
      } catch (error) {
        console.error(`Failed to backfill files for commit ${commit.sha}:`, error);
        return [];
      }
    });
    await upsertFileChanges(repoId, changesPerCommit.flat());

    await prisma.repo.update({ where: { id: repoId }, data: { backfillStatus: "complete" } });
  } catch (error) {
    await prisma.repo.update({ where: { id: repoId }, data: { backfillStatus: "failed" } });
    throw error;
  }
}
