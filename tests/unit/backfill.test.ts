import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchRecentPullRequests, toPullRequestRow } from "@/lib/backfill";

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

function prNode(overrides: Record<string, unknown> = {}) {
  return {
    databaseId: 101,
    number: 7,
    title: "Add retries",
    state: "MERGED",
    createdAt: daysAgo(3),
    mergedAt: daysAgo(1),
    closedAt: daysAgo(1),
    additions: 120,
    deletions: 30,
    changedFiles: 4,
    author: { login: "alice" },
    reviews: { nodes: [] },
    ...overrides
  };
}

function graphqlResponse(nodes: unknown[], hasNextPage = false, endCursor: string | null = null) {
  return new Response(JSON.stringify({ data: { repository: { pullRequests: { pageInfo: { hasNextPage, endCursor }, nodes } } } }), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("toPullRequestRow", () => {
  it("keeps real size stats and maps merged/closed PRs to the closed state", () => {
    const row = toPullRequestRow(prNode() as never);

    expect(row).toMatchObject({ githubId: "101", number: 7, authorLogin: "alice", state: "closed", additions: 120, deletions: 30, changedFiles: 4 });
    expect(toPullRequestRow(prNode({ state: "OPEN" }) as never).state).toBe("open");
  });

  it("uses the earliest submitted review by someone other than the author", () => {
    const row = toPullRequestRow(
      prNode({
        reviews: {
          nodes: [
            { submittedAt: "2026-01-02T10:00:00Z", author: { login: "alice" } },
            { submittedAt: null, author: { login: "bob" } },
            { submittedAt: "2026-01-03T09:00:00Z", author: { login: "carol" } },
            { submittedAt: "2026-01-02T12:00:00Z", author: { login: "bob" } }
          ]
        }
      }) as never
    );

    expect(row.firstReviewedAt?.toISOString()).toBe("2026-01-02T12:00:00.000Z");
  });

  it("leaves firstReviewedAt empty when only the author reviewed, and handles deleted accounts", () => {
    const selfReviewed = toPullRequestRow(prNode({ reviews: { nodes: [{ submittedAt: daysAgo(2), author: { login: "alice" } }] } }) as never);
    const ghost = toPullRequestRow(prNode({ author: null }) as never);

    expect(selfReviewed.firstReviewedAt).toBeNull();
    expect(ghost.authorLogin).toBe("ghost");
  });
});

describe("fetchRecentPullRequests", () => {
  it("follows the cursor across pages and stops at the first PR older than the window", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(graphqlResponse([prNode({ number: 3 }), prNode({ number: 2 })], true, "cursor-1"))
      .mockResolvedValueOnce(graphqlResponse([prNode({ number: 1, createdAt: daysAgo(5) }), prNode({ number: 0, createdAt: daysAgo(120) })], true, "cursor-2"));
    vi.stubGlobal("fetch", fetchMock);

    const rows = await fetchRecentPullRequests("octo", "repo", "token", 90);

    expect(rows.map((row) => row.number)).toEqual([3, 2, 1]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(secondBody.variables).toMatchObject({ owner: "octo", name: "repo", cursor: "cursor-1" });
  });

  it("surfaces GraphQL errors instead of importing nothing silently", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ errors: [{ message: "Bad credentials" }] }), { status: 200 }))
    );

    await expect(fetchRecentPullRequests("octo", "repo", "token")).rejects.toThrow(/Bad credentials/);
  });

  it("reports an inaccessible repository clearly", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { repository: null } }), { status: 200 })));

    await expect(fetchRecentPullRequests("octo", "missing", "token")).rejects.toThrow(/not found or is not accessible/);
  });
});
