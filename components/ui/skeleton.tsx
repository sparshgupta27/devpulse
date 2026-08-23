export function Skeleton({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={`skeleton ${className}`} style={style} />;
}

export function MetricSkeleton() {
  return (
    <div className="surface-card-static p-5">
      <Skeleton className="mb-3 h-3 w-20" />
      <Skeleton className="mb-2 h-8 w-16" />
      <Skeleton className="h-3 w-32" />
    </div>
  );
}

export function CardSkeleton({ lines = 4 }: { lines?: number }) {
  return (
    <div className="surface-card-static p-5">
      <Skeleton className="mb-4 h-4 w-32" />
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          className="mb-2 h-3"
          key={i}
          style={{ width: `${70 + Math.random() * 30}%` }}
        />
      ))}
    </div>
  );
}
