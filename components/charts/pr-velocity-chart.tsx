"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type WeeklyData = {
  week: string;
  merged: number;
  opened: number;
  avgMergeDays: number;
};

type PRVelocityChartProps = {
  data: WeeklyData[];
};

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number; name: string; color: string }>; label?: string }) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-xl border border-[var(--dp-border)] bg-[var(--dp-surface-2)] px-4 py-3 shadow-lg">
      <p className="mb-2 text-xs font-medium text-[var(--dp-text-3)]">{label}</p>
      {payload.map((entry) => (
        <div className="flex items-center gap-2 text-sm" key={entry.name}>
          <div className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-[var(--dp-text-2)]">{entry.name}:</span>
          <span className="font-semibold text-[var(--dp-text)]">
            {entry.name === "Avg Merge Days" ? `${entry.value.toFixed(1)}d` : entry.value}
          </span>
        </div>
      ))}
    </div>
  );
}

export function PRVelocityChart({ data }: PRVelocityChartProps) {
  if (data.length === 0) {
    return (
      <div className="surface-card flex h-72 items-center justify-center p-5 anim-slide-up anim-delay-3">
        <p className="text-sm text-[var(--dp-text-3)]">No PR velocity data yet</p>
      </div>
    );
  }

  return (
    <div className="surface-card p-5 anim-slide-up anim-delay-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="section-title">PR Velocity</h2>
          <p className="section-subtitle">Weekly merge volume &amp; speed</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <div className="h-2 w-2 rounded-full bg-[#3b82f6]" />
            <span className="text-[10px] text-[var(--dp-text-3)]">Merged</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="h-2 w-2 rounded-full bg-[#94a3b8]" />
            <span className="text-[10px] text-[var(--dp-text-3)]">Opened</span>
          </div>
        </div>
      </div>

      <div className="mt-4 h-56">
        <ResponsiveContainer height="100%" width="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="gradMerged" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="gradOpened" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#94a3b8" stopOpacity={0.2} />
                <stop offset="100%" stopColor="#94a3b8" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
            <XAxis
              axisLine={false}
              dataKey="week"
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
            />
            <YAxis axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} />
            <Tooltip content={<CustomTooltip />} />
            <Area
              dataKey="merged"
              fill="url(#gradMerged)"
              name="Merged"
              stroke="#3b82f6"
              strokeWidth={2}
              type="monotone"
            />
            <Area
              dataKey="opened"
              fill="url(#gradOpened)"
              name="Opened"
              stroke="#94a3b8"
              strokeWidth={2}
              type="monotone"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
