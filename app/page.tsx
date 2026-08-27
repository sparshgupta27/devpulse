import Link from "next/link";
import { TopNav } from "@/components/top-nav";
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

        {/* Schematic Mockup Container */}
        <div className="surface-card overflow-hidden border border-[var(--dp-border)] shadow-md">
          {/* Signature Golden Ribbon Bar */}
          <div className="editorial-ribbon">
            <div className="flex items-center gap-2.5">
              <div className="flex gap-1">
                <span className="h-2 w-2 rounded-none bg-[#1a1608]" />
                <span className="h-2 w-2 rounded-none bg-[#1a1608]/70" />
                <span className="h-2 w-2 rounded-none bg-[#1a1608]/40" />
              </div>
              <span className="font-mono text-xs">PORTFOLIO / WORKSPACE / PIPELINE</span>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-xs">
              <span className="h-1.5 w-1.5 rounded-none bg-[#1a1608]" />
              <span>READY</span>
            </div>
          </div>

          {/* Canvas Dot-Matrix Grid */}
          <div className="canvas-grid grid grid-cols-1 md:grid-cols-[210px_1fr] min-h-[400px] border-t border-[var(--dp-border)]">
            {/* Left Expertise Column */}
            <div className="border-b md:border-b-0 md:border-r border-[var(--dp-border)] bg-[var(--dp-surface-2)]/60 p-4 flex flex-col gap-4">
              <span className="text-[11px] font-mono font-bold tracking-widest text-[var(--dp-text-3)] uppercase">
                EXPERTISE
              </span>

              <div className="flex flex-col gap-1.5 font-sans">
                {/* Active Module */}
                <div className="rounded-md bg-[var(--dp-surface)] border border-[var(--dp-border)] p-2.5 shadow-sm">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--dp-text)]">
                    <span className="h-2 w-2 bg-[var(--dp-text)]" />
                    Review Latency
                  </div>
                  <span className="text-[10px] text-[var(--dp-text-3)] font-mono block mt-0.5">
                    BENCH · LIVE
                  </span>
                </div>

                <div className="rounded-md p-2.5 hover:bg-[var(--dp-surface)] transition-colors">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--dp-text-2)]">
                    <span className="h-1.5 w-1.5 bg-[var(--dp-text-3)]" />
                    AI Workflow
                  </div>
                  <span className="text-[10px] text-[var(--dp-text-3)] font-mono block mt-0.5">
                    AGENTS · DAILY
                  </span>
                </div>

                <div className="rounded-md p-2.5 hover:bg-[var(--dp-surface)] transition-colors">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--dp-text-2)]">
                    <span className="h-1.5 w-1.5 bg-[var(--dp-text-3)]" />
                    Design System
                  </div>
                  <span className="text-[10px] text-[var(--dp-text-3)] font-mono block mt-0.5">
                    LIBRARY · 12 PARTS
                  </span>
                </div>

                <div className="rounded-md p-2.5 hover:bg-[var(--dp-surface)] transition-colors">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--dp-text-2)]">
                    <span className="h-1.5 w-1.5 bg-[var(--dp-text-3)]" />
                    Code Graph
                  </div>
                  <span className="text-[10px] text-[var(--dp-text-3)] font-mono block mt-0.5">
                    END TO END · 8+ YRS
                  </span>
                </div>
              </div>
            </div>

            {/* Main Interactive Diagram Canvas */}
            <div className="relative p-6 flex flex-col justify-between overflow-hidden">
              <div className="text-[10px] font-mono uppercase tracking-widest text-[var(--dp-text-3)] flex items-center justify-between">
                <span>WORKSPACE</span>
                <span>BENCH · LIVE</span>
              </div>

              {/* Central Flowchart Diagram */}
              <div className="my-8 flex flex-col items-center justify-center gap-4">
                <div className="flex flex-wrap items-center justify-center gap-3 font-sans text-xs">
                  <div className="rounded border border-[var(--dp-border)] bg-[var(--dp-surface)] px-4 py-2 text-[var(--dp-text)] font-semibold shadow-sm">
                    BRIEF
                  </div>
                  <span className="text-[var(--dp-text-3)] font-mono">──</span>

                  <div className="rounded border border-[var(--dp-border)] bg-[var(--dp-surface)] px-4 py-2 text-[var(--dp-text)] font-semibold shadow-sm">
                    EXPLORE
                  </div>
                  <span className="text-[var(--dp-text-3)] font-mono">──</span>

                  <div className="rounded border border-[var(--dp-border)] bg-[var(--dp-surface)] px-3 py-2 text-[var(--dp-text)] font-semibold shadow-sm">
                    IN THE SYSTEM?
                  </div>
                  <span className="text-[var(--dp-accent)] text-[10px] font-bold font-mono">YES ➔</span>

                  <div className="rounded border border-[var(--dp-border)] bg-[var(--dp-surface)] px-4 py-2 text-[var(--dp-text)] font-semibold shadow-sm">
                    REUSE
                  </div>
                  <span className="text-[var(--dp-text-3)] font-mono">──</span>

                  {/* Golden SHIP Block from Reference */}
                  <div className="rounded bg-[var(--dp-accent)] px-5 py-2 font-bold text-[#1a1608] shadow-sm">
                    SHIP
                  </div>
                </div>
              </div>

              {/* Bottom Canvas Row: Sticky Notes & Mini Chat Card */}
              <div className="grid gap-4 sm:grid-cols-[1fr_260px] items-end">
                {/* Sticky Notes Container */}
                <div className="flex flex-wrap gap-3">
                  {/* Lavender Sticky Note from reference */}
                  <div className="sticky-note sticky-note-lavender max-w-[210px]">
                    <p className="text-xs leading-snug">
                      Reuse before you add. Every new pattern is a thing somebody has to maintain.
                    </p>
                  </div>

                  {/* Baby Blue Sticky Note from reference */}
                  <div className="sticky-note sticky-note-sky max-w-[150px]">
                    <p className="text-xs leading-snug">
                      Empty state?<br />ask structure graph
                    </p>
                  </div>
                </div>

                {/* Right Chat Card from Reference */}
                <div className="rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface)] p-3.5 shadow-sm text-xs font-sans">
                  <div className="text-[10px] font-mono text-[var(--dp-text-3)] uppercase font-bold tracking-wider mb-1.5">
                    CHAT
                  </div>
                  <div className="rounded-md bg-[var(--dp-surface-2)] p-2 text-xs text-[var(--dp-text)]">
                    make the rail crop the second citation
                  </div>
                  <div className="mt-2 text-[11px] text-[var(--dp-text-2)] flex items-start gap-1.5">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--dp-text)]" />
                    <span>On it — a 24px reveal on the second. Editing WorkRail.tsx</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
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
