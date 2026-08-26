import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { RepoSwitcher } from "@/components/repo-switcher";

export function TopNav({ activeRepoId, subtitle }: { activeRepoId: string | null; subtitle: string }) {
  return (
    <nav
      className="sticky top-0 z-50 border-b border-[var(--dp-border)]"
      style={{ backgroundColor: "var(--dp-surface)" }}
    >
      <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3.5">
        <Link className="flex min-w-0 items-center gap-3" href="/">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ background: "linear-gradient(135deg, var(--dp-accent), var(--dp-accent-2))" }}
          >
            <svg
              className="h-5 w-5 shrink-0 text-white"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2.25}
              viewBox="0 0 24 24"
            >
              <path d="M2 12h4l2 8 4-16 3 12 2-4h5" />
            </svg>
          </div>

          <div className="min-w-0">
            <h1 className="text-base font-bold tracking-tight text-[var(--dp-text)]">DevPulse</h1>
            <p className="truncate text-[10px] text-[var(--dp-text-3)]">{subtitle}</p>
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-3">
          <RepoSwitcher activeRepoId={activeRepoId} />
          <ThemeToggle />
        </div>
      </div>
    </nav>
  );
}
