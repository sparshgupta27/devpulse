"use client";

type HotFile = {
  path: string;
  changes: number;
  authors: number;
};

type FileChurnBarProps = {
  files: HotFile[];
};

const barColors = ["#3b82f6", "#64748b", "#2563eb", "#94a3b8", "#1d4ed8"];

export function FileChurnBar({ files }: FileChurnBarProps) {
  const maxChanges = Math.max(...files.map((f) => f.changes), 1);

  if (files.length === 0) {
    return (
      <div className="surface-card p-5 anim-slide-up anim-delay-4">
        <h2 className="section-title">Hot Files</h2>
        <p className="section-subtitle">No file churn collected yet</p>
      </div>
    );
  }

  return (
    <div className="surface-card p-5 anim-slide-up anim-delay-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="section-title">Hot Files</h2>
          <p className="section-subtitle">Most frequently changed files</p>
        </div>
        <span className="badge badge-warning">⚡ Churn</span>
      </div>

      <div className="mt-4 flex flex-col gap-3">
        {files.map((file, idx) => {
          const pct = (file.changes / maxChanges) * 100;
          const color = barColors[idx % barColors.length];

          return (
            <div key={file.path} className="group">
              <div className="mb-1 flex items-center justify-between">
                <p
                  className="truncate text-xs font-medium text-[var(--dp-text)] transition-colors group-hover:text-[var(--dp-accent)]"
                  style={{ fontFamily: "var(--font-mono), monospace", maxWidth: "65%" }}
                  title={file.path}
                >
                  {file.path}
                </p>
                <p className="text-[10px] text-[var(--dp-text-3)]">
                  {file.changes} changes · {file.authors} author{file.authors !== 1 ? "s" : ""}
                </p>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--dp-surface-2)]">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: color,
                    animation: "barGrow 0.8s ease-out both",
                    animationDelay: `${idx * 0.1 + 0.3}s`,
                    transformOrigin: "left"
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
