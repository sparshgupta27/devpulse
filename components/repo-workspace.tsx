"use client";

import { useState } from "react";
import { InsightTool } from "@/components/insights/insight-tool";
import { CodeSearch } from "@/components/code-search";
import { CodebaseGraph } from "@/components/codebase-graph";

type WorkspaceTab = "chat" | "insights" | "graph";

const tabs: Array<{ key: WorkspaceTab; label: string; icon: JSX.Element }> = [
  {
    key: "chat",
    label: "Code Chat",
    icon: (
      <svg fill="none" height={15} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24" width={15}>
        <rect height="16" rx="2" width="18" x="3" y="4" />
        <path d="m8 10 2 2-2 2M13 14h3" />
      </svg>
    )
  },
  {
    key: "insights",
    label: "Insights",
    icon: (
      <svg fill="none" height={15} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24" width={15}>
        <path d="M3 3v18h18M7 15l4-6 4 3 5-8" />
      </svg>
    )
  },
  {
    key: "graph",
    label: "Structure Graph",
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
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("chat");
  const [owner, name] = repoFullName.includes("/") ? repoFullName.split("/") : [null, repoFullName];

  return (
    <section className="mx-auto flex max-w-5xl flex-col gap-5 px-6 py-7">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--dp-surface-2)] border border-[var(--dp-border)]">
          <svg fill="currentColor" className="h-5 w-5 text-[var(--dp-text-2)]" viewBox="0 0 24 24">
            <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
          </svg>
        </div>
        <h2 className="truncate text-xl font-semibold tracking-tight text-[var(--dp-text)]">
          {owner ? <span className="font-normal text-[var(--dp-text-3)]">{owner} / </span> : null}
          {name}
        </h2>
      </div>

      <div className="tab-bar">
        {tabs.map((tab) => (
          <button
            className={`tab-bar__item tab-bar__item--accent ${activeTab === tab.key ? "tab-bar__item--active" : ""}`}
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            type="button"
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      <div className={activeTab === "chat" ? "anim-fade-in" : "hidden"}>
        <CodeSearch activeRepoId={repoId} />
      </div>

      <div className={activeTab === "insights" ? "anim-fade-in" : "hidden"}>
        <InsightTool activeRepoId={repoId} />
      </div>

      <div className={activeTab === "graph" ? "anim-fade-in" : "hidden"}>
        <CodebaseGraph activeRepoId={repoId} />
      </div>

      <footer className="border-t border-[var(--dp-border)] pb-6 pt-4 text-center">
        <p className="text-xs text-[var(--dp-text-3)]">
          DevPulse — answers operational questions about a repo&apos;s review process from its GitHub event stream.
        </p>
      </footer>
    </section>
  );
}
