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
        <div className="skeleton h-[68px] w-full" />
        <div className="skeleton h-[68px] w-full" />
      </div>
    );
  }

  if (repos.length === 0) {
    return (
      <p className="surface-card p-6 text-center text-sm text-[var(--dp-text-3)]">
        No repositories connected yet — connect one above, or run <code className="rounded bg-[var(--dp-surface-2)] px-1 py-0.5" style={{ fontFamily: "var(--font-mono), monospace" }}>npm run seed:demo</code> for sample data.
      </p>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {repos.map((repo, idx) => (
        <Link
          className="surface-card anim-scale-in flex items-center justify-between gap-3 p-4 transition-all duration-150 hover:border-[var(--dp-accent)]"
          href={`/repo/${repo.id}`}
          key={repo.id}
          style={{ animationDelay: `${idx * 0.05}s` }}
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-[var(--dp-text)]">{repo.fullName}</p>
            <p className="text-xs text-[var(--dp-text-3)]">Code Chat · Insights · Structure Graph</p>
          </div>

          {repo.backfillStatus === "in_progress" ? (
            <span className="badge badge-warning shrink-0">syncing</span>
          ) : (
            <svg
              className="h-4 w-4 shrink-0 text-[var(--dp-text-3)]"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              viewBox="0 0 24 24"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          )}
        </Link>
      ))}
    </div>
  );
}
