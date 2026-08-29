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

const questionTabs: Array<{ key: QuestionKey; label: string; num: string }> = [
  { key: "this-week", label: "This week's pace", num: "01" },
  { key: "stalled-prs", label: "Stalled PRs", num: "02" },
  { key: "review-latency", label: "Review latency", num: "03" },
  { key: "single-owner-files", label: "Single-owner files", num: "04" }
];

const windowOptions = [7, 30, 90];

function badgeClass(badge: InsightBadge) {
  if (badge === "pass") return "badge badge-pass";
  if (badge === "warn") return "badge badge-warn";
  if (badge === "fail") return "badge badge-fail";
  return "badge badge-mono";
}

function badgeLabel(badge: InsightBadge) {
  if (badge === "pass") return "PASS";
  if (badge === "warn") return "WARN";
  if (badge === "fail") return "FAIL";
  return null;
}

function trendArrow(trend?: "up" | "down" | "flat") {
  if (trend === "up") return <span className="text-xs font-bold font-mono text-[var(--dp-emerald)]">▲ TRENDING UP</span>;
  if (trend === "down") return <span className="text-xs font-bold font-mono text-[var(--dp-rose)]">▼ TRENDING DOWN</span>;
  if (trend === "flat") return <span className="text-xs font-bold font-mono text-[var(--dp-text-3)]">▬ STABLE</span>;
  return null;
}

