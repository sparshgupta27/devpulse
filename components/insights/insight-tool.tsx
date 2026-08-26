"use client";

import { useEffect, useState } from "react";

type InsightBadge = "pass" | "warn" | "fail" | null;

type InsightResponse = {
  question: string;
  verdict: string;
  badge: InsightBadge;
  evidence: {
    columns: string[];
    rows: (string | number)[][];
  };
  meta: {
    windowDays: number;
    computedAt: string;
    sampleSize: number;
    excluded?: string;
    trend?: "up" | "down" | "flat";
  };
};

type QuestionKey = "this-week" | "stalled-prs" | "review-latency" | "single-owner-files";

const questionTabs: Array<{ key: QuestionKey; label: string }> = [
  { key: "this-week", label: "This week" },
  { key: "stalled-prs", label: "Stalled PRs" },
  { key: "review-latency", label: "Review latency" },
  { key: "single-owner-files", label: "Single-owner files" }
];

const windowOptions = [7, 30, 90];

function badgeClass(badge: InsightBadge) {
  if (badge === "pass") return "badge badge-elite";
  if (badge === "warn") return "badge badge-warning";
  if (badge === "fail") return "badge badge-critical";
  return "";
}

function badgeLabel(badge: InsightBadge) {
  if (badge === "pass") return "PASS";
  if (badge === "warn") return "WARN";
  if (badge === "fail") return "FAIL";
  return null;
}

function trendArrow(trend?: "up" | "down" | "flat") {
  if (trend === "up") return <span style={{ color: "var(--dp-emerald)" }}>▲ trending up</span>;
  if (trend === "down") return <span style={{ color: "var(--dp-rose)" }}>▼ trending down</span>;
  if (trend === "flat") return <span style={{ color: "var(--dp-text-3)" }}>▬ flat</span>;
  return null;
}

export function InsightTool({ activeRepoId }: { activeRepoId: string | null }) {
  const [windowDays, setWindowDays] = useState(30);
  const [activeQuestion, setActiveQuestion] = useState<QuestionKey>("this-week");
  const [results, setResults] = useState<Partial<Record<QuestionKey, InsightResponse>>>({});
  const [loading, setLoading] = useState<Partial<Record<QuestionKey, boolean>>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setResults({});
    setError(null);

    if (!activeRepoId) return;

    let cancelled = false;

    async function loadAll() {
      setLoading(Object.fromEntries(questionTabs.map((tab) => [tab.key, true])) as Record<QuestionKey, boolean>);

      await Promise.all(
        questionTabs.map(async (tab) => {
          try {
            const response = await fetch(`/api/insights/${activeRepoId}/${tab.key}?windowDays=${windowDays}`, {
              cache: "no-store"
            });
            if (!response.ok) throw new Error(`Failed to load ${tab.label}`);
            const data = (await response.json()) as InsightResponse;
            if (!cancelled) {
              setResults((previous) => ({ ...previous, [tab.key]: data }));
            }
          } catch {
            if (!cancelled) setError("Some questions could not be answered right now.");
          } finally {
            if (!cancelled) {
              setLoading((previous) => ({ ...previous, [tab.key]: false }));
            }
          }
        })
      );
    }

    loadAll();

    return () => {
      cancelled = true;
    };
  }, [activeRepoId, windowDays]);

  if (!activeRepoId) {
    return (
      <section className="surface-card p-8 anim-slide-up text-center">
        <h2 className="text-lg font-semibold text-[var(--dp-text)]">Pick a repository to get answers</h2>
        <p className="mt-2 text-sm text-[var(--dp-text-3)]">
          Select a connected repository above — DevPulse will answer four operational questions about it from its
          GitHub event stream.
        </p>
      </section>
    );
  }

  const active = results[activeQuestion];
  const isLoading = loading[activeQuestion];

  return (
    <section className="surface-card anim-slide-up overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-[var(--dp-border)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {questionTabs.map((tab) => {
            const result = results[tab.key];
            const isActive = activeQuestion === tab.key;
            return (
              <button
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? "bg-[var(--dp-accent)] text-white"
                    : "text-[var(--dp-text-2)] hover:bg-[var(--dp-surface-2)]"
                }`}
                key={tab.key}
                onClick={() => setActiveQuestion(tab.key)}
                type="button"
              >
                {tab.label}
                {result?.badge ? (
                  <span
                    className={badgeClass(result.badge)}
                    style={isActive ? { background: "rgba(255,255,255,0.2)", color: "white" } : undefined}
                  >
                    {badgeLabel(result.badge)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {windowOptions.map((days) => (
            <button
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150 ${
                windowDays === days
                  ? "border border-[var(--dp-accent)] text-[var(--dp-accent)]"
                  : "border border-[var(--dp-border)] text-[var(--dp-text-3)] hover:border-[var(--dp-text-3)]"
              }`}
              key={days}
              onClick={() => setWindowDays(days)}
              type="button"
            >
              {days}d
            </button>
          ))}
        </div>
      </div>

      <div className="p-6">
        {isLoading && !active ? (
          <div className="flex flex-col gap-3">
            <div className="skeleton h-8 w-3/4" />
            <div className="skeleton h-4 w-1/3" />
            <div className="skeleton mt-4 h-32 w-full" />
          </div>
        ) : active ? (
          <div className="anim-fade-in flex flex-col gap-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <p className="text-xl font-semibold leading-snug text-[var(--dp-text)] sm:text-2xl">{active.verdict}</p>
              <div className="flex shrink-0 items-center gap-2">
                {active.badge ? <span className={badgeClass(active.badge)}>{badgeLabel(active.badge)}</span> : null}
                {trendArrow(active.meta.trend)}
              </div>
            </div>

            {active.evidence.rows.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-[var(--dp-border-subtle)]">
                <table className="w-full min-w-[480px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[var(--dp-border-subtle)] bg-[var(--dp-surface-2)] text-left text-xs uppercase tracking-wide text-[var(--dp-text-3)]">
                      {active.evidence.columns.map((column) => (
                        <th className="px-3 py-2 font-medium" key={column}>
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {active.evidence.rows.map((row, rowIdx) => (
                      <tr
                        className="border-b border-[var(--dp-border-subtle)] last:border-0 hover:bg-[var(--dp-surface-2)]"
                        key={rowIdx}
                      >
                        {row.map((cell, cellIdx) => (
                          <td className="px-3 py-2 text-[var(--dp-text-2)]" key={cellIdx}>
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface)] px-4 py-6 text-center text-sm text-[var(--dp-text-3)]">
                {active.meta.excluded ? `Not enough data yet — ${active.meta.excluded}.` : "No evidence rows for this window."}
              </p>
            )}

            <p className="text-[10px] text-[var(--dp-text-3)]">
              window: {active.meta.windowDays}d · sample size: {active.meta.sampleSize}
              {active.meta.excluded ? ` · excluded: ${active.meta.excluded}` : ""} · computed{" "}
              {new Date(active.meta.computedAt).toLocaleTimeString()}
            </p>
          </div>
        ) : error ? (
          <p className="text-center text-sm text-[var(--dp-rose)]">{error}</p>
        ) : null}
      </div>
    </section>
  );
}
