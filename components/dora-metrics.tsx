"use client";

import { useEffect, useState } from "react";

export type DORAMetric = {
  label: string;
  value: string;
  rating: "elite" | "high" | "medium" | "low";
  description: string;
  percentage: number;
  status: "measured" | "needs-data";
};

type DORAMetricsProps = {
  metrics: DORAMetric[];
};

const ratingColors: Record<string, string> = {
  elite: "#10b981",
  high: "#06b6d4",
  medium: "#f59e0b",
  low: "#f43f5e"
};

function GaugeCircle({ percentage, color, delay }: { percentage: number; color: string; delay: number }) {
  const [animatedOffset, setAnimatedOffset] = useState(283);
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const target = circumference - (percentage / 100) * circumference;

  useEffect(() => {
    const timer = setTimeout(() => setAnimatedOffset(target), delay);
    return () => clearTimeout(timer);
  }, [target, delay]);

  return (
    <svg className="h-20 w-20 -rotate-90" viewBox="0 0 100 100">
      <circle
        className="transition-none"
        cx="50"
        cy="50"
        fill="none"
        r={radius}
        stroke="var(--dp-surface-3)"
        strokeWidth="6"
      />
      <circle
        cx="50"
        cy="50"
        fill="none"
        r={radius}
        stroke={color}
        strokeDasharray={circumference}
        strokeDashoffset={animatedOffset}
        strokeLinecap="round"
        strokeWidth="6"
        style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(0.4, 0, 0.2, 1)" }}
      />
    </svg>
  );
}

export function DORAMetrics({ metrics }: DORAMetricsProps) {
  if (metrics.length === 0) {
    return (
      <div className="glass-card p-5 anim-slide-up anim-delay-3">
        <h2 className="section-title">DORA Metrics</h2>
        <p className="section-subtitle">Connect a repo to see DORA performance</p>
      </div>
    );
  }

  return (
    <div className="glass-card p-5 anim-slide-up anim-delay-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="section-title">DORA Metrics</h2>
          <p className="section-subtitle">DevOps Research &amp; Assessment performance</p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-4">
        {metrics.map((metric, idx) => {
          const color = ratingColors[metric.rating];

          return (
            <div
              className="flex flex-col items-center rounded-xl border border-[var(--dp-border-subtle)] bg-[var(--dp-surface)] p-4 text-center transition-all duration-300 hover:border-[var(--dp-border)] hover:shadow-md"
              key={metric.label}
            >
              <div className="relative">
                <GaugeCircle color={color} delay={idx * 200 + 400} percentage={metric.percentage} />
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-sm font-bold text-[var(--dp-text)]" style={{ transform: "rotate(90deg)" }}>
                    {metric.value}
                  </span>
                </div>
              </div>
              <p className="mt-2 text-xs font-medium text-[var(--dp-text)]">{metric.label}</p>
              <span className={`badge badge-${metric.rating} mt-1`}>
                {metric.rating}
              </span>
              <p className="mt-1.5 text-[10px] text-[var(--dp-text-3)]">{metric.description}</p>
              {metric.status === "needs-data" ? (
                <p className="mt-1 text-[9px] uppercase tracking-wide text-[var(--dp-text-3)]">
                  Not yet measured
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
