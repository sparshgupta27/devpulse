import Link from "next/link";
import { TopNav } from "@/components/top-nav";
import { RepoConnector } from "@/components/repo-connector";
import { RepoList } from "@/components/repo-list";

export const dynamic = "force-dynamic";

export default function Home() {
  return (
    <main className="min-h-screen pb-16">
      <TopNav activeRepoId={null} subtitle="Operational verdicts & codebase intelligence" />

      {/* ── Editorial Hero Section ── */}
      <section className="mx-auto max-w-6xl px-6 pt-12 pb-8">
        <div className="grid gap-8 lg:grid-cols-[1.25fr_1fr] lg:items-end">
          {/* Left Column: Big Headline */}
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--dp-border)] bg-[var(--dp-surface)] px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[var(--dp-text-2)] shadow-sm">
              <span className="h-2 w-2 rounded-full bg-[var(--dp-accent)]" />
              DevPulse 2.0 Engineering System
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight text-[var(--dp-text)] sm:text-5xl lg:text-[3.25rem] leading-[1.12]">
              Diagnose repos, review velocity, <br className="hidden sm:inline" />
              and <span className="text-[var(--dp-ochre)] underline decoration-[var(--dp-ochre)]/40 decoration-4 underline-offset-4">AI-powered</span> insights
            </h1>
          </div>

          {/* Right Column: Narrative & Action CTAs */}
          <div className="flex flex-col gap-5 lg:pb-2">
            <p className="text-base leading-relaxed text-[var(--dp-text-2)]">
              Grounded engineering intelligence directly from your GitHub event stream. Uncover review bottlenecks, query code with syntax-grounded AST citations, and visualize structural dependencies.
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

      {/* ── Interactive Architectural Showcase Canvas ── */}
      <section className="mx-auto max-w-6xl px-6 py-6">
        <div className="mb-3 flex items-center justify-between text-xs text-[var(--dp-text-3)] font-mono">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[var(--dp-ochre)]">01</span>
            <span className="font-semibold uppercase tracking-wider text-[var(--dp-text-2)]">DevPulse Pipeline Architecture</span>
            <span className="hidden sm:inline text-[var(--dp-text-3)]">· Realtime GitHub Event Ingestion</span>
          </div>
          <span className="uppercase tracking-widest font-semibold text-[10px]">NEXT: REPOSITORY LIST</span>
        </div>

        {/* Schematic Mockup Surface */}
        <div className="surface-card overflow-hidden border border-[var(--dp-border)] shadow-lg">
          {/* Ochre Header Ribbon */}
          <div className="editorial-ribbon">
            <div className="flex items-center gap-3">
              <div className="flex gap-1">
                <span className="h-2 w-2 rounded-sm bg-[#1a1708]" />
                <span className="h-2 w-2 rounded-sm bg-[#1a1708]/60" />
                <span className="h-2 w-2 rounded-sm bg-[#1a1708]/30" />
              </div>
              <span>PIPELINE / WORKSPACE / EVENT-STREAM</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1a1708] animate-pulse" />
              <span>READY · LIVE</span>
            </div>
          </div>

          {/* Dot-matrix Canvas Grid Body */}
          <div className="canvas-grid grid grid-cols-1 md:grid-cols-[220px_1fr] min-h-[380px] border-t border-[var(--dp-border)]">
            {/* Sidebar Columns */}
            <div className="border-b md:border-b-0 md:border-r border-[var(--dp-border)] bg-[var(--dp-surface)]/85 backdrop-blur-sm p-4 flex flex-col gap-4">
              <span className="text-[10px] font-mono font-bold tracking-widest text-[var(--dp-text-3)] uppercase">
                CAPABILITIES
              </span>

              <div className="flex flex-col gap-2 font-mono text-xs">
                <div className="rounded-lg border border-[var(--dp-accent)] bg-[var(--dp-ochre-bg)] p-2.5">
                  <div className="flex items-center gap-2 font-bold text-[var(--dp-text)]">
                    <span className="h-2 w-2 rounded-full bg-[var(--dp-accent)]" />
                    Review Latency
                  </div>
                  <span className="text-[10px] text-[var(--dp-text-3)]">BENCH · P90 VERDICTS</span>
                </div>

                <div className="rounded-lg border border-[var(--dp-border)] bg-[var(--dp-surface)] p-2.5 hover:border-[var(--dp-accent)] transition-colors">
                  <div className="flex items-center gap-2 font-semibold text-[var(--dp-text-2)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--dp-text-3)]" />
                    Codebase Chat
                  </div>
                  <span className="text-[10px] text-[var(--dp-text-3)]">RAG · AST GROUNDED</span>
                </div>

                <div className="rounded-lg border border-[var(--dp-border)] bg-[var(--dp-surface)] p-2.5 hover:border-[var(--dp-accent)] transition-colors">
                  <div className="flex items-center gap-2 font-semibold text-[var(--dp-text-2)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--dp-text-3)]" />
                    Structure Graph
                  </div>
                  <span className="text-[10px] text-[var(--dp-text-3)]">DAGRE · DEPENDENCIES</span>
                </div>
              </div>

              {/* Lavender Sticky Note Callout */}
              <div className="sticky-note sticky-note-lavender mt-auto">
                <p className="font-semibold text-xs mb-1">💡 Review Tip</p>
                <p className="text-[11px] leading-tight">
                  PRs under 200 LOC merge 3.2× faster with 80% fewer post-deploy regressions.
                </p>
              </div>
            </div>

            {/* Main Interactive Diagram Canvas */}
            <div className="relative p-6 flex flex-col justify-between overflow-hidden">
              <div className="text-[11px] font-mono uppercase tracking-widest text-[var(--dp-text-3)] flex items-center justify-between">
                <span>EVENT WORKFLOW GRAPH</span>
                <span>BENCH · REALTIME</span>
              </div>

              {/* Schematic Node Flow */}
              <div className="my-6 flex flex-wrap items-center justify-center gap-3 sm:gap-4 font-mono text-xs">
                <div className="rounded-lg border border-[var(--dp-border)] bg-[var(--dp-surface)] px-3 py-2 shadow-sm font-semibold">
                  WEBHOOK INGEST
                </div>
                <span className="text-[var(--dp-text-3)]">➔</span>

                <div className="rounded-lg border border-[var(--dp-border)] bg-[var(--dp-surface)] px-3 py-2 shadow-sm font-semibold">
                  PR EVENT STREAM
                </div>
                <span className="text-[var(--dp-text-3)]">➔</span>

                <div className="rounded-lg border border-[var(--dp-accent)] bg-[var(--dp-ochre-bg)] px-3 py-2 shadow-sm font-bold text-[var(--dp-text)]">
                  AST PARSE & CHUNK
                </div>
                <span className="text-[var(--dp-text-3)]">➔</span>

                <div className="rounded-lg bg-[var(--dp-accent)] px-3.5 py-2 font-bold text-[#1a1708] shadow-sm">
                  SHIP VERDICT
                </div>
              </div>

              {/* Bottom Canvas Interactive Row: Notes & Mini Chat */}
              <div className="grid gap-4 sm:grid-cols-2 items-end">
                {/* Sky Note */}
                <div className="sticky-note sticky-note-sky">
                  <p className="font-semibold text-xs mb-0.5">⚡ Instant Verification</p>
                  <p className="text-[11px]">
                    Every PR is verified against four operational questions without configuring dashboards.
                  </p>
                </div>

                {/* Mini Chat Preview Card */}
                <div className="rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface)] p-3 shadow-sm text-xs font-mono">
                  <div className="text-[10px] text-[var(--dp-text-3)] uppercase font-bold tracking-wider mb-1.5 flex items-center justify-between">
                    <span>CODE CHAT CITATION</span>
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--dp-emerald)]" />
                  </div>
                  <div className="bg-[var(--dp-surface-2)] p-2 rounded-lg text-[11px] text-[var(--dp-text-2)]">
                    &quot;Where is authentication handled?&quot;
                  </div>
                  <div className="mt-2 text-[11px] text-[var(--dp-text)] flex items-center gap-1.5">
                    <span className="text-[var(--dp-accent)] font-bold">›</span>
                    <span>lib/auth.ts:14-48 (similarity 94%)</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 02: GitHub Connection & Repositories ── */}
      <section className="mx-auto max-w-6xl px-6 pt-10" id="repositories">
        <div className="mb-4 flex items-center justify-between text-xs text-[var(--dp-text-3)] font-mono">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[var(--dp-ochre)]">02</span>
            <span className="font-semibold uppercase tracking-wider text-[var(--dp-text-2)]">Connected Repositories & Workspaces</span>
          </div>
          <span className="uppercase tracking-widest font-semibold text-[10px]">MANAGEMENT</span>
        </div>

        <div className="flex flex-col gap-6">
          <div id="github-connection">
            <RepoConnector />
          </div>

          <div className="mt-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-[var(--dp-text)]">Active Workspaces</h2>
                <p className="mt-0.5 text-xs text-[var(--dp-text-3)]">
                  Select a repository to explore operational verdicts, code structure, and AI-grounded Q&amp;A.
                </p>
              </div>
            </div>

            <RepoList />
          </div>

          <footer className="mt-12 border-t border-[var(--dp-border)] pt-6 pb-2 text-center">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--dp-text-3)]">
              <span>DevPulse — Operational engineering intelligence from GitHub event streams.</span>
              <span className="font-mono text-[10px]">VERSION 2.0 · EDITORIAL CRAFT</span>
            </div>
          </footer>
        </div>
      </section>
    </main>
  );
}
