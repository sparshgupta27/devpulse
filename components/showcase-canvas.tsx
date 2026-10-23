"use client";

import { useState } from "react";

type ModuleKey = "review-velocity" | "stalled-prs" | "ast-qa" | "structure-silos";

interface ModuleConfig {
  key: ModuleKey;
  title: string;
  badge: string;
  diagramTitle: string;
  diagramStatus: string;
  steps: Array<{ label: string; isAccent?: boolean; isBranch?: boolean; branchText?: string }>;
  sticky1: { type: "lavender" | "sky" | "amber"; label: string; text: string };
  sticky2: { type: "lavender" | "sky" | "amber"; label: string; text: string };
  chat: { prompt: string; response: string; citation?: string };
}

const modules: ModuleConfig[] = [
  {
    key: "review-velocity",
    title: "Review Latency",
    badge: "BENCH · VERDICTS",
    diagramTitle: "PIPELINE / REVIEW-TURNAROUND",
    diagramStatus: "P90 SLA · PASS",
    steps: [
      { label: "PR OPENED" },
      { label: "REVIEW REQUEST" },
      { label: "LATENCY <4H?", isBranch: true, branchText: "YES ➔" },
      { label: "FAST-TRACK" },
      { label: "MERGE", isAccent: true }
    ],
    sticky1: {
      type: "lavender",
      label: "⚡ Latency Benchmark",
      text: "PRs reviewed within 4 hours merge 3.2× faster with 80% fewer review churn cycles."
    },
    sticky2: {
      type: "sky",
      label: "📊 Team Metric",
      text: "Current P90 turnaround is 2.4h across 34 merged PRs this sprint (Elite pace)."
    },
    chat: {
      prompt: "What is our team's median review latency this week?",
      response: "Median turnaround is 1.8h (P90: 3.4h). Review speed is trending 22% faster than last cycle.",
      citation: "Computed across 38 pull requests in 30-day window"
    }
  },
  {
    key: "stalled-prs",
    title: "Stalled PR Triage",
    badge: "IDLE >48H · BOTTLENECK",
    diagramTitle: "PIPELINE / STALL-DETECTOR",
    diagramStatus: "AUTO-TRIAGE · ACTIVE",
    steps: [
      { label: "EVENT STREAM" },
      { label: "IDLE TIMEOUT" },
      { label: "WAITING >48H?", isBranch: true, branchText: "ALERT ➔" },
      { label: "PING REVIEWER" },
      { label: "UNBLOCK", isAccent: true }
    ],
    sticky1: {
      type: "amber",
      label: "⚠️ Bottleneck Alert",
      text: "PRs idle >48h have a 4× higher merge-conflict rate and risk stale branch divergence."
    },
    sticky2: {
      type: "lavender",
      label: "🎯 Review Distribution",
      text: "2 senior engineers are tagged in 74% of reviews. Balancing assignments unblocks queue."
    },
    chat: {
      prompt: "Which PRs are currently stalled waiting on review?",
      response: "PR #142 (auth-refactor) and PR #156 (webhook-retry) have been idle for >52 hours.",
      citation: "2 stalled PRs flagged in active queue"
    }
  },
  {
    key: "ast-qa",
    title: "Codebase Q&A",
    badge: "STRUCTURE · CITATIONS",
    diagramTitle: "PIPELINE / CODE-INDEXER",
    diagramStatus: "GROUNDED · RAG",
    steps: [
      { label: "STRUCTURE CHUNK" },
      { label: "EMBEDDING" },
      { label: "RELEVANT?", isBranch: true, branchText: "TOP MATCHES ➔" },
      { label: "SOURCE CONTEXT" },
      { label: "CITE", isAccent: true }
    ],
    sticky1: {
      type: "lavender",
      label: "🧠 Structure-aware chunks",
      text: "Chunks follow top-level function, class, and heading boundaries, so citations rarely cut through control flow."
    },
    sticky2: {
      type: "sky",
      label: "✅ Cited answers",
      text: "Every claim cites a file and line range, and the answer says so when the indexed code doesn't cover the question."
    },
    chat: {
      prompt: "Where is GitHub webhook signature verification handled?",
      response:
        "In lib/webhook.ts:67-80, verifyGitHubSignature recomputes an HMAC-SHA256 of the raw body with GITHUB_WEBHOOK_SECRET and compares it to the X-Hub-Signature-256 header in constant time.",
      citation: "lib/webhook.ts:67-80 (verifyGitHubSignature)"
    }
  },
  {
    key: "structure-silos",
    title: "Structure & Silos",
    badge: "DAGRE · KNOWLEDGE RISK",
    diagramTitle: "PIPELINE / GRAPH-ANALYZER",
    diagramStatus: "CYCLES · 0 FOUND",
    steps: [
      { label: "IMPORT GRAPH" },
      { label: "CYCLE DETECT" },
      { label: "CHURN >10×?", isBranch: true, branchText: "MAP ➔" },
      { label: "AUTHOR SILOS" },
      { label: "RENDER", isAccent: true }
    ],
    sticky1: {
      type: "sky",
      label: "🔄 Architecture Health",
      text: "0 circular dependencies detected across 48 module boundaries in /lib and /components."
    },
    sticky2: {
      type: "lavender",
      label: "👤 Knowledge Silo Alert",
      text: "lib/backfill.ts has 92% single-author ownership. Consider cross-team review pairing."
    },
    chat: {
      prompt: "Find the most depended-upon internal modules",
      response: "lib/prisma.ts (imported by 14 files) and lib/github.ts (imported by 9 files).",
      citation: "Computed from DAG import graph analysis"
    }
  }
];

