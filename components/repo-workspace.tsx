"use client";

import { useState } from "react";
import { InsightTool } from "@/components/insights/insight-tool";
import { CodeSearch } from "@/components/code-search";
import { CodebaseGraph } from "@/components/codebase-graph";

type WorkspaceTab = "chat" | "insights" | "graph";

const tabs: Array<{ key: WorkspaceTab; label: string }> = [
  { key: "chat", label: "Code Chat" },
  { key: "insights", label: "Insights" },
  { key: "graph", label: "Structure Graph" }
];

export function RepoWorkspace({ repoId, repoFullName }: { repoId: string; repoFullName: string }) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("chat");

  return (
    <section className="mx-auto flex max-w-5xl flex-col gap-4 px-6 py-6">
      <h2 className="truncate text-lg font-semibold text-[var(--dp-text)]">{repoFullName}</h2>

      <div className="flex gap-1.5 border-b border-[var(--dp-border)] pb-3">
        {tabs.map((tab) => (
          <button
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-all duration-150 ${
              activeTab === tab.key
                ? "bg-[var(--dp-accent)] text-white"
                : "text-[var(--dp-text-2)] hover:bg-[var(--dp-surface-2)]"
            }`}
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            type="button"
          >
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
