"use client";

import { useState } from "react";

type ModuleKey = "review-latency" | "ai-workflow" | "design-system" | "code-graph";

interface ModuleConfig {
  key: ModuleKey;
  title: string;
  badge: string;
  diagramTitle: string;
  diagramStatus: string;
  steps: Array<{ label: string; isAccent?: boolean; isBranch?: boolean; branchText?: string }>;
  sticky1: { type: "lavender" | "sky" | "amber"; text: string };
  sticky2: { type: "lavender" | "sky" | "amber"; text: string };
  chat: { prompt: string; response: string };
}

const modules: ModuleConfig[] = [
  {
    key: "review-latency",
    title: "Review Latency",
    badge: "BENCH · LIVE",
    diagramTitle: "WORKSPACE / REVIEW-STREAM",
    diagramStatus: "BENCH · LIVE",
    steps: [
      { label: "BRIEF" },
      { label: "EXPLORE" },
      { label: "IN THE SYSTEM?", isBranch: true, branchText: "YES ➔" },
      { label: "REUSE" },
      { label: "SHIP", isAccent: true }
    ],
    sticky1: {
      type: "lavender",
      text: "Reuse before you add. Every new pattern is a thing somebody has to maintain."
    },
    sticky2: {
      type: "sky",
      text: "Empty state? ask structure graph"
    },
    chat: {
      prompt: "make the rail crop the second citation",
      response: "On it — a 24px reveal on the second. Editing WorkRail.tsx"
    }
  },
  {
    key: "ai-workflow",
    title: "AI Workflow",
    badge: "AGENTS · DAILY",
    diagramTitle: "WORKSPACE / AGENT-RAG",
    diagramStatus: "STREAM · ACTIVE",
    steps: [
      { label: "QUERY" },
      { label: "AST EMBED" },
      { label: "CHUNK MATCH?", isBranch: true, branchText: "96% ➔" },
      { label: "SYNTHESIS" },
      { label: "GROUNDED", isAccent: true }
    ],
    sticky1: {
      type: "lavender",
      text: "Syntax-aware AST chunks ground answers with exact file:line citations."
    },
    sticky2: {
      type: "sky",
      text: "Index refreshed — 142 functions parsed & ready for search."
    },
    chat: {
      prompt: "Where is GitHub webhook ingestion handled?",
      response: "app/api/github/webhook/route.ts:18-72 (96% similarity)"
    }
  },
  {
    key: "design-system",
    title: "Design System",
    badge: "LIBRARY · 12 PARTS",
    diagramTitle: "WORKSPACE / DESIGN-TOKENS",
    diagramStatus: "TOKENS · SYNCED",
    steps: [
      { label: "TOKENS" },
      { label: "PRIMITIVES" },
      { label: "A11Y PASS?", isBranch: true, branchText: "100% ➔" },
      { label: "COMPOSE" },
      { label: "PUBLISH", isAccent: true }
    ],
    sticky1: {
      type: "amber",
      text: "Warm editorial palette: #DE9827 ochre amber on #F6F4EB linen canvas."
    },
    sticky2: {
      type: "lavender",
      text: "All components support seamless light & warm graphite dark mode."
    },
    chat: {
      prompt: "Check contrast ratio for button labels",
      response: "Passed WCAG AAA — 8.4:1 contrast on ochre amber surfaces."
    }
  },
  {
    key: "code-graph",
    title: "Code Graph",
    badge: "END TO END · 8+ YRS",
    diagramTitle: "WORKSPACE / DEP-ANALYSIS",
    diagramStatus: "DAGRE · COMPILED",
    steps: [
      { label: "PARSE AST" },
      { label: "RESOLVE" },
      { label: "CIRCULAR?", isBranch: true, branchText: "NONE ➔" },
      { label: "CHURN MAP" },
      { label: "RENDER", isAccent: true }
    ],
    sticky1: {
      type: "sky",
      text: "Zero circular dependencies found across 48 module boundaries."
    },
    sticky2: {
      type: "lavender",
      text: "High churn files highlighted in red/amber heatmap clusters."
    },
    chat: {
      prompt: "Find most depended-upon internal utility",
      response: "lib/depgraph.ts referenced by 12 modules across /components"
    }
  }
];

