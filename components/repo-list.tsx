"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type ConnectedRepo = {
  id: string;
  fullName: string;
  owner: string;
  name: string;
  backfillStatus: string;
};

export function RepoList() {
  const [repos, setRepos] = useState<ConnectedRepo[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const response = await fetch("/api/github/repos/connected");
        if (!response.ok || cancelled) return;
        const data = (await response.json()) as { repos: ConnectedRepo[] };
        if (!cancelled) setRepos(data.repos);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (isLoading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="skeleton h-[76px] w-full" />
        <div className="skeleton h-[76px] w-full" />
      </div>
    );
  }

  if (repos.length === 0) {
    return (
      <div className="surface-card p-8 text-center text-sm border border-[var(--dp-border)]">
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--dp-surface-2)] text-[var(--dp-text-3)]">
          <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24">
            <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-0.5-.05" />
            <path d="M6 6h10" />
            <path d="M6 10h10" />
          </svg>
        </div>
        <p className="font-semibold text-[var(--dp-text)]">No repositories connected yet</p>
        <p className="mt-1 text-xs text-[var(--dp-text-3)]">
          Connect your GitHub repository above, or run <code className="rounded bg-[var(--dp-surface-2)] px-1.5 py-0.5 font-mono text-[11px]">npm run seed:demo</code> to explore demo workspaces.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-3.5 sm:grid-cols-2">
      {repos.map((repo, idx) => (
        <Link
          className="surface-card group relative flex items-center justify-between gap-4 p-4.5 hover:border-[var(--dp-accent)] hover:shadow-md active:scale-[0.985]"
          href={`/repo/${repo.id}`}
          key={repo.id}
          style={{
            transition:
              "border-color 150ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 150ms cubic-bezier(0.16, 1, 0.3, 1), background-color 150ms cubic-bezier(0.16, 1, 0.3, 1), transform 120ms cubic-bezier(0.16, 1, 0.3, 1)"
          }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--dp-surface-2)] border border-[var(--dp-border)] text-[var(--dp-text-2)] group-hover:bg-[var(--dp-ochre-bg)] group-hover:text-[var(--dp-accent)] group-hover:border-[var(--dp-accent)]/40 transition-colors duration-150">
              <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
              </svg>
            </div>

            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[var(--dp-text)] group-hover:text-[var(--dp-ochre)] transition-colors duration-150">
                {repo.fullName}
              </p>
              <p className="text-[11px] text-[var(--dp-text-3)] font-mono mt-0.5">
                Review Insights · Code Q&amp;A · Dep Graph
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {repo.backfillStatus === "in_progress" ? (
              <span className="badge badge-warn">syncing</span>
            ) : (
              <div className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--dp-border)] text-[var(--dp-text-3)] group-hover:border-[var(--dp-accent)] group-hover:text-[var(--dp-accent)] transition-colors duration-150">
                <svg
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2.5}
                  viewBox="0 0 24 24"
                >
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </div>
            )}
          </div>
        </Link>
      ))}
    </div>
  );
}
