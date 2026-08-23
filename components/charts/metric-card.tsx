"use client";

import { useEffect, useState } from "react";

type MetricCardProps = {
  label: string;
  value: string;
  detail: string;
  trend: number[];
  change: number;
  accentColor: string;
  index?: number;
};

function useCountUp(target: number, duration = 1000, delay = 0) {
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (target === 0) {
      setCurrent(0);
      return;
    }

    const timeout = setTimeout(() => {
      const startTime = performance.now();

      function step(now: number) {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        setCurrent(Math.round(eased * target));

        if (progress < 1) {
          requestAnimationFrame(step);
        }
      }

      requestAnimationFrame(step);
    }, delay);

    return () => clearTimeout(timeout);
  }, [target, duration, delay]);

  return current;
}

function Sparkline({ data, color }: { data: number[]; color: string }) {
  if (data.length < 2) return null;

  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = max - min || 1;
  const w = 80;
  const h = 28;
  const pad = 2;

  const points = data.map((v, i) => ({
    x: pad + (i / (data.length - 1)) * (w - pad * 2),
    y: pad + (1 - (v - min) / range) * (h - pad * 2)
  }));

  const lineD = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const areaD = `${lineD} L${points[points.length - 1].x},${h} L${points[0].x},${h} Z`;
  const gradientId = `spark-${color.replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <svg className="absolute bottom-2 right-3 opacity-40" height={h} viewBox={`0 0 ${w} ${h}`} width={w}>
      <defs>
        <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.4" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#${gradientId})`} />
      <path d={lineD} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function MetricCard({ label, value, detail, trend, change, accentColor, index = 0 }: MetricCardProps) {
  const numericValue = parseInt(value.replace(/[^0-9]/g, ""), 10) || 0;
  const suffix = value.replace(/[0-9]/g, "");
  const count = useCountUp(numericValue, 1200, index * 120);

  const changeIcon = change > 0 ? "↑" : change < 0 ? "↓" : "→";
  const changeColorClass =
    change > 0 ? "text-[#10b981]" : change < 0 ? "text-[#e11d48]" : "text-[var(--dp-text-3)]";

  return (
    <article
      className={`surface-card relative overflow-hidden p-5 anim-slide-up anim-delay-${index + 1}`}
      style={{ "--glow-color": accentColor } as React.CSSProperties}
    >
      <div className="absolute inset-0 rounded-[var(--dp-radius)] opacity-0 transition-opacity duration-300 hover:opacity-100"
           style={{ background: `radial-gradient(circle at 50% 0%, ${accentColor}15, transparent 70%)` }} />

      <p className="text-xs font-medium uppercase tracking-wider text-[var(--dp-text-3)]">
        {label}
      </p>

      <div className="mt-3 flex items-baseline gap-2">
        <p className="text-3xl font-bold tracking-tight text-[var(--dp-text)]" style={{ fontVariantNumeric: "tabular-nums" }}>
          {count}{suffix}
        </p>
        {change !== 0 && (
          <span className={`text-xs font-semibold ${changeColorClass}`}>
            {changeIcon} {Math.abs(change)}%
          </span>
        )}
      </div>

      <p className="mt-2 text-xs text-[var(--dp-text-3)]">{detail}</p>

      <Sparkline color={accentColor} data={trend} />
    </article>
  );
}
