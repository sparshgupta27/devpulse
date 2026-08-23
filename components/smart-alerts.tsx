"use client";

import { useState } from "react";

export type AlertItem = {
  message: string;
  severity: "critical" | "warning" | "info";
  category: "pr" | "code" | "team";
};

type SmartAlertsProps = {
  alerts: AlertItem[];
};

const severityConfig = {
  critical: { icon: "🔴", label: "Critical", borderColor: "rgba(225,29,72,0.3)" },
  warning: { icon: "🟡", label: "Warning", borderColor: "rgba(217,119,6,0.3)" },
  info: { icon: "🔵", label: "Info", borderColor: "rgba(59,130,246,0.3)" }
};

const categoryLabels: Record<string, string> = {
  pr: "PR Health",
  code: "Code Health",
  team: "Team Health"
};

type FilterType = "all" | "critical" | "warning" | "info";

export function SmartAlerts({ alerts }: SmartAlertsProps) {
  const [filter, setFilter] = useState<FilterType>("all");

  const filteredAlerts = filter === "all" ? alerts : alerts.filter((a) => a.severity === filter);

  const criticalCount = alerts.filter((a) => a.severity === "critical").length;
  const warningCount = alerts.filter((a) => a.severity === "warning").length;
  const infoCount = alerts.filter((a) => a.severity === "info").length;

  return (
    <div className="surface-card p-5 anim-slide-up anim-delay-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="section-title">Smart Alerts</h2>
          <p className="section-subtitle">{alerts.length} signal{alerts.length !== 1 ? "s" : ""} detected</p>
        </div>
        {criticalCount > 0 && (
          <span className="badge badge-critical">{criticalCount} critical</span>
        )}
      </div>

      {/* Filter chips */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {(["all", "critical", "warning", "info"] as const).map((f) => {
          const count = f === "all" ? alerts.length : f === "critical" ? criticalCount : f === "warning" ? warningCount : infoCount;
          return (
            <button
              className={`rounded-lg px-2.5 py-1 text-[10px] font-medium transition-all duration-200 ${
                filter === f
                  ? "bg-[var(--dp-accent)] text-white"
                  : "bg-[var(--dp-surface-2)] text-[var(--dp-text-3)] hover:bg-[var(--dp-surface-3)]"
              }`}
              key={f}
              onClick={() => setFilter(f)}
              type="button"
            >
              {f === "all" ? "All" : f.charAt(0).toUpperCase() + f.slice(1)} ({count})
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-col gap-2">
        {filteredAlerts.length === 0 ? (
          <p className="py-4 text-center text-sm text-[var(--dp-text-3)]">No alerts match this filter</p>
        ) : (
          filteredAlerts.map((alert, idx) => {
            const config = severityConfig[alert.severity];
            return (
              <div
                className="anim-scale-in flex items-start gap-3 rounded-xl border bg-[var(--dp-surface)] p-3 transition-all duration-200 hover:shadow-md"
                key={`${alert.message}-${idx}`}
                style={{
                  borderColor: config.borderColor,
                  animationDelay: `${idx * 0.06 + 0.15}s`
                }}
              >
                <span className="mt-0.5 text-sm">{config.icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-[var(--dp-text)]">{alert.message}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className={`badge badge-${alert.severity}`}>{config.label}</span>
                    <span className="text-[9px] text-[var(--dp-text-3)]">{categoryLabels[alert.category]}</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
