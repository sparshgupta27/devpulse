import { ThemeToggle } from "@/components/theme-toggle";
import { MetricCard } from "@/components/charts/metric-card";
import { ActivityHeatmap } from "@/components/charts/activity-heatmap";
import { PRVelocityChart } from "@/components/charts/pr-velocity-chart";
import { FileChurnBar } from "@/components/charts/file-churn-bar";
import { DORAMetrics } from "@/components/dora-metrics";
import { PRTimeline } from "@/components/pr-timeline";
import { TeamLeaderboard } from "@/components/team-leaderboard";
import { SmartAlerts } from "@/components/smart-alerts";
import { CodeSearch } from "@/components/code-search";
import { RepoConnector } from "@/components/repo-connector";
import { getDashboardAnalytics } from "@/lib/analytics";
import { getSessionUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Home() {
  const analytics = await getDashboardAnalytics(getSessionUserId());

  return (
    <main className="min-h-screen">
      {/* ── Top Nav ── */}
      <nav className="sticky top-0 z-50 border-b border-[var(--dp-border)]" style={{ backdropFilter: "blur(16px) saturate(180%)", WebkitBackdropFilter: "blur(16px) saturate(180%)", backgroundColor: "color-mix(in srgb, var(--dp-bg) 85%, transparent)" }}>
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-3">
            {/* Logo */}
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--dp-indigo)] to-[var(--dp-violet)]">
              <svg className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} viewBox="0 0 24 24">
                <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
              </svg>
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-[var(--dp-text)]">
                DevPulse
              </h1>
              <p className="text-[10px] text-[var(--dp-text-3)]">Engineering Health Dashboard</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {analytics.repoNames.length > 0 && (
              <div className="hidden items-center gap-1.5 rounded-lg bg-[var(--dp-surface-2)] px-3 py-1.5 md:flex">
                <div className="h-2 w-2 rounded-full bg-[var(--dp-emerald)]" />
                <span className="text-xs text-[var(--dp-text-2)]">
                  {analytics.repoNames.join(", ")}
                </span>
              </div>
            )}
            <ThemeToggle />
          </div>
        </div>
      </nav>

      {/* ── Dashboard Content ── */}
      <section className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-6">

        {/* Metric Cards */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {analytics.metrics.map((metric, idx) => (
            <MetricCard
              accentColor={metric.accentColor}
              change={metric.change}
              detail={metric.detail}
              index={idx}
              key={metric.label}
              label={metric.label}
              trend={metric.trend}
              value={metric.value}
            />
          ))}
        </section>

        {/* Row 2: Heatmap + DORA */}
        <section className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
          <ActivityHeatmap data={analytics.activity} />
          <DORAMetrics metrics={analytics.doraMetrics} />
        </section>

        {/* Row 3: PR Velocity + Team Leaderboard */}
        <section className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <PRVelocityChart data={analytics.weeklyMergeData} />
          <TeamLeaderboard members={analytics.teamLeaderboard} />
        </section>

        {/* Row 4: PR Timeline + Smart Alerts */}
        <section className="grid gap-6 lg:grid-cols-2">
          <PRTimeline items={analytics.prTimeline} />
          <SmartAlerts alerts={analytics.alerts} />
        </section>

        {/* Row 5: Hot Files + Sustainability */}
        <section className="grid gap-6 lg:grid-cols-2">
          <FileChurnBar files={analytics.hotFiles} />

          {/* Sustainability Signals */}
          <div className="glass-card p-5 anim-slide-up anim-delay-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="section-title">Sustainability Signals</h2>
                <p className="section-subtitle">Work pattern analysis per developer</p>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-3">
              {analytics.developerSignals.length > 0 ? (
                analytics.developerSignals.map((signal, idx) => {
                  const riskColors = { low: "#10b981", medium: "#f59e0b", high: "#f43f5e" };
                  const color = riskColors[signal.risk];
                  return (
                    <div
                      className="anim-scale-in flex items-center justify-between rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface)] p-3 transition-all duration-200 hover:border-[var(--dp-border)]"
                      key={signal.login}
                      style={{ animationDelay: `${idx * 0.08 + 0.3}s` }}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-bold text-white"
                          style={{ backgroundColor: color }}
                        >
                          {signal.login.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-[var(--dp-text)]">{signal.login}</p>
                          <p className="text-[10px] text-[var(--dp-text-3)]">
                            {signal.afterHoursCommits} late · {signal.weekendCommits} weekend
                          </p>
                        </div>
                      </div>
                      <span className={`badge badge-${signal.risk === "high" ? "critical" : signal.risk === "medium" ? "warning" : "info"}`}>
                        {signal.risk} risk
                      </span>
                    </div>
                  );
                })
              ) : (
                <p className="py-4 text-center text-sm text-[var(--dp-text-3)]">No sustainability signals yet</p>
              )}
            </div>
          </div>
        </section>

        {/* Row 6: Code Search */}
        <CodeSearch />

        {/* Row 7: GitHub Connection */}
        <div id="github-connection">
          <RepoConnector />
        </div>

        {/* Footer */}
        <footer className="border-t border-[var(--dp-border)] pb-6 pt-4 text-center">
          <p className="text-xs text-[var(--dp-text-3)]">
            DevPulse — Engineering intelligence from GitHub activity
          </p>
        </footer>
      </section>
    </main>
  );
}
