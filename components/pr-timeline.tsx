"use client";

export type PRTimelineItem = {
  number: number;
  title: string;
  authorLogin: string;
  state: string;
  openedAt: string;
  firstReviewedAt: string | null;
  mergedAt: string | null;
  closedAt: string | null;
  additions: number;
  deletions: number;
};

type PRTimelineProps = {
  items: PRTimelineItem[];
};

const stateConfig: Record<string, { color: string; bg: string; icon: string; label: string }> = {
  open: { color: "#3b82f6", bg: "rgba(59,130,246,0.12)", icon: "◉", label: "Open" },
  merged: { color: "#10b981", bg: "rgba(16,185,129,0.12)", icon: "⊕", label: "Merged" },
  closed: { color: "#64748b", bg: "rgba(100,116,139,0.12)", icon: "⊘", label: "Closed" },
  stale: { color: "#d97706", bg: "rgba(217,119,6,0.12)", icon: "⏳", label: "Stale" }
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const hours = Math.floor(diff / (1000 * 60 * 60));
  if (hours < 1) return "just now";
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
}

function getEffectiveState(item: PRTimelineItem): string {
  if (item.mergedAt) return "merged";
  if (item.state === "open") {
    const daysSinceOpen = (Date.now() - new Date(item.openedAt).getTime()) / (1000 * 60 * 60 * 24);
    if (daysSinceOpen >= 5) return "stale";
    return "open";
  }
  return item.state;
}

export function PRTimeline({ items }: PRTimelineProps) {
  if (items.length === 0) {
    return (
      <div className="surface-card p-5 anim-slide-up anim-delay-4">
        <h2 className="section-title">PR Timeline</h2>
        <p className="section-subtitle">No pull requests tracked yet</p>
      </div>
    );
  }

  return (
    <div className="surface-card p-5 anim-slide-up anim-delay-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="section-title">PR Timeline</h2>
          <p className="section-subtitle">Recent pull request lifecycle</p>
        </div>
        <span className="text-xs text-[var(--dp-text-3)]">{items.length} PRs</span>
      </div>

      <div className="relative mt-5">
        {/* Vertical line */}
        <div className="absolute bottom-0 left-4 top-0 w-px bg-[var(--dp-border)]" />

        <div className="flex flex-col gap-4">
          {items.map((item, idx) => {
            const effectiveState = getEffectiveState(item);
            const config = stateConfig[effectiveState] ?? stateConfig.open;

            return (
              <div
                className="anim-slide-left relative pl-10"
                key={item.number}
                style={{ animationDelay: `${idx * 0.08 + 0.3}s` }}
              >
                {/* Node */}
                <div
                  className="absolute left-[9px] top-1 flex h-[14px] w-[14px] items-center justify-center rounded-full text-[8px]"
                  style={{ backgroundColor: config.bg, color: config.color, border: `2px solid ${config.color}` }}
                />

                <div className="rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface)] p-3 transition-all duration-200 hover:border-[var(--dp-border)]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[var(--dp-text)]">
                        #{item.number} {item.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-[var(--dp-text-3)]">
                        <span>by {item.authorLogin}</span>
                        <span>·</span>
                        <span>{timeAgo(item.openedAt)}</span>
                        <span>·</span>
                        <span className="text-[#10b981]">+{item.additions}</span>
                        <span className="text-[#e11d48]">-{item.deletions}</span>
                      </div>
                    </div>
                    <span
                      className="badge mt-0.5 shrink-0"
                      style={{ backgroundColor: config.bg, color: config.color }}
                    >
                      {config.label}
                    </span>
                  </div>

                  {/* Lifecycle bar */}
                  <div className="mt-2 flex items-center gap-1 text-[9px] text-[var(--dp-text-3)]">
                    <span>Opened</span>
                    <div className="h-px flex-1 bg-[var(--dp-border)]" />
                    {item.firstReviewedAt && (
                      <>
                        <span className="text-[var(--dp-accent)]">Reviewed</span>
                        <div className="h-px flex-1 bg-[var(--dp-border)]" />
                      </>
                    )}
                    {item.mergedAt ? (
                      <span className="text-[var(--dp-emerald)]">Merged</span>
                    ) : item.closedAt ? (
                      <span>Closed</span>
                    ) : (
                      <span className="animate-pulse" style={{ color: config.color }}>
                        {effectiveState === "stale" ? "Waiting…" : "In Progress"}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
