import type { RiskLevel } from "@/lib/types";
import { cn, titleCase } from "@/lib/utils";

const riskStyles: Record<RiskLevel, string> = {
  low: "border-emerald-200 bg-emerald-50 text-emerald-800",
  medium: "border-amber-200 bg-amber-50 text-amber-800",
  high: "border-red-200 bg-red-50 text-red-800",
};

export function RiskBadge({ level }: { level: RiskLevel }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-1 text-xs font-semibold uppercase tracking-wide",
        riskStyles[level],
      )}
    >
      {level}
    </span>
  );
}

export function StatusBadge({ value }: { value: string }) {
  return (
    <span className="inline-flex items-center rounded-md border border-border bg-surface-strong px-2 py-1 text-xs font-medium text-muted-foreground">
      {titleCase(value)}
    </span>
  );
}
