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
  "What does the caching layer do?"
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
        // Transient network/dev-reload hiccup - the next tick will retry.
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
    <section className="surface-card anim-slide-up flex flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--dp-border-subtle)] p-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--dp-surface-2)]">
            <svg className="h-5 w-5 text-[var(--dp-text-2)]" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[var(--dp-text)]">Code Chat</h2>
            <p className="truncate text-xs text-[var(--dp-text-3)]">{status}</p>
          </div>
        </div>
        <button
          className="shrink-0 rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface)] px-3.5 py-2 text-xs font-medium text-[var(--dp-text-2)] transition-all duration-200 hover:border-[var(--dp-accent)] hover:text-[var(--dp-accent)] disabled:cursor-not-allowed disabled:opacity-50"
          disabled={isIndexing}
          onClick={indexCodebase}
          type="button"
        >
          {isIndexing ? "Indexing..." : "Re-index"}
        </button>
      </div>

      <div className="chat-thread px-4 py-4" ref={threadRef}>
        {exchanges.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 py-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--dp-surface-2)]">
              <svg className="h-6 w-6 text-[var(--dp-text-3)]" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <p className="max-w-sm text-sm text-[var(--dp-text-3)]">
              Ask anything about this codebase — answers are grounded in indexed source with file:line citations.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {suggestedQuestions.map((suggestion) => (
                <button
                  className="rounded-full border border-[var(--dp-border)] px-3 py-1.5 text-xs text-[var(--dp-text-2)] transition-colors duration-150 hover:border-[var(--dp-accent)] hover:text-[var(--dp-accent)] disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={isSearching || !activeRepoId}
                  key={suggestion}
                  onClick={() => searchCode(suggestion)}
                  type="button"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          exchanges.map((exchange) => (
            <div className="anim-scale-in flex flex-col gap-2" key={exchange.id}>
              <div className="chat-bubble chat-bubble--user">{exchange.query}</div>
              <div className="chat-bubble chat-bubble--assistant">
                {exchange.answer || "No grounded answer found for this question."}
                {exchange.sources.length > 0 ? (
                  <div className="mt-3 flex flex-col gap-1.5 border-t border-[var(--dp-border)] pt-3">
                    {exchange.sources.map((source) => (
                      <div
                        className="flex items-center justify-between gap-3 text-xs text-[var(--dp-text-3)]"
                        key={source.id}
                      >
                        <span className="truncate" style={{ fontFamily: "var(--font-mono), monospace" }}>
                          {source.filePath}:{source.startLine}-{source.endLine}
                          {source.functionName ? ` (${source.functionName})` : ""}
                        </span>
                        <span className="shrink-0 rounded bg-[var(--dp-surface-3)] px-1.5 py-0.5 font-medium">
                          {source.similarity}%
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
          <div className="chat-bubble chat-bubble--assistant flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--dp-text-3)]" style={{ animationDelay: "0ms" }} />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--dp-text-3)]" style={{ animationDelay: "120ms" }} />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--dp-text-3)]" style={{ animationDelay: "240ms" }} />
          </div>
        ) : null}
      </div>

      <div className="flex gap-2 border-t border-[var(--dp-border)] p-3">
        <input
          className="min-h-10 flex-1 rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface)] px-3 py-2 text-sm text-[var(--dp-text)] placeholder:text-[var(--dp-text-3)] focus:border-[var(--dp-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--dp-accent)]"
          disabled={isSearching}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              searchCode();
            }
          }}
          placeholder="Ask about this codebase..."
          value={query}
        />
        <button
          className="w-fit rounded-xl bg-[var(--dp-accent)] px-4 py-2 text-sm font-medium text-white transition-all duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={isSearching}
          onClick={() => searchCode()}
          type="button"
        >
          {isSearching ? "Asking..." : "Ask"}
        </button>
      </div>
    </section>
  );
}
