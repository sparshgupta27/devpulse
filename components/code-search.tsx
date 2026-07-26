"use client";

import { useState, useEffect } from "react";

type CodeSearchResult = {
  id: string;
  filePath: string;
  startLine: number;
  endLine: number;
  functionName: string | null;
  content: string;
  similarity: number;
};

export function CodeSearch({ activeRepoId }: { activeRepoId: string | null }) {
  const [query, setQuery] = useState("Where is authentication handled?");
  const [results, setResults] = useState<CodeSearchResult[]>([]);
  const [answer, setAnswer] = useState("");
  const [status, setStatus] = useState("Index the codebase, then ask a grounded question");
  const [isSearching, setIsSearching] = useState(false);
  const [isIndexing, setIsIndexing] = useState(false);

  useEffect(() => {
    setResults([]);
    setAnswer("");
    setStatus("Index the codebase, then ask a grounded question");
  }, [activeRepoId]);

  async function searchCode() {
    if (!activeRepoId) {
      setStatus("Please select a specific repository to search.");
      return;
    }

    const trimmedQuery = query.trim();

    if (!trimmedQuery) {
      setStatus("Type a code question or keyword");
      return;
    }

    setIsSearching(true);
    setStatus("Searching indexed code...");

    try {
      const response = await fetch("/api/codebase/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmedQuery, repoId: activeRepoId ?? undefined })
      });
      const data = (await response.json()) as { answer?: string; sources?: CodeSearchResult[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Code search failed");
      const matches = data.sources ?? [];

      setResults(matches);
      setAnswer(data.answer ?? "");
      setStatus(matches.length ? `${matches.length} grounded sources found` : "No indexed sources found");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Code search failed");
    } finally {
      setIsSearching(false);
    }
  }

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
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--dp-text)]">Codebase Q&amp;A</h2>
            <p className="text-xs text-[var(--dp-text-3)]">{status}</p>
          </div>
        </div>
        <div className="flex flex-col gap-2 md:flex-row">
          <input
            className="min-h-10 rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface)] px-3 py-2 text-sm text-[var(--dp-text)] placeholder:text-[var(--dp-text-3)] focus:border-[var(--dp-indigo)] focus:outline-none focus:ring-1 focus:ring-[var(--dp-indigo)]"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                searchCode();
              }
            }}
            placeholder="Search code..."
            value={query}
          />
          <button
            className="w-fit rounded-xl bg-[var(--dp-indigo)] px-4 py-2 text-sm font-medium text-white transition-all duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isSearching}
            onClick={searchCode}
            type="button"
          >
            {isSearching ? "Searching..." : "Ask"}
          </button>
          <button
            className="w-fit rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface)] px-4 py-2 text-sm font-medium text-[var(--dp-text-2)] transition-all duration-200 hover:border-[var(--dp-indigo)] hover:text-[var(--dp-indigo)] disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isIndexing}
            onClick={indexCodebase}
            type="button"
          >
            {isIndexing ? "Indexing..." : "Index project"}
          </button>
        </div>
      </div>

      {answer ? (
        <div className="mt-4 rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface)] p-4 text-sm leading-6 text-[var(--dp-text-2)] whitespace-pre-wrap">
          {answer}
        </div>
      ) : null}

      {results.length > 0 ? (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {results.map((result, idx) => (
            <article
              className="anim-scale-in group rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface)] p-3 transition-all duration-200 hover:border-[var(--dp-border)] hover:shadow-md"
              key={`${result.filePath}-${result.startLine}`}
              style={{ animationDelay: `${idx * 0.06}s` }}
            >
              <div className="flex items-center gap-2">
                <svg className="h-3.5 w-3.5 shrink-0 text-[var(--dp-text-3)]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <p className="text-xs font-medium text-[var(--dp-text)] transition-colors group-hover:text-[var(--dp-indigo)]" style={{ fontFamily: "var(--font-mono), monospace" }}>
                  {result.filePath}:{result.startLine}-{result.endLine}
                  {result.functionName ? ` (${result.functionName})` : ""}
                </p>
              </div>
              <p className="mt-1.5 truncate rounded-lg bg-[var(--dp-surface-2)] px-2 py-1 text-xs text-[var(--dp-text-2)]" style={{ fontFamily: "var(--font-mono), monospace" }}>
                {result.similarity}% semantic match
              </p>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
