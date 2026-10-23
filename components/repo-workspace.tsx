"use client";

import { useState } from "react";
import Link from "next/link";
import { InsightTool } from "@/components/insights/insight-tool";
import { CodeSearch } from "@/components/code-search";
import { CodebaseGraph } from "@/components/codebase-graph";

type WorkspaceTab = "insights" | "chat" | "graph";

const tabs: Array<{ key: WorkspaceTab; label: string; count?: string; icon: JSX.Element }> = [
  {
    key: "insights",
    label: "Review Insights",
    count: "4 verdicts",
    icon: (
      <svg fill="none" height={15} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24" width={15}>
        <path d="M3 3v18h18M7 15l4-6 4 3 5-8" />
      </svg>
    )
  },
  {
    key: "chat",
    label: "Codebase Q&A",
    count: "source cited",
    icon: (
      <svg fill="none" height={15} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24" width={15}>
        <rect height="16" rx="2" width="18" x="3" y="4" />
        <path d="m8 10 2 2-2 2M13 14h3" />
      </svg>
    )
  },
  {
    key: "graph",
    label: "Structure Graph",
    count: "interactive",
    icon: (
      <svg fill="none" height={15} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24" width={15}>
        <circle cx="6" cy="6" r="2.5" />
        <circle cx="6" cy="18" r="2.5" />
        <circle cx="18" cy="12" r="2.5" />
        <path d="M8.2 7.2 15.8 11M8.2 16.8 15.8 13" />
      </svg>
    )
  }
];

export function RepoWorkspace({ repoId, repoFullName }: { repoId: string; repoFullName: string }) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("insights");
  // Panels mount on first visit and then stay mounted, so switching back keeps their state.
  const [visitedTabs, setVisitedTabs] = useState<Set<WorkspaceTab>>(() => new Set(["insights"]));
  const [owner, name] = repoFullName.includes("/") ? repoFullName.split("/") : [null, repoFullName];
  const activeTabIndex = tabs.findIndex((t) => t.key === activeTab);

  return (
    <section className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-8 anim-page-enter">
      {/* Top Workspace Header Card */}
      <div className="surface-card overflow-hidden border border-[var(--dp-border)] shadow-sm">
        {/* Ochre Architectural Ribbon */}
        <div className="editorial-ribbon">
          <div className="flex items-center gap-3">
            <div className="flex gap-1">
              <span className="h-2 w-2 rounded-sm bg-[#1a1708]" />
              <span className="h-2 w-2 rounded-sm bg-[#1a1608]/60" />
            </div>
            <span>WORKSPACE / REPOSITORY / {repoFullName.toUpperCase()}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1a1708] animate-pulse" />
            <span>OPERATIONAL STREAM · ACTIVE</span>
          </div>
        </div>

        {/* Header Content */}
        <div className="p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--dp-surface-2)] border border-[var(--dp-border)] text-[var(--dp-text)]">
              <svg fill="currentColor" className="h-6 w-6" viewBox="0 0 24 24">
                <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <Link className="text-xs font-mono text-[var(--dp-text-3)] hover:text-[var(--dp-accent)] transition-colors duration-150" href="/">
                  ← Back to Workspaces
                </Link>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--dp-text)]">
                {owner ? <span className="font-normal text-[var(--dp-text-3)]">{owner} / </span> : null}
                {name}
              </h1>
            </div>
          </div>

          {/* Architectural Segmented Tabs with Smooth Pill Indicator */}
          <div className="tab-bar isolate relative">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute rounded-[7px] bg-[var(--dp-accent)] shadow-sm"
              style={{
                top: "4px",
                bottom: "4px",
                left: `${4 + activeTabIndex * (100 / tabs.length)}%`,
                width: `calc(${100 / tabs.length}% - 8px)`,
                transition: "left 160ms cubic-bezier(0.16, 1, 0.3, 1)",
                zIndex: 0,
                boxShadow: "0 2px 6px rgba(222, 152, 39, 0.28)"
              }}
            />
            {tabs.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  className={`tab-bar__item z-10 ${
                    isActive ? "text-[#1a1608] font-bold" : "text-[var(--dp-text-2)] hover:text-[var(--dp-text)]"
                  }`}
                  key={tab.key}
                  onClick={() => {
                    setActiveTab(tab.key);
                    setVisitedTabs((previous) => (previous.has(tab.key) ? previous : new Set(previous).add(tab.key)));
                  }}
                  type="button"
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tab Panels with Cross-Fade */}
      {visitedTabs.has("insights") ? (
        <div className={activeTab === "insights" ? "anim-fade-in" : "hidden"} key={`panel-${repoId}-insights`}>
          <InsightTool activeRepoId={repoId} />
        </div>
      ) : null}

      {visitedTabs.has("chat") ? (
        <div className={activeTab === "chat" ? "anim-fade-in" : "hidden"} key={`panel-${repoId}-chat`}>
          <CodeSearch activeRepoId={repoId} />
        </div>
      ) : null}

      {visitedTabs.has("graph") ? (
        <div className={activeTab === "graph" ? "anim-fade-in" : "hidden"} key={`panel-${repoId}-graph`}>
          <CodebaseGraph activeRepoId={repoId} />
        </div>
      ) : null}

      <footer className="mt-8 border-t border-[var(--dp-border)] pt-6 pb-4 text-center">
        <p className="text-xs text-[var(--dp-text-3)] font-mono">
          DevPulse — Realtime verdicts on PR latency, single-owner bottlenecks, and grounded code intelligence.
        </p>
      </footer>
    </section>
  );
}
