"use client";

import { useState, useEffect, useRef } from "react";

type CodeSearchResult = {
  id: string;
  filePath: string;
  startLine: number;
  endLine: number;
  functionName: string | null;
  content: string;
  similarity: number;
};

type Exchange = {
  id: string;
  query: string;
  answer: string;
  sources: CodeSearchResult[];
};

const suggestedQuestions = [
  "Where is authentication handled?",
  "How does the webhook ingestion work?",
  "What does the caching layer do?",
  "How is review latency calculated?"
];

export function CodeSearch({ activeRepoId }: { activeRepoId: string | null }) {
  const [query, setQuery] = useState("");
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [status, setStatus] = useState("Index the codebase, then ask a grounded question");
  const [isSearching, setIsSearching] = useState(false);
  const [isIndexing, setIsIndexing] = useState(false);
  const pollRef = useRef<number | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  function stopPolling() {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }

  useEffect(() => {
    setExchanges([]);
    stopPolling();

    if (!activeRepoId) {
      setStatus("Select a repository to auto-index it, then ask a grounded question");
      return;
    }

    let cancelled = false;
    setStatus("Checking codebase index...");

    (async () => {
      try {
        const response = await fetch(`/api/codebase/index?repoId=${activeRepoId}`, { cache: "no-store" });
        if (!response.ok || cancelled) return;
        const data = (await response.json()) as { status: string; chunks: number };
        if (cancelled) return;

        if (data.status === "complete") {
          setStatus(`Indexed ${data.chunks} code chunks`);
        } else if (data.status === "in_progress") {
          setIsIndexing(true);
          setStatus(`Indexing codebase... ${data.chunks} chunks ready`);
          pollIndexStatus(activeRepoId);
        } else {
          startIndexing(activeRepoId);
        }
      } catch {
        if (!cancelled) setStatus("Could not check codebase index status");
      }
    })();

    return () => {
      cancelled = true;
      stopPolling();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRepoId]);

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: "smooth" });
  }, [exchanges]);

  function pollIndexStatus(repoId: string) {
    stopPolling();
    pollRef.current = window.setInterval(async () => {
      try {
        const statusResponse = await fetch(`/api/codebase/index?repoId=${repoId}`, { cache: "no-store" });
        if (!statusResponse.ok) return;
        const statusData = (await statusResponse.json()) as { status: string; chunks: number };
        if (statusData.status === "complete" || statusData.status === "failed") {
          stopPolling();
          setIsIndexing(false);
          setStatus(statusData.status === "complete" ? `Indexed ${statusData.chunks} code chunks` : "Codebase indexing failed");
        } else {
          setStatus(`Indexing codebase... ${statusData.chunks} chunks ready`);
        }
      } catch {
        // Retry next tick
      }
    }, 2000);
  }

  async function startIndexing(repoId: string) {
    setIsIndexing(true);
    setStatus("Starting codebase indexing...");
    try {
      const response = await fetch("/api/codebase/index", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoId })
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Indexing failed");
      pollIndexStatus(repoId);
    } catch (error) {
      setIsIndexing(false);
      setStatus(error instanceof Error ? error.message : "Indexing failed");
    }
  }

  async function searchCode(questionOverride?: string) {
    if (!activeRepoId) {
      setStatus("Please select a specific repository to search.");
      return;
    }

    const trimmedQuery = (questionOverride ?? query).trim();

    if (!trimmedQuery) {
      setStatus("Type a code question or keyword");
      return;
    }

    setIsSearching(true);
    setQuery("");
    setStatus("Searching indexed code chunks...");

    try {
      const response = await fetch("/api/codebase/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmedQuery, repoId: activeRepoId ?? undefined })
      });
      const data = (await response.json()) as { answer?: string; sources?: CodeSearchResult[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Code search failed");
      const matches = data.sources ?? [];

      setExchanges((previous) => [
        ...previous,
        { id: `${Date.now()}-${previous.length}`, query: trimmedQuery, answer: data.answer ?? "", sources: matches }
      ]);
      setStatus(matches.length ? `${matches.length} grounded sources found` : "No indexed sources found");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Code search failed");
      setQuery(trimmedQuery);
    } finally {
      setIsSearching(false);
    }
  }

  function indexCodebase() {
    if (!activeRepoId) {
      setStatus("Please select a specific repository to index.");
      return;
    }

    startIndexing(activeRepoId);
  }

  return (
    <section className="surface-card anim-slide-up flex flex-col overflow-hidden border border-[var(--dp-border)]">
      {/* Top Header & Status Bar */}
      <div className="flex items-center justify-between gap-3 border-b border-[var(--dp-border)] bg-[var(--dp-surface-2)]/40 p-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--dp-surface-2)] border border-[var(--dp-border)] text-[var(--dp-text)]">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24">
              <rect height="16" rx="2" width="18" x="3" y="4" />
              <path d="m8 10 2 2-2 2M13 14h3" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-[var(--dp-text)]">Codebase Intelligence Q&amp;A</h2>
              <span className="badge badge-mono text-[10px]">AST Grounded</span>
            </div>
            <p className="truncate font-mono text-xs text-[var(--dp-text-3)]">{status}</p>
          </div>
        </div>

        <button
          className="btn-secondary text-xs shrink-0"
          disabled={isIndexing}
          onClick={indexCodebase}
          type="button"
        >
          {isIndexing ? "Indexing..." : "Re-index"}
        </button>
      </div>

      {/* Main Conversation / Transcript Area */}
      <div className="chat-thread canvas-grid-subtle p-6" ref={threadRef}>
        {exchanges.length === 0 ? (
          <div className="my-auto flex flex-col items-center justify-center gap-4 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--dp-surface)] border border-[var(--dp-border)] shadow-sm">
              <svg className="h-6 w-6 text-[var(--dp-accent)]" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24">
                <rect height="16" rx="2" width="18" x="3" y="4" />
                <path d="m8 10 2 2-2 2M13 14h3" />
              </svg>
            </div>
            <div className="max-w-md">
              <p className="font-bold text-sm text-[var(--dp-text)]">Ask anything about this codebase</p>
              <p className="mt-1 text-xs text-[var(--dp-text-3)]">
                Answers are grounded in indexed AST code chunks with exact file, line number, and function citations.
              </p>
            </div>

            {/* Quick Suggestion Sticky Chips */}
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {suggestedQuestions.map((suggestion) => (
                <button
                  className="rounded-lg border border-[var(--dp-border)] bg-[var(--dp-surface)] px-3 py-1.5 font-mono text-xs text-[var(--dp-text-2)] shadow-sm transition-all hover:border-[var(--dp-accent)] hover:bg-[var(--dp-ochre-bg)] hover:text-[var(--dp-text)] disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={isSearching || !activeRepoId}
                  key={suggestion}
                  onClick={() => searchCode(suggestion)}
                  type="button"
                >
                  💬 {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          exchanges.map((exchange) => (
            <div className="qa-entry anim-slide-up" key={exchange.id}>
              <p className="qa-question">{exchange.query}</p>
              <div className="qa-answer shadow-sm">
                <div className="text-[var(--dp-text)] leading-relaxed font-sans">{exchange.answer || "No grounded answer found for this question."}</div>
                {exchange.sources.length > 0 ? (
                  <div className="mt-4 flex flex-col gap-2 border-t border-[var(--dp-border)] pt-3 font-mono">
                    <span className="text-[10px] uppercase font-bold text-[var(--dp-text-3)]">Grounded Citations</span>
                    {exchange.sources.map((source) => (
                      <div
                        className="flex items-center justify-between gap-3 rounded-md bg-[var(--dp-surface)] border border-[var(--dp-border-subtle)] px-3 py-1.5 text-xs text-[var(--dp-text-2)]"
                        key={source.id}
                      >
                        <span className="truncate">
                          📄 {source.filePath}:{source.startLine}-{source.endLine}
                          {source.functionName ? ` (${source.functionName})` : ""}
                        </span>
                        <span className="shrink-0 rounded bg-[var(--dp-surface-2)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--dp-accent)]">
                          {source.similarity}% match
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          ))
        )}

        {isSearching ? (
          <div className="qa-answer flex items-center gap-2">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--dp-accent)]" />
            <span className="text-xs font-mono text-[var(--dp-text-2)]">Reading AST index and formulating grounded response...</span>
          </div>
        ) : null}
      </div>

      {/* Search Input Bar */}
      <div className="flex gap-2.5 border-t border-[var(--dp-border)] bg-[var(--dp-surface)] p-4">
        <input
          className="min-h-10 flex-1 rounded-lg border border-[var(--dp-border)] bg-[var(--dp-surface-2)]/50 px-4 py-2 text-sm text-[var(--dp-text)] placeholder:text-[var(--dp-text-3)] focus:border-[var(--dp-accent)] focus:bg-[var(--dp-surface)] focus:outline-none"
          disabled={isSearching}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              searchCode();
            }
          }}
          placeholder="Ask a question about authentication, controllers, database models..."
          value={query}
        />
        <button
          className="btn-primary text-xs shrink-0"
          disabled={isSearching}
          onClick={() => searchCode()}
          type="button"
        >
          {isSearching ? "Thinking..." : "Ask Question"}
        </button>
      </div>
    </section>
  );
}
