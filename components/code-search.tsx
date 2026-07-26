"use client";

import { useState, useEffect } from "react";

type CodeSearchResult = {
  id: string;
  filePath: string;
  startLine: number;
  endLine: number;
};

export function CodeSearch({ activeRepoId }: { activeRepoId: string | null }) {
  const [status, setStatus] = useState("Index the codebase to explore its architecture");
  const [isIndexing, setIsIndexing] = useState(false);

  useEffect(() => {
    setStatus("Index the codebase to explore its architecture");
  }, [activeRepoId]);

  async function indexCodebase() {
    if (!activeRepoId) {
      setStatus("Please select a specific repository to index.");
      return;
    }

    setIsIndexing(true);
    setStatus("Starting codebase indexing...");
    try {
      const response = await fetch("/api/codebase/index", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoId: activeRepoId ?? undefined })
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Indexing failed");

      const poll = window.setInterval(async () => {
        const repoParam = activeRepoId ? `?repoId=${activeRepoId}` : "";
        const statusResponse = await fetch(`/api/codebase/index${repoParam}`, { cache: "no-store" });
        if (!statusResponse.ok) return;
        const statusData = (await statusResponse.json()) as { status: string; chunks: number };
        if (statusData.status === "complete" || statusData.status === "failed") {
          window.clearInterval(poll);
          setIsIndexing(false);
          setStatus(statusData.status === "complete" ? `Indexed ${statusData.chunks} code chunks` : "Codebase indexing failed");
        } else {
          setStatus(`Indexing codebase... ${statusData.chunks} chunks ready`);
        }
      }, 2000);
    } catch (error) {
      setIsIndexing(false);
      setStatus(error instanceof Error ? error.message : "Indexing failed");
    }
  }

  return (
    <section className="glass-card p-5 anim-slide-up">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--dp-surface-2)]">
            <svg className="h-5 w-5 text-[var(--dp-text-2)]" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24">
              <path d="M4 22h14a2 2 0 0 0 2-2V7.5L14.5 2H6a2 2 0 0 0-2 2v4" />
              <polyline points="14 2 14 8 20 8" />
              <path d="M2 15h10" />
              <path d="m9 18 3-3-3-3" />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--dp-text)]">Codebase Indexer</h2>
            <p className="text-xs text-[var(--dp-text-3)]">Prepare repository for architecture generation</p>
          </div>
        </div>

        <button
          className="w-fit rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface)] px-4 py-2 text-sm font-medium text-[var(--dp-text-2)] transition-all duration-200 hover:border-[var(--dp-indigo)] hover:text-[var(--dp-indigo)] disabled:cursor-not-allowed disabled:opacity-50"
          disabled={!activeRepoId || isIndexing}
          onClick={indexCodebase}
          type="button"
        >
          {isIndexing ? "Indexing..." : "Index project"}
        </button>
      </div>

      <div className="mt-5 rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface-2)] px-4 py-3 text-xs text-[var(--dp-text-3)]">
        {status}
      </div>
    </section>
  );
}
