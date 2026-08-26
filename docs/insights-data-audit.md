# Insights data audit

Answers the three Phase 0 questions before any frontend work starts.

## 1. Which webhook events do we subscribe to and persist?

`lib/github.ts` (`installGitHubWebhook`) registers exactly three events when a repo is
connected, and `app/api/github/webhook/route.ts` (`supportedEvents`) accepts the same
three and drops anything else before it reaches storage:

- `push`
- `pull_request`
- `pull_request_review`

All three are wired end-to-end: webhook route → `storeGitHubEvent` (raw `GitHubEvent`
row) → `enqueueGitHubEvent` (BullMQ) → `workers/github.worker.ts` → `lib/webhook.ts`
(`ingestPush` / `ingestPullRequest` / `ingestPullRequestReview`), which write the
normalized `PullRequest` and `FileChange` rows the queries below read.

`pull_request_review_comment` and `issues` are not subscribed. Nothing in this plan
needs them (no comment-level or issue-level question below), so there is no gap here.

## 2. What columns actually exist on the persisted event rows?

`prisma/schema.prisma` — `PullRequest`:

`repoId, number, title, authorLogin, state, openedAt, firstReviewedAt, mergedAt, closedAt, additions, deletions, changedFiles`

`firstReviewedAt` is already populated by `ingestPullRequestReview` (first review only,
via a conditional `updateMany` that only touches rows where it's still `null`). This
means PR timestamps *and* first-review timestamps are both available without adding a
new webhook subscription.

There is **no per-PR file list** — `changedFiles` is a count, not a set of paths, and
there is no join table between `PullRequest` and `FileChange`. This matters for
question 3 below.

## 3. Do we store per-commit changed file paths?

Yes. `ingestPush` flattens `commits[].added/modified/removed` into `FileChange` rows
(`path, authorLogin, commitSha, changedAt, additions, deletions`), deduplicated on
`(repoId, path, commitSha)`. `lib/backfill.ts` populates the same table from the REST
API for the 90-day history import on repo connect. So file-level ownership questions
are answered from `FileChange` directly.

## Question → data requirement map (revised)

| Question | Needs | Status |
|---|---|---|
| This week | `push` + `pull_request` | Available — ship as specified |
| Stalled PRs | `pull_request` timestamps | Available — ship as specified |
| Review latency | `pull_request_review` (`firstReviewedAt`) | Available, **with one adjustment** (see below) |
| Single-owner files | `FileChange.path` + `authorLogin` | Available — ship as specified |

### Adjustment: review latency can't be broken down by file path

The original contract for this tab asked "where in this repo do reviews take longest,"
broken down by path prefix, by joining PR → files touched. That join doesn't exist:
`FileChange` rows are commit-scoped, not PR-scoped, and nothing maps a commit SHA to
the PR it landed through. Building that mapping would mean either a new webhook
subscription (`pull_request` payloads don't include the commit list) or GitHub API
backfill calls per PR — out of scope per the "no new webhook subscriptions, ship what's
available" rule.

Substituted breakdown: review latency **by author** (repo median wait to first review,
plus per-author median and ratio-to-median for authors with ≥2 reviewed PRs). This uses
only `openedAt`/`firstReviewedAt`, answers a real question ("whose PRs wait longest for
review"), and needs no schema or ingestion changes. Documented in
`docs/insights-contracts.md`.

## Decision

All four tabs ship. No new webhook subscriptions, no schema migration, no backfill
beyond what `lib/backfill.ts` and `scripts/seed-demo.js` already do.
