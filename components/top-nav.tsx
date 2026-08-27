"use client";

import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { RepoSwitcher } from "@/components/repo-switcher";

export function TopNav({ activeRepoId, subtitle }: { activeRepoId: string | null; subtitle?: string }) {
  return (
    <header
      className="sticky top-0 z-50 border-b border-[var(--dp-border)] backdrop-blur-md transition-colors"
      style={{ backgroundColor: "rgba(var(--dp-surface), 0.85)" }}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
        {/* Brand Logo & Name */}
        <Link className="group flex items-center gap-3" href="/">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--dp-accent)] text-[#1a1708] shadow-sm transition-transform group-hover:scale-105"
          >
            <svg
              className="h-4.5 w-4.5 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2.5}
              viewBox="0 0 24 24"
            >
              <path d="M2 12h4l2 8 4-16 3 12 2-4h5" />
            </svg>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold tracking-tight text-[var(--dp-text)]">
              devpulse<span className="text-[var(--dp-accent)]">.</span>
            </span>
            {subtitle ? (
              <span className="hidden text-xs text-[var(--dp-text-3)] md:inline-block">
                / {subtitle}
              </span>
            ) : null}
          </div>
        </Link>

        {/* Navigation & Controls */}
        <div className="flex items-center gap-2 sm:gap-4">
          <nav className="hidden items-center gap-5 text-xs font-semibold uppercase tracking-wider text-[var(--dp-text-2)] md:flex">
            <Link
              className="transition-colors hover:text-[var(--dp-text)]"
              href="/"
            >
              Workspaces
            </Link>
            {activeRepoId ? (
              <>
                <Link
                  className="transition-colors hover:text-[var(--dp-text)]"
                  href={`/repo/${activeRepoId}`}
                >
                  Insights
                </Link>
              </>
            ) : null}
          </nav>

          <div className="h-4 w-px bg-[var(--dp-border)] hidden md:block" />

          <RepoSwitcher activeRepoId={activeRepoId} />
          
          <ThemeToggle />

          <a
            className="btn-primary hidden text-xs font-semibold sm:inline-flex"
            href="/#github-connection"
          >
            Connect
          </a>
        </div>
      </div>
    </header>
  );
}
