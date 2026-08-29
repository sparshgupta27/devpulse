"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { RepoSwitcher } from "@/components/repo-switcher";

export function TopNav({ activeRepoId, subtitle }: { activeRepoId: string | null; subtitle?: string }) {
  const pathname = usePathname();

  function handleScrollTo(e: React.MouseEvent<HTMLAnchorElement>, targetId: string) {
    if (pathname === "/") {
      const target = document.getElementById(targetId);
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        window.history.pushState(null, "", `#${targetId}`);
      }
    }
  }

  return (
    <header
      className="sticky top-0 z-50 border-b border-[var(--dp-border)] backdrop-blur-md transition-colors bg-[var(--dp-surface)]/95 shadow-sm"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
        {/* Brand Logo & Name */}
        <Link className="group flex items-center gap-2.5" href="/">
          <div
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--dp-accent)] text-[#1a1608] shadow-sm transition-transform group-hover:scale-105"
          >
            <svg
              className="h-4 w-4 shrink-0"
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
            <span className="text-lg font-bold tracking-tight text-[var(--dp-text)] font-sans">
              devpulse
            </span>
            {subtitle ? (
              <span className="hidden text-xs text-[var(--dp-text-3)] md:inline-block font-mono">
                / {subtitle}
              </span>
            ) : null}
          </div>
        </Link>

        {/* Navigation & Controls */}
        <div className="flex items-center gap-3 sm:gap-6">
          <nav className="hidden items-center gap-6 text-xs font-semibold text-[var(--dp-text-2)] md:flex">
            <a
              className="relative flex flex-col items-center transition-colors duration-150 hover:text-[var(--dp-text)] font-medium active:scale-[0.97]"
              href="/#repositories"
              onClick={(e) => handleScrollTo(e, "repositories")}
            >
              <span>Workspaces</span>
              {/* Golden active dot with scale transition */}
              {!activeRepoId ? (
                <span className="mt-0.5 h-1 w-1 rounded-full bg-[var(--dp-accent)] transition-all duration-150" />
              ) : null}
            </a>
            {activeRepoId ? (
              <Link
                className="relative flex flex-col items-center transition-colors duration-150 hover:text-[var(--dp-text)] font-medium active:scale-[0.97]"
                href={`/repo/${activeRepoId}`}
              >
                <span>Insights</span>
                <span className="mt-0.5 h-1 w-1 rounded-full bg-[var(--dp-accent)] transition-all duration-150" />
              </Link>
            ) : null}
          </nav>

          <div className="h-4 w-px bg-[var(--dp-border)] hidden md:block" />

          <RepoSwitcher activeRepoFullName={subtitle} activeRepoId={activeRepoId} />
          
          <ThemeToggle />

          <a
            className="btn-primary text-xs font-semibold"
            href="/#github-connection"
            onClick={(e) => handleScrollTo(e, "github-connection")}
          >
            Connect
          </a>
        </div>
      </div>
    </header>
  );
}
