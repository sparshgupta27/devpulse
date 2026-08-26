import { ThemeToggle } from "@/components/theme-toggle";
import { InsightTool } from "@/components/insights/insight-tool";
import { CodeSearch } from "@/components/code-search";
import { CodebaseGraph } from "@/components/codebase-graph";
import { RepoConnector } from "@/components/repo-connector";
import { RepoSwitcher } from "@/components/repo-switcher";

export const dynamic = "force-dynamic";

export default function Home({
  searchParams
}: {
  searchParams: { repo?: string };
}) {
  const activeRepoId = searchParams.repo ?? null;

  return (
    <main className="min-h-screen">
      {/* Top Nav */}
      <nav
        className="sticky top-0 z-50 border-b border-[var(--dp-border)]"
        style={{ backgroundColor: "var(--dp-bg)" }}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-2.5">
            <svg
              className="h-6 w-6 shrink-0 text-[var(--dp-accent)]"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              viewBox="0 0 24 24"
            >
              <path d="M2 12h4l2 8 4-16 3 12 2-4h5" />
            </svg>

            <div>
              <h1 className="text-base font-bold tracking-tight text-[var(--dp-text)]">DevPulse</h1>
              <p className="text-[10px] text-[var(--dp-text-3)]">Answers about a repo&apos;s review process, not a dashboard</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <RepoSwitcher activeRepoId={activeRepoId} />
            <ThemeToggle />
          </div>
        </div>
      </nav>

      <section className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-6">
        <div id="github-connection">
          <RepoConnector />
        </div>

        <div>
          <h2 className="text-lg font-semibold text-[var(--dp-text)]">Ask this repo a question</h2>
          <p className="mt-1 text-sm text-[var(--dp-text-3)]">
            Four operational questions, answered from the repo&apos;s GitHub event stream — pick a repo, pick a window,
            get a verdict.
          </p>
        </div>

        <InsightTool activeRepoId={activeRepoId} />

        <details className="surface-card anim-slide-up p-5">
          <summary className="cursor-pointer text-sm font-semibold text-[var(--dp-text)]">
            Also available: codebase Q&amp;A and structure graph
          </summary>
          <div className="mt-5 flex flex-col gap-6">
            <CodeSearch activeRepoId={activeRepoId} />
            <CodebaseGraph activeRepoId={activeRepoId} />
          </div>
        </details>

        <footer className="border-t border-[var(--dp-border)] pb-6 pt-4 text-center">
          <p className="text-xs text-[var(--dp-text-3)]">
            DevPulse — answers operational questions about a repo&apos;s review process from its GitHub event stream.
          </p>
        </footer>
      </section>
    </main>
  );
}
