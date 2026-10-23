"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MarkdownAnswer } from "@/components/markdown-answer";

type CodeSearchSource = {
  filePath: string;
  startLine: number;
  endLine: number;
  functionName: string | null;
  similarity: number;
};

type Exchange = {
  id: string;
  query: string;
  answer: string;
  sources: CodeSearchSource[];
};

type IndexRun = {
  id: string;
  status: "running" | "complete" | "failed";
  stage: "queued" | "fetching" | "embedding" | "saving" | "done";
  filesTotal: number;
  filesDone: number;
  chunksTotal: number;
  chunksDone: number;
  error: string | null;
};

type IndexState = {
  status: string;
  chunks: number;
  run: IndexRun | null;
  modelMismatch?: boolean;
};

const suggestedQuestions = [
  "Where is authentication handled?",
  "How does the webhook ingestion work?",
  "What does the caching layer do?",
  "How is review latency calculated?"
];

const stageLabels: Record<IndexRun["stage"], string> = {
  queued: "Starting",
  fetching: "Fetching source files",
  embedding: "Generating embeddings",
  saving: "Saving the new index",
  done: "Done"
};

function runProgress(run: IndexRun) {
  switch (run.stage) {
    case "queued":
      return 2;
    case "fetching":
      return run.filesTotal ? 2 + Math.round((run.filesDone / run.filesTotal) * 28) : 5;
    case "embedding":
      return run.chunksTotal ? 30 + Math.round((run.chunksDone / run.chunksTotal) * 65) : 30;
    case "saving":
      return 97;
    default:
      return 100;
  }
}

function runDetail(run: IndexRun) {
  if (run.stage === "fetching" && run.filesTotal) return `${run.filesDone} / ${run.filesTotal} files`;
  if (run.stage === "embedding" && run.chunksTotal) return `${run.chunksDone} / ${run.chunksTotal} chunks`;
  return "";
}

