import type { ReactNode } from "react";
import { Card, cx } from "@/components/ui";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line bg-card px-6 py-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Kpi({ label, value, delta, hint, tone }: { label: string; value: ReactNode; delta?: number | null; hint?: ReactNode; tone?: "warn" }) {
  return (
    <Card className={cx("p-4", tone === "warn" && "border-sun/50 bg-sun-soft/40")}>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular">{value}</p>
      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
        {delta != null && Number.isFinite(delta) && (
          <span className={cx("font-medium tabular", delta >= 0 ? "text-brand-ink" : "text-danger")}>
            {delta >= 0 ? "▲" : "▼"} {Math.abs(Math.round(delta * 100))}%
          </span>
        )}
        {hint}
      </p>
    </Card>
  );
}

/** Minimal vertical bar chart. */
export function Bars({
  data,
  height = 140,
  format = (n: number) => String(n),
  highlightLast,
}: {
  data: { label: string; value: number; secondary?: number }[];
  height?: number;
  format?: (n: number) => string;
  highlightLast?: boolean;
}) {
  const max = Math.max(1, ...data.map((d) => Math.max(d.value, d.secondary ?? 0)));
  return (
    <div>
      <div className="flex items-end gap-1" style={{ height }}>
        {data.map((d, i) => (
          <div key={d.label + i} className="group relative flex h-full flex-1 items-end justify-center">
            {d.secondary != null && (
              <div className="absolute bottom-0 w-full rounded-t-sm border-t-2 border-dashed border-muted/50" style={{ height: `${(d.secondary / max) * 100}%` }} />
            )}
            <div
              className={cx("w-full rounded-t-[3px] transition-colors", highlightLast && i === data.length - 1 ? "bg-brand" : "bg-brand/35 group-hover:bg-brand/60")}
              style={{ height: `${Math.max(d.value ? 2 : 0, (d.value / max) * 100)}%` }}
            />
            <span className="pointer-events-none absolute -top-6 z-10 hidden whitespace-nowrap rounded-md bg-ink px-1.5 py-0.5 text-[11px] text-white group-hover:block tabular">
              {d.label}: {format(d.value)}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1 text-[10px] text-muted">
        {data.map((d, i) => (
          <span key={d.label + i} className="flex-1 truncate text-center">
            {data.length > 16 ? (i % 3 === 0 ? d.label : "") : d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Meter({ label, value, total, right }: { label: ReactNode; value: number; total: number; right?: ReactNode }) {
  const pct = total ? (value / total) * 100 : 0;
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="text-ink-2">{label}</span>
        <span className="tabular text-ink">{right ?? value}</span>
      </div>
      <div className="mt-1 h-1.5 rounded-full bg-black/[0.06]">
        <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
