import { TopNav } from "@/components/top-nav";
import { ShowcaseCanvas } from "@/components/showcase-canvas";
import { RepoConnector } from "@/components/repo-connector";
import { RepoList } from "@/components/repo-list";

export const dynamic = "force-dynamic";

export default function Home() {
  return (
    <main className="min-h-screen pb-16">
      <TopNav activeRepoId={null} subtitle="Operational verdicts & codebase intelligence" />

      {/* ── Editorial Hero Section (Matching Reference Composition) ── */}
      <section className="mx-auto max-w-6xl px-6 pt-14 pb-10">
        <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr] lg:items-end">
          {/* Left Column: Two-Tone Impact Headline */}
          <div>
            <h1 className="text-4xl font-extrabold tracking-tight text-[var(--dp-text)] sm:text-5xl lg:text-[3.5rem] leading-[1.1]">
              Diagnose repos, review velocity, <br />
              <span className="text-[var(--dp-text-muted-headline)] font-semibold">
                and AI-powered systems
              </span>
            </h1>
          </div>

          {/* Right Column: Narrative & Dual CTAs */}
          <div className="flex flex-col gap-5 lg:pb-1">
            <p className="text-[0.95rem] leading-relaxed text-[var(--dp-text-2)] font-normal">
              Grounded engineering intelligence directly from your GitHub event stream. Uncover review bottlenecks, question codebases with AST citations, and explore architecture structure.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <a className="btn-primary" href="#github-connection">
                Connect repository ↗
              </a>
              <a className="btn-secondary" href="#repositories">
                View workspaces ↗
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ── Architectural Showcase Canvas (From Reference Mockup) ── */}
      <section className="mx-auto max-w-6xl px-6 py-4">
        {/* Subheader Meta line */}
        <div className="mb-2 flex items-center justify-between text-xs text-[var(--dp-text-3)] font-sans">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[var(--dp-text-3)]">01</span>
            <span className="font-semibold text-[var(--dp-text)]">DevPulse Core</span>
            <span className="text-[var(--dp-text-3)]">Realtime Stream Intelligence</span>
          </div>
          <span className="text-[11px] font-semibold text-[var(--dp-text-3)] uppercase tracking-wider">
            NEXT: CONNECTED REPOS
          </span>
        </div>

        {/* Interactive Showcase Component with Smooth Sliding Tabs & Flowcharts */}
        <ShowcaseCanvas />
      </section>

      {/* ── Section 02: GitHub Integration & Workspaces ── */}
      <section className="mx-auto max-w-6xl px-6 pt-10" id="repositories">
        <div className="mb-3 flex items-center justify-between text-xs text-[var(--dp-text-3)] font-sans">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[var(--dp-text-3)]">02</span>
            <span className="font-semibold text-[var(--dp-text)]">Connected Repositories</span>
            <span className="text-[var(--dp-text-3)]">GitHub Stream Ingestion</span>
          </div>
          <span className="text-[11px] font-semibold text-[var(--dp-text-3)] uppercase tracking-wider">
            WORKSPACES
          </span>
        </div>

        <div className="flex flex-col gap-6">
          <div id="github-connection">
            <RepoConnector />
          </div>

          <div className="mt-2">
            <div className="mb-3">
              <h2 className="text-xl font-bold tracking-tight text-[var(--dp-text)]">Active Workspaces</h2>
              <p className="mt-0.5 text-xs text-[var(--dp-text-3)]">
                Select a repository to explore operational verdicts, code structure, and AI-grounded Q&amp;A.
              </p>
            </div>

            <RepoList />
          </div>

          <footer className="mt-12 border-t border-[var(--dp-border)] pt-6 pb-2 text-center">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--dp-text-3)]">
              <span>DevPulse — Operational engineering intelligence from GitHub event streams.</span>
              <span className="font-mono text-[10px]">EDITORIAL DESIGN SYSTEM</span>
            </div>
          </footer>
        </div>
      </section>
    </main>
  );
}