export function CodeSearch({ activeRepoId }: { activeRepoId: string | null }) {
  const [query, setQuery] = useState("");
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [indexState, setIndexState] = useState<IndexState | null>(null);
  const [indexError, setIndexError] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);
  const repoRef = useRef(activeRepoId);
  repoRef.current = activeRepoId;

  const run = indexState?.run ?? null;
  const isRunning = isStarting || run?.status === "running";
  const hasIndex = (indexState?.chunks ?? 0) > 0;
  const lastRunFailed = !isRunning && run?.status === "failed";
  const canResume = lastRunFailed && (run?.stage === "embedding" || run?.stage === "saving");

  const fetchIndexState = useCallback(async (repoId: string) => {
    const response = await fetch(`/api/codebase/index?repoId=${repoId}`, { cache: "no-store" });
    const data = (await response.json()) as IndexState & { error?: string };
    if (!response.ok) throw new Error(data.error ?? "Could not load the codebase index status.");
    return data;
  }, []);

  const startIndexing = useCallback(async (repoId: string) => {
    setIsStarting(true);
    setIndexError(null);
    try {
      const response = await fetch("/api/codebase/index", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoId })
      });
      const data = (await response.json()) as { run?: IndexRun; error?: string };
      if (!response.ok || !data.run) throw new Error(data.error ?? "Indexing could not be started.");
      if (repoRef.current === repoId) {
        setIndexState((previous) => ({ status: "in_progress", chunks: previous?.chunks ?? 0, run: data.run! }));
      }
    } catch (error) {
      if (repoRef.current === repoId) setIndexError(error instanceof Error ? error.message : "Indexing could not be started.");
    } finally {
      if (repoRef.current === repoId) setIsStarting(false);
    }
  }, []);

  useEffect(() => {
    setExchanges([]);
    setIndexState(null);
    setIndexError(null);
    setSearchError(null);
    if (!activeRepoId) return;

    let cancelled = false;
    fetchIndexState(activeRepoId)
      .then((state) => {
        if (cancelled) return;
        setIndexState(state);
        // Only auto-start for a repo that has never been indexed; a failed run waits for an explicit retry.
        if (state.status === "pending" && !state.run) void startIndexing(activeRepoId);
      })
      .catch((error) => {
        if (!cancelled) setIndexError(error instanceof Error ? error.message : "Could not load the codebase index status.");
      });

    return () => {
      cancelled = true;
    };
  }, [activeRepoId, fetchIndexState, startIndexing]);

  useEffect(() => {
    if (!activeRepoId || run?.status !== "running") return;

    const interval = window.setInterval(async () => {
      try {
        const state = await fetchIndexState(activeRepoId);
        if (repoRef.current === activeRepoId) setIndexState(state);
      } catch {
        // Transient polling failure; the next tick retries.
      }
    }, 2000);

    return () => window.clearInterval(interval);
  }, [activeRepoId, run?.status, fetchIndexState]);

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: "smooth" });
  }, [exchanges]);

  async function searchCode(questionOverride?: string) {
    if (!activeRepoId) return;

    const trimmedQuery = (questionOverride ?? query).trim();
    if (trimmedQuery.length < 3) {
      setSearchError("Ask a question with at least 3 characters.");
      return;
    }

    setIsSearching(true);
    setSearchError(null);
    setQuery("");

    try {
      const response = await fetch("/api/codebase/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmedQuery, repoId: activeRepoId })
      });
      const data = (await response.json()) as { answer?: string; sources?: CodeSearchSource[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Code search failed");

      setExchanges((previous) => [
        ...previous,
        { id: `${Date.now()}-${previous.length}`, query: trimmedQuery, answer: data.answer ?? "", sources: data.sources ?? [] }
      ]);
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : "Code search failed");
      setQuery(trimmedQuery);
    } finally {
      setIsSearching(false);
    }
  }

  let statusLine = "Checking codebase index...";
  if (indexError) statusLine = indexError;
  else if (isRunning && run?.status === "running") statusLine = [stageLabels[run.stage], runDetail(run)].filter(Boolean).join(" · ");
  else if (isRunning) statusLine = "Starting indexing...";
  else if (lastRunFailed) statusLine = hasIndex ? "Last re-index failed. Answering from the previous index." : "Indexing failed";
  else if (indexState?.modelMismatch) statusLine = "Index was built with a different embedding model. Re-index to keep answering.";
  else if (indexState) statusLine = hasIndex ? `Indexed ${indexState.chunks} code chunks` : "Not indexed yet";

  const progress = run?.status === "running" ? runProgress(run) : 2;

  return (
    <section className="surface-card anim-slide-up flex flex-col overflow-hidden border border-[var(--dp-border)]">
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
              <span className="badge badge-mono text-[10px]">Source cited</span>
            </div>
            <p className="truncate font-mono text-xs text-[var(--dp-text-3)]">{statusLine}</p>
          </div>
        </div>

        <button
          className="btn-secondary text-xs shrink-0"
          disabled={isRunning || !activeRepoId}
          onClick={() => activeRepoId && startIndexing(activeRepoId)}
          type="button"
        >
          {isRunning ? (
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
              Indexing...
            </span>
          ) : canResume ? (
            "Resume indexing"
          ) : lastRunFailed || indexError ? (
            "Retry indexing"
          ) : (
            "Re-index"
          )}
        </button>
      </div>

      <div className="chat-thread canvas-grid-subtle p-6 min-h-[340px]" ref={threadRef}>
        {!hasIndex && isRunning ? (
          <div className="my-auto flex flex-col items-center justify-center py-10 text-center max-w-lg mx-auto anim-slide-up">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--dp-ochre-bg)] border border-[var(--dp-accent)]/50 shadow-md mb-4">
              <span className="inline-block h-6 w-6 rounded-full border-2 border-[var(--dp-accent)] border-t-transparent animate-spin" />
            </div>

            <h3 className="text-base font-bold text-[var(--dp-text)] mb-1">Indexing this codebase</h3>
            <p className="font-mono text-xs text-[var(--dp-accent-hover)] font-semibold mb-4 min-h-[20px]">
              {run?.status === "running" ? stageLabels[run.stage] : "Starting"}...
            </p>

            <div className="w-full bg-[var(--dp-surface-2)] rounded-full h-2.5 p-0.5 border border-[var(--dp-border)] mb-3 overflow-hidden">
              <div
                className="bg-gradient-to-r from-[var(--dp-accent)] to-[var(--dp-amber)] h-full rounded-full transition-all duration-700 ease-out"
                style={{ width: `${progress}%` }}
              />
            </div>

            <div className="flex items-center justify-between w-full text-[11px] font-mono text-[var(--dp-text-3)]">
              <span>{run?.status === "running" ? runDetail(run) : ""}</span>
              <span className="font-bold text-[var(--dp-text-2)]">{progress}%</span>
            </div>

            <div className="mt-5 rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface)] p-3 text-xs text-[var(--dp-text-2)] text-left w-full shadow-sm">
              <p className="font-semibold text-[var(--dp-text)] mb-1">What happens during indexing?</p>
              <p className="text-[11px] text-[var(--dp-text-3)] leading-relaxed">
                DevPulse reads the repository&apos;s source files, splits them into chunks, generates a semantic embedding for each one, and stores them so answers can cite exact files and lines.
              </p>
            </div>
          </div>
        ) : !hasIndex && (lastRunFailed || indexError) ? (
          <div className="my-auto flex flex-col items-center justify-center gap-3 py-12 text-center max-w-md mx-auto">
            <p className="font-bold text-sm text-[var(--dp-text)]">Indexing didn&apos;t finish</p>
            <p className="text-xs text-[var(--dp-text-3)]">{indexError ?? run?.error ?? "An unknown error stopped the indexing run."}</p>
            {canResume && run ? (
              <p className="text-xs text-[var(--dp-text-3)]">
                {run.chunksDone} of {run.chunksTotal} chunks are already embedded and saved.
              </p>
            ) : null}
            <button className="btn-primary text-xs" onClick={() => activeRepoId && startIndexing(activeRepoId)} type="button">
              {canResume ? "Resume indexing" : "Retry indexing"}
            </button>
          </div>
        ) : exchanges.length === 0 ? (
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
                {isRunning
                  ? "Re-indexing in the background. Answers use the current index until the new one is ready."
                  : "Answers are grounded in indexed code chunks with exact file and line citations."}
              </p>
            </div>

            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {suggestedQuestions.map((suggestion) => (
                <button
                  className="rounded-lg border border-[var(--dp-border)] bg-[var(--dp-surface)] px-3 py-1.5 font-mono text-xs text-[var(--dp-text-2)] shadow-sm transition-all hover:border-[var(--dp-accent)] hover:bg-[var(--dp-ochre-bg)] hover:text-[var(--dp-text)] hover:shadow active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={isSearching || !hasIndex}
                  key={suggestion}
                  onClick={() => searchCode(suggestion)}
                  style={{
                    transition:
                      "background-color 150ms cubic-bezier(0.16, 1, 0.3, 1), border-color 150ms cubic-bezier(0.16, 1, 0.3, 1), color 150ms cubic-bezier(0.16, 1, 0.3, 1), transform 120ms cubic-bezier(0.16, 1, 0.3, 1)"
                  }}
                  type="button"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          exchanges.map((exchange) => (
            <div className="qa-entry anim-morph" key={exchange.id}>
              <p className="qa-question">{exchange.query}</p>
              <div className="qa-answer shadow-sm">
                <MarkdownAnswer content={exchange.answer || "No grounded answer found for this question."} />
                {exchange.sources.length > 0 ? (
                  <div className="mt-4 flex flex-col gap-2 border-t border-[var(--dp-border)] pt-3 font-mono">
                    <span className="text-[10px] uppercase font-bold text-[var(--dp-text-3)]">Sources</span>
                    {exchange.sources.map((source, index) => (
                      <div
                        className="flex items-center justify-between gap-3 rounded-md bg-[var(--dp-surface)] border border-[var(--dp-border-subtle)] px-3 py-1.5 text-xs text-[var(--dp-text-2)] shadow-sm hover:shadow transition-shadow duration-150"
                        key={`${source.filePath}:${source.startLine}`}
                      >
                        <span className="truncate">
                          [{index + 1}] {source.filePath}:{source.startLine}-{source.endLine}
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
          <div className="qa-answer flex items-center gap-2 anim-morph">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--dp-accent)]" />
            <span className="text-xs font-mono text-[var(--dp-text-2)]">Searching the index and writing a grounded answer...</span>
          </div>
        ) : null}
      </div>

      {searchError ? (
        <p className="border-t border-[var(--dp-border)] bg-[var(--dp-surface)] px-4 pt-3 text-xs text-red-600">{searchError}</p>
      ) : null}

      <div className="flex gap-2.5 border-t border-[var(--dp-border)] bg-[var(--dp-surface)] p-4">
        <input
          className="min-h-10 flex-1 rounded-lg border border-[var(--dp-border)] bg-[var(--dp-surface-2)]/50 px-4 py-2 text-sm text-[var(--dp-text)] placeholder:text-[var(--dp-text-3)] transition-all duration-150 focus:border-[var(--dp-accent)] focus:bg-[var(--dp-surface)] focus:outline-none"
          disabled={isSearching || !hasIndex}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") searchCode();
          }}
          placeholder={hasIndex ? "Ask a question about authentication, controllers, database models..." : "Q&A unlocks once the first index is ready"}
          value={query}
        />
        <button
          className="btn-primary text-xs shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
          disabled={isSearching || !hasIndex}
          onClick={() => searchCode()}
          type="button"
        >
          {isSearching ? "Thinking..." : "Ask Question"}
        </button>
      </div>
    </section>
  );
}
