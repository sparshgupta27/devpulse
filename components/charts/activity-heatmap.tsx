"use client";

import { useState } from "react";

type ActivityCell = {
  hour: number;
  day: number;
  count: number;
  intensity: number;
};

type ActivityHeatmapProps = {
  data: ActivityCell[];
};

const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hourLabels = ["12a", "3a", "6a", "9a", "12p", "3p", "6p", "9p"];

function getColorForIntensity(intensity: number): string {
  if (intensity <= 0.15) return "rgba(99, 102, 241, 0.06)";
  if (intensity <= 0.3) return "rgba(99, 102, 241, 0.15)";
  if (intensity <= 0.5) return "rgba(99, 102, 241, 0.3)";
  if (intensity <= 0.7) return "rgba(99, 102, 241, 0.5)";
  if (intensity <= 0.85) return "rgba(99, 102, 241, 0.7)";
  return "rgba(99, 102, 241, 0.9)";
}

export function ActivityHeatmap({ data }: ActivityHeatmapProps) {
  const [hoveredCell, setHoveredCell] = useState<ActivityCell | null>(null);

  // Organize into a 4-day × 24-hour grid (or 7-day if data supports it)
  const maxDays = Math.max(...data.map((c) => c.day)) + 1;
  const rows = Math.min(maxDays, 7);

  return (
    <div className="glass-card p-5 anim-slide-up anim-delay-2">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="section-title">Team Activity</h2>
          <p className="section-subtitle">Commit distribution by day &amp; hour</p>
        </div>
        <span className="text-xs text-[var(--dp-text-3)]">Last 14 days</span>
      </div>

      <div className="relative mt-5">
        {/* Hour axis */}
        <div className="mb-1 ml-10 grid grid-cols-24 gap-[2px]" style={{ gridTemplateColumns: "repeat(24, 1fr)" }}>
          {Array.from({ length: 24 }).map((_, h) =>
            h % 3 === 0 ? (
              <span className="text-center text-[9px] text-[var(--dp-text-3)]" key={h}>
                {hourLabels[h / 3]}
              </span>
            ) : (
              <span key={h} />
            )
          )}
        </div>

        {/* Grid */}
        <div className="flex flex-col gap-[2px]">
          {Array.from({ length: rows }).map((_, dayIdx) => (
            <div className="flex items-center gap-1" key={dayIdx}>
              <span className="w-8 text-right text-[10px] text-[var(--dp-text-3)]">
                {dayLabels[dayIdx % 7]}
              </span>
              <div className="grid flex-1 grid-cols-24 gap-[2px]" style={{ gridTemplateColumns: "repeat(24, 1fr)" }}>
                {Array.from({ length: 24 }).map((_, hourIdx) => {
                  const cell = data.find((c) => c.day === dayIdx && c.hour === hourIdx) ?? {
                    day: dayIdx,
                    hour: hourIdx,
                    count: 0,
                    intensity: 0.05
                  };
                  return (
                    <div
                      className="aspect-square rounded-[3px] transition-all duration-200 hover:scale-125 hover:ring-1 hover:ring-[var(--dp-indigo)]"
                      key={`${dayIdx}-${hourIdx}`}
                      onMouseEnter={() => setHoveredCell(cell)}
                      onMouseLeave={() => setHoveredCell(null)}
                      style={{ backgroundColor: getColorForIntensity(cell.intensity) }}
                      title={`${cell.count} commits at ${hourIdx}:00`}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Tooltip */}
        {hoveredCell && hoveredCell.count > 0 && (
          <div className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 rounded-lg border border-[var(--dp-border)] bg-[var(--dp-surface-2)] px-3 py-1.5 text-xs text-[var(--dp-text)] shadow-lg">
            <strong>{hoveredCell.count}</strong> commit{hoveredCell.count !== 1 ? "s" : ""} — {dayLabels[hoveredCell.day % 7]} {hoveredCell.hour}:00
          </div>
        )}

        {/* Legend */}
        <div className="mt-3 flex items-center justify-end gap-2">
          <span className="text-[10px] text-[var(--dp-text-3)]">Less</span>
          {[0.06, 0.15, 0.3, 0.5, 0.7, 0.9].map((opacity) => (
            <div
              className="h-3 w-3 rounded-[2px]"
              key={opacity}
              style={{ backgroundColor: `rgba(99, 102, 241, ${opacity})` }}
            />
          ))}
          <span className="text-[10px] text-[var(--dp-text-3)]">More</span>
        </div>
      </div>
    </div>
  );
}