export function ShowcaseCanvas() {
  const [activeKey, setActiveKey] = useState<ModuleKey>("review-velocity");
  const activeModule = modules.find((m) => m.key === activeKey) ?? modules[0];
  const activeIndex = modules.findIndex((m) => m.key === activeKey);

  return (
    <div className="surface-card overflow-hidden border border-[var(--dp-border)] shadow-md">
      {/* Signature Golden Ribbon Bar */}
      <div className="editorial-ribbon">
        <div className="flex items-center gap-2.5">
          <div className="flex gap-1">
            <span className="h-2 w-2 rounded-none bg-[#1a1608]" />
            <span className="h-2 w-2 rounded-none bg-[#1a1608]/70" />
            <span className="h-2 w-2 rounded-none bg-[#1a1608]/40" />
          </div>
          <span className="font-mono text-xs tracking-wider">
            DEVPULSE / OPERATIONAL-SYSTEM / {activeModule.key.toUpperCase()}
          </span>
        </div>
        <div className="flex items-center gap-1.5 font-mono text-xs">
          <span className="h-1.5 w-1.5 rounded-none bg-[#1a1608] animate-pulse" />
          <span>ENGINEERING STREAM · ACTIVE</span>
        </div>
      </div>

      {/* Canvas Dot-Matrix Grid */}
      <div className="canvas-grid grid grid-cols-1 md:grid-cols-[240px_1fr] min-h-[420px] border-t border-[var(--dp-border)]">
        {/* Left Intelligence Modules Column */}
        <div className="border-b md:border-b-0 md:border-r border-[var(--dp-border)] bg-[var(--dp-surface-2)]/60 p-4 flex flex-col gap-4">
          <span className="text-[11px] font-mono font-bold tracking-widest text-[var(--dp-text-3)] uppercase select-none">
            INTELLIGENCE MODULES
          </span>

          <div className="relative flex flex-col gap-1.5 font-sans isolate">
            {/* Smooth Sliding Active Pill Indicator */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-0 right-0 rounded-lg border border-[var(--dp-border)] bg-[var(--dp-surface)] shadow-sm"
              style={{
                height: "60px",
                top: 0,
                transform: `translateY(${activeIndex * 66}px)`,
                transition: "transform 160ms cubic-bezier(0.16, 1, 0.3, 1)",
                zIndex: 0
              }}
            />

            {modules.map((mod) => {
              const isActive = mod.key === activeKey;
              return (
                <button
                  className={`group relative z-10 flex flex-col rounded-lg p-3 text-left ${
                    isActive
                      ? "text-[var(--dp-text)]"
                      : "text-[var(--dp-text-2)] hover:text-[var(--dp-text)]"
                  }`}
                  key={mod.key}
                  onClick={() => setActiveKey(mod.key)}
                  style={{
                    height: "60px",
                    transition:
                      "color 150ms cubic-bezier(0.16, 1, 0.3, 1), transform 120ms cubic-bezier(0.16, 1, 0.3, 1)"
                  }}
                  type="button"
                >
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <span
                      className={`h-2 w-2 rounded-none transition-transform duration-150 ${
                        isActive
                          ? "bg-[var(--dp-accent)] scale-100"
                          : "bg-[var(--dp-text-3)] group-hover:bg-[var(--dp-text-2)] scale-75"
                      }`}
                      style={{ transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)" }}
                    />
                    <span>{mod.title}</span>
                  </div>
                  <span
                    className={`text-[10px] font-mono block mt-0.5 pl-4 transition-colors duration-150 ${
                      isActive ? "text-[var(--dp-accent)] font-semibold" : "text-[var(--dp-text-3)]/80"
                    }`}
                    style={{ transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)" }}
                  >
                    {mod.badge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Interactive Diagram Canvas */}
        <div className="relative p-6 flex flex-col justify-between overflow-hidden">
          <div className="text-[10px] font-mono uppercase tracking-widest text-[var(--dp-text-3)] flex items-center justify-between select-none">
            <span className="font-semibold text-[var(--dp-text-2)]">
              {activeModule.diagramTitle}
            </span>
            <span className="badge badge-mono text-[10px]">
              {activeModule.diagramStatus}
            </span>
          </div>

          {/* Central Flowchart Diagram with Morphing Entrance */}
          <div
            className="my-8 flex flex-col items-center justify-center gap-4 anim-morph"
            key={`diagram-${activeModule.key}`}
          >
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 font-sans text-xs">
              {activeModule.steps.map((step, idx) => (
                <div className="flex items-center gap-2 sm:gap-3" key={idx}>
                  <div
                    className={`rounded transition-all duration-150 cursor-default select-none ${
                      step.isAccent
                        ? "bg-[var(--dp-accent)] px-4 sm:px-5 py-2 font-bold text-[#1a1608] shadow-sm hover:shadow-md active:scale-[0.97]"
                        : "border border-[var(--dp-border)] bg-[var(--dp-surface)] px-3 sm:px-3.5 py-2 text-[var(--dp-text)] font-semibold shadow-sm hover:border-[var(--dp-accent)] hover:shadow active:scale-[0.97]"
                    }`}
                    style={{ transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)" }}
                  >
                    {step.label}
                  </div>

                  {step.isBranch ? (
                    <span className="text-[var(--dp-accent)] text-[10px] font-bold font-mono px-1">
                      {step.branchText}
                    </span>
                  ) : idx < activeModule.steps.length - 1 ? (
                    <span className="text-[var(--dp-text-3)] font-mono text-xs">──</span>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          {/* Bottom Canvas Row: Sticky Notes & Mini Chat Card */}
          <div
            className="grid gap-4 sm:grid-cols-[1fr_280px] items-end anim-morph"
            key={`bottom-${activeModule.key}`}
          >
            {/* Sticky Notes Container */}
            <div className="flex flex-wrap gap-3">
              {/* Sticky Note 1 */}
              <div
                className={`sticky-note max-w-[220px] ${
                  activeModule.sticky1.type === "lavender"
                    ? "sticky-note-lavender"
                    : activeModule.sticky1.type === "amber"
                    ? "sticky-note-amber"
                    : "sticky-note-sky"
                }`}
              >
                <p className="font-bold text-[11px] mb-1">{activeModule.sticky1.label}</p>
                <p className="text-xs leading-snug">{activeModule.sticky1.text}</p>
              </div>

              {/* Sticky Note 2 */}
              <div
                className={`sticky-note max-w-[190px] ${
                  activeModule.sticky2.type === "sky"
                    ? "sticky-note-sky"
                    : activeModule.sticky2.type === "lavender"
                    ? "sticky-note-lavender"
                    : "sticky-note-amber"
                }`}
              >
                <p className="font-bold text-[11px] mb-1">{activeModule.sticky2.label}</p>
                <p className="text-xs leading-snug">{activeModule.sticky2.text}</p>
              </div>
            </div>

            {/* Right Chat Card */}
            <div className="rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface)] p-3.5 shadow-sm text-xs font-sans transition-all duration-150 hover:shadow-md">
              <div className="text-[10px] font-mono text-[var(--dp-text-3)] uppercase font-bold tracking-wider mb-1.5 flex items-center justify-between">
                <span>CODEBASE AGENT CITATION</span>
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--dp-emerald)]" />
              </div>
              <div className="rounded-md bg-[var(--dp-surface-2)] p-2 text-xs text-[var(--dp-text)] font-medium">
                &ldquo;{activeModule.chat.prompt}&rdquo;
              </div>
              <div className="mt-2 text-[11px] text-[var(--dp-text-2)] flex items-start gap-1.5 leading-relaxed">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--dp-accent)]" />
                <span>{activeModule.chat.response}</span>
              </div>
              {activeModule.chat.citation ? (
                <div className="mt-2 border-t border-[var(--dp-border-subtle)] pt-1.5 font-mono text-[10px] text-[var(--dp-text-3)]">
                  📄 {activeModule.chat.citation}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