export function InsightTool({ activeRepoId }: { activeRepoId: string | null }) {
  const [windowDays, setWindowDays] = useState(30);
  const [activeQuestion, setActiveQuestion] = useState<QuestionKey>("this-week");
  const [results, setResults] = useState<Partial<Record<QuestionKey, InsightResponse>>>({});
  const [loading, setLoading] = useState<Partial<Record<QuestionKey, boolean>>>({});
  const [error, setError] = useState<string | null>(null);
  const [showCalculationDetails, setShowCalculationDetails] = useState(false);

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
      <section className="surface-card p-8 anim-slide-up text-center border border-[var(--dp-border)]">
        <h2 className="text-lg font-bold text-[var(--dp-text)]">Pick a repository to get operational answers</h2>
        <p className="mt-2 text-sm text-[var(--dp-text-3)]">
          Select a connected repository above to diagnose PR latency, stalled reviews, and ownership bottlenecks.
        </p>
      </section>
    );
  }

  const active = results[activeQuestion];
  const isLoading = loading[activeQuestion];

  return (
    <section className="surface-card anim-slide-up overflow-hidden border border-[var(--dp-border)]">
      {/* Top Filter Bar: Question Tabs & Window Selectors */}
      <div className="flex flex-col gap-3 border-b border-[var(--dp-border)] bg-[var(--dp-surface-2)]/40 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="tab-bar">
          {questionTabs.map((tab) => {
            const result = results[tab.key];
            const isActive = activeQuestion === tab.key;
            return (
              <button
                className={`tab-bar__item tab-bar__item--accent ${isActive ? "tab-bar__item--active" : ""}`}
                key={tab.key}
                onClick={() => setActiveQuestion(tab.key)}
                type="button"
              >
                <span className="font-mono text-[10px] opacity-75">{tab.num}</span>
                <span>{tab.label}</span>
                {result?.badge ? (
                  <span
                    className={`${badgeClass(result.badge)} text-[10px] py-0.5 px-1.5`}
                    style={isActive ? { background: "rgba(0,0,0,0.15)", color: "#1a1708", border: "none" } : undefined}
                  >
                    {badgeLabel(result.badge)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono uppercase text-[var(--dp-text-3)] font-bold">Window:</span>
          <div className="tab-bar">
            {windowOptions.map((days) => (
              <button
                className={`tab-bar__item ${windowDays === days ? "tab-bar__item--active" : ""}`}
                key={days}
                onClick={() => setWindowDays(days)}
                type="button"
              >
                {days}d
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Verdict & Evidence Content */}
      <div className="p-6">
        {isLoading && !active ? (
          <div className="flex flex-col gap-4 anim-morph">
            <div className="skeleton h-10 w-2/3" />
            <div className="skeleton h-5 w-1/3" />
            <div className="skeleton mt-3 h-40 w-full" />
          </div>
        ) : active ? (
          <div className="anim-morph flex flex-col gap-6" key={`verdict-${activeQuestion}-${windowDays}`}>
            {/* Verdict Header Banner */}
            <div className="rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface-2)]/50 p-5 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="mb-1.5 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[var(--dp-text-3)] font-semibold">
                    <span className="h-2 w-2 rounded-full bg-[var(--dp-accent)]" />
                    OPERATIONAL VERDICT
                  </div>
                  <h3 className="text-xl font-bold leading-snug text-[var(--dp-text)] sm:text-2xl">
                    {active.verdict}
                  </h3>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  {active.badge ? (
                    <span className={`${badgeClass(active.badge)} text-xs px-3 py-1`}>
                      {badgeLabel(active.badge)}
                    </span>
                  ) : null}
                  {trendArrow(active.meta.trend)}
                </div>
              </div>

              {/* Expandable "How this is calculated" toggle button */}
              <div className="mt-4 pt-3 border-t border-[var(--dp-border-subtle)] flex items-center justify-between">
                <button
                  className="flex items-center gap-2 text-xs font-semibold text-[var(--dp-text-2)] hover:text-[var(--dp-text)] transition-colors active:scale-[0.98]"
                  onClick={() => setShowCalculationDetails(!showCalculationDetails)}
                  type="button"
                >
                  <svg
                    className="h-3.5 w-3.5 transition-transform duration-200"
                    style={{
                      transform: showCalculationDetails ? "rotate(90deg)" : "rotate(0deg)",
                      transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)"
                    }}
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2.5}
                    viewBox="0 0 24 24"
                  >
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                  <span>How this verdict is calculated</span>
                </button>
                <span className="text-[11px] font-mono text-[var(--dp-text-3)]">
                  Sample: {active.meta.sampleSize} PRs
                </span>
              </div>

              {/* Smooth Expandable Section via grid-template-rows */}
              <div
                className="expandable-section"
                data-expanded={showCalculationDetails}
              >
                <div className="expandable-section-content">
                  <div className="mt-3 rounded-lg border border-[var(--dp-border-subtle)] bg-[var(--dp-surface)] p-3 text-xs text-[var(--dp-text-2)] leading-relaxed">
                    <p className="font-semibold text-[var(--dp-text)] mb-1">📐 Operational Methodology</p>
                    <p className="text-[11px] text-[var(--dp-text-3)]">
                      Evaluated across a rolling {active.meta.windowDays}-day window of pull requests. Metrics filter out automated bots and draft pull requests.
                      {active.meta.excluded ? ` Excluded from baseline: ${active.meta.excluded}.` : ""}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Evidence Data Table */}
            <div>
              <div className="mb-2 flex items-center justify-between font-mono text-xs text-[var(--dp-text-3)]">
                <span className="font-bold uppercase tracking-wider text-[var(--dp-text-2)]">Evidence Data Stream</span>
                <span>{active.evidence.rows.length} rows</span>
              </div>

              {active.evidence.rows.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface)] shadow-sm">
                  <table className="w-full min-w-[500px] border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[var(--dp-border)] bg-[var(--dp-surface-2)] text-left font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--dp-text-2)]">
                        {active.evidence.columns.map((column) => (
                          <th className="px-4 py-2.5" key={column}>
                            {column}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--dp-border-subtle)] font-mono text-xs">
                      {active.evidence.rows.map((row, rowIdx) => (
                        <tr
                          className="hover:bg-[var(--dp-surface-2)]/70 transition-colors duration-150"
                          key={rowIdx}
                        >
                          {row.map((cell, cellIdx) => (
                            <td className="px-4 py-3 text-[var(--dp-text)]" key={cellIdx}>
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface-2)]/30 px-4 py-8 text-center text-sm text-[var(--dp-text-3)]">
                  {active.meta.excluded ? `Not enough data yet — ${active.meta.excluded}.` : "No evidence rows for this window."}
                </div>
              )}
            </div>

            {/* Metadata Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--dp-border-subtle)] pt-4 font-mono text-[11px] text-[var(--dp-text-3)]">
              <span>
                Window: <strong>{active.meta.windowDays}d</strong> · Sample Size: <strong>{active.meta.sampleSize}</strong>
                {active.meta.excluded ? ` · Excluded: ${active.meta.excluded}` : ""}
              </span>
              <span>Computed at {new Date(active.meta.computedAt).toLocaleTimeString()}</span>
            </div>
          </div>
        ) : error ? (
          <p className="text-center text-sm text-[var(--dp-rose)] font-semibold">{error}</p>
        ) : null}
      </div>
    </section>
  );
}