export function ShowcaseCanvas() {
  const [activeKey, setActiveKey] = useState<ModuleKey>("review-latency");
  const activeModule = modules.find((m) => m.key === activeKey) ?? modules[0];

  return (
    <div className="surface-card overflow-hidden border border-[var(--dp-border)] shadow-md transition-all duration-300">
      {/* Signature Golden Ribbon Bar */}
      <div className="editorial-ribbon">
        <div className="flex items-center gap-2.5">
          <div className="flex gap-1">
            <span className="h-2 w-2 rounded-none bg-[#1a1608]" />
            <span className="h-2 w-2 rounded-none bg-[#1a1608]/70" />
            <span className="h-2 w-2 rounded-none bg-[#1a1608]/40" />
          </div>
          <span className="font-mono text-xs tracking-wider transition-all duration-300">
            PORTFOLIO / WORKSPACE / {activeModule.key.toUpperCase()}
          </span>
        </div>
        <div className="flex items-center gap-1.5 font-mono text-xs">
          <span className="h-1.5 w-1.5 rounded-none bg-[#1a1608] animate-pulse" />
          <span>READY</span>
        </div>
      </div>

      {/* Canvas Dot-Matrix Grid */}
      <div className="canvas-grid grid grid-cols-1 md:grid-cols-[220px_1fr] min-h-[420px] border-t border-[var(--dp-border)]">
        {/* Left Expertise Column (Interactive Buttons with Smooth Slider/Pills) */}
        <div className="border-b md:border-b-0 md:border-r border-[var(--dp-border)] bg-[var(--dp-surface-2)]/60 p-4 flex flex-col gap-4">
          <span className="text-[11px] font-mono font-bold tracking-widest text-[var(--dp-text-3)] uppercase select-none">
            EXPERTISE
          </span>

          <div className="relative flex flex-col gap-1.5 font-sans">
            {modules.map((mod) => {
              const isActive = mod.key === activeKey;
              return (
                <button
                  className={`group relative flex flex-col rounded-lg p-3 text-left transition-all duration-250 ease-out ${
                    isActive
                      ? "bg-[var(--dp-surface)] border border-[var(--dp-border)] shadow-sm scale-[1.02]"
                      : "hover:bg-[var(--dp-surface)]/70 hover:translate-x-0.5 border border-transparent"
                  }`}
                  key={mod.key}
                  onClick={() => setActiveKey(mod.key)}
                  type="button"
                >
                  <div className="flex items-center gap-2 text-xs font-bold transition-colors">
                    <span
                      className={`h-2 w-2 transition-all duration-250 ${
                        isActive
                          ? "bg-[var(--dp-text)] scale-110"
                          : "bg-[var(--dp-text-3)] group-hover:bg-[var(--dp-text-2)]"
                      }`}
                    />
                    <span
                      className={`${
                        isActive
                          ? "text-[var(--dp-text)]"
                          : "text-[var(--dp-text-2)] group-hover:text-[var(--dp-text)]"
                      }`}
                    >
                      {mod.title}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-mono block mt-0.5 pl-4 transition-colors ${
                      isActive ? "text-[var(--dp-text-3)]" : "text-[var(--dp-text-3)]/80"
                    }`}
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
            <span className="transition-all duration-300">{activeModule.diagramTitle}</span>
            <span className="transition-all duration-300">{activeModule.diagramStatus}</span>
          </div>

          {/* Central Flowchart Diagram with Smooth Keyed Entrance */}
          <div
            className="my-8 flex flex-col items-center justify-center gap-4 transition-all duration-300 anim-fade-in"
            key={`diagram-${activeModule.key}`}
          >
            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 font-sans text-xs">
              {activeModule.steps.map((step, idx) => (
                <div className="flex items-center gap-2.5 sm:gap-3" key={idx}>
                  <div
                    className={`rounded transition-all duration-200 cursor-default select-none ${
                      step.isAccent
                        ? "bg-[var(--dp-accent)] px-5 py-2 font-bold text-[#1a1608] shadow-sm hover:scale-105"
                        : "border border-[var(--dp-border)] bg-[var(--dp-surface)] px-3.5 py-2 text-[var(--dp-text)] font-semibold shadow-sm hover:border-[var(--dp-accent)]"
                    }`}
                  >
                    {step.label}
                  </div>

                  {step.isBranch ? (
                    <span className="text-[var(--dp-accent)] text-[10px] font-bold font-mono">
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
            className="grid gap-4 sm:grid-cols-[1fr_260px] items-end transition-all duration-300 anim-slide-up"
            key={`bottom-${activeModule.key}`}
          >
            {/* Sticky Notes Container */}
            <div className="flex flex-wrap gap-3">
              {/* Sticky Note 1 */}
              <div
                className={`sticky-note max-w-[210px] transition-transform duration-200 hover:-translate-y-0.5 ${
                  activeModule.sticky1.type === "lavender"
                    ? "sticky-note-lavender"
                    : activeModule.sticky1.type === "amber"
                    ? "sticky-note-amber"
                    : "sticky-note-sky"
                }`}
              >
                <p className="text-xs leading-snug">{activeModule.sticky1.text}</p>
              </div>

              {/* Sticky Note 2 */}
              <div
                className={`sticky-note max-w-[170px] transition-transform duration-200 hover:-translate-y-0.5 ${
                  activeModule.sticky2.type === "sky"
                    ? "sticky-note-sky"
                    : activeModule.sticky2.type === "lavender"
                    ? "sticky-note-lavender"
                    : "sticky-note-amber"
                }`}
              >
                <p className="text-xs leading-snug">{activeModule.sticky2.text}</p>
              </div>
            </div>

            {/* Right Chat Card from Reference */}
            <div className="rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface)] p-3.5 shadow-sm text-xs font-sans transition-all duration-200 hover:shadow-md">
              <div className="text-[10px] font-mono text-[var(--dp-text-3)] uppercase font-bold tracking-wider mb-1.5 flex items-center justify-between">
                <span>CHAT</span>
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--dp-emerald)]" />
              </div>
              <div className="rounded-md bg-[var(--dp-surface-2)] p-2 text-xs text-[var(--dp-text)] font-medium">
                {activeModule.chat.prompt}
              </div>
              <div className="mt-2 text-[11px] text-[var(--dp-text-2)] flex items-start gap-1.5">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--dp-text)]" />
                <span>{activeModule.chat.response}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
