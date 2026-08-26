# Insight question contracts

Every tab in the insights tool implements one of these. Backend contract for all four
is the shared `InsightResponse` type in `lib/insights/types.ts` — verdict computed
server-side, evidence is a plain table, badge (if any) carries an explicit threshold.

## 1. This week

- **Question:** What happened in this repo over the selected window?
- **Verdict:** `14 PRs opened, 9 merged, 3 authors active — merge rate up 22% vs the prior 7-day period.`
- **Evidence:** period-by-period (daily if window ≤ 14 days, weekly otherwise) counts of PRs opened vs. merged.
- **Badge:** none. This is descriptive, not diagnostic — `meta.trend` (`up`/`down`/`flat`) drives an arrow instead of a pass/fail chip.
- **Query:** `lib/insights/queries/thisWeek.ts`. Compares the selected window against the immediately preceding window of equal length.

## 2. Stalled PRs

- **Question:** Which open PRs are taking abnormally long?
- **Verdict:** `4 PRs have been open longer than this repo's own p75 (6.2d). The oldest has waited 23d.`
- **Evidence:** table — PR number, title, author, age in days. Sorted by age descending.
- **Badge:** PASS if 0 stalled, WARN 1–3, FAIL 4+. Threshold is the repo's own historical p75 merge time (`PERCENTILE_CONT(0.75)` over all merged PRs), not a fixed number — self-relative by design.
- **Small-n handling:** fewer than 3 merged PRs on record → no baseline, badge is `null`, verdict says so explicitly instead of guessing.
- **Query:** `lib/insights/queries/stalledPrs.ts`.

## 3. Review latency (by author, not by path — see data audit)

- **Question:** Whose PRs wait longest for a first review?
- **Verdict:** `PRs from jordan wait 3.2× longer for first review than the repo median (2.1d vs 0.7d).`
- **Evidence:** table — author, PR count, median open→first-review time, ratio to repo median. Authors with fewer than 2 reviewed PRs in the window are left out of the ranking (too noisy to rank), and the fallback verdict says so when the whole tab lacks data.
- **Badge:** PASS if no author exceeds 2× the repo median, WARN 2–3×, FAIL above 3×. Requires ≥5 reviewed PRs repo-wide or the tab returns an explicit "not enough data" verdict instead of a misleading badge.
- **Query:** `lib/insights/queries/reviewLatency.ts`.
- **Why author and not file path:** the original per-path-prefix version needs a PR→files-touched join that isn't in the schema (see `docs/insights-data-audit.md`). Author-level latency answers the same underlying question — "where does review process friction concentrate" — with data that already exists.

## 4. Single-owner files

- **Question:** Which files in this repo depend on one person?
- **Verdict:** `31% of files (147 of 474) have only ever been touched by one contributor in the last 90 days.`
- **Evidence:** table — file path, sole author, commit count, last touched. Ranked by commit count descending so high-traffic single-owner files surface first.
- **Badge:** PASS under 20%, WARN 20–40%, FAIL above 40%.
- **Query:** `lib/insights/queries/singleOwnerFiles.ts`. Scoped to the selected time window like the other tabs (files with zero changes in the window don't count toward the denominator).

## Shared response shape

```ts
type InsightResponse = {
  question: string;
  verdict: string;
  badge: "pass" | "warn" | "fail" | null;
  evidence: {
    columns: string[];
    rows: (string | number)[][];
  };
  meta: {
    windowDays: number;
    computedAt: string;
    sampleSize: number;
    excluded?: string;
    trend?: "up" | "down" | "flat";
  };
};
```

Rules that apply to every query module:

- The verdict string is computed server-side. The frontend renders it; it does not do statistics.
- Percentiles run in Postgres (`PERCENTILE_CONT`), not pulled into Node to sort.
- `sampleSize` is always populated and always shown in the UI, even when it's small.
- Each endpoint is cached in Redis at `insight:{repoId}:{question}:{windowDays}`, TTL 600s.
