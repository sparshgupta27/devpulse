export type InsightBadge = "pass" | "warn" | "fail" | null;

export type InsightResponse = {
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

export type InsightQuestionKey = "this-week" | "stalled-prs" | "review-latency" | "single-owner-files";
