import { useId, useState } from "react";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import Segmented from "../../../components/ui/Segmented";
import cx from "../../../lib/cx";
import { formatCurrency, formatDay, formatNumber } from "../dashboardFormat";

/* ------------------------------------------------------------------ */
/* Section card                                                        */
/* ------------------------------------------------------------------ */

export function SectionCard({ title, description, action, className = "", children }) {
  return (
    <DashboardCard burst={false} padding="md" className={cx("flex flex-col", className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-primary">{title}</h2>
          {description && <p className="mt-0.5 text-[13px] text-secondary">{description}</p>}
        </div>
        {action}
      </div>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </DashboardCard>
  );
}

export function EmptyRow({ children }) {
  return (
    <p className="flex flex-1 items-center justify-center py-8 text-center text-[13px] text-secondary">
      {children}
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* KPI tile                                                            */
/* ------------------------------------------------------------------ */

function ChangePill({ change }) {
  if (change === null || change === undefined) {
    return <span className="text-[12px] text-secondary">New this period</span>;
  }
  const up = change > 0;
  const flat = change === 0;
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 text-[12px] font-medium",
        flat ? "text-secondary" : up ? "text-success" : "text-error",
      )}
    >
      {flat ? "No change" : `${up ? "▲" : "▼"} ${Math.abs(change)}%`}
      <span className="font-normal text-secondary">vs previous</span>
    </span>
  );
}

export function KpiTile({ icon, label, value, change, hint, tone = "accent" }) {
  const toneClass = {
    accent: "text-accent",
    success: "text-success",
    warning: "text-warning",
    error: "text-error",
  }[tone];

  return (
    <DashboardCard padding="md" className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-secondary">{label}</span>
        <span
          className={cx(
            "flex size-9 items-center justify-center rounded-xl border border-subtle bg-card-2",
            toneClass,
          )}
        >
          <Icon name={icon} className="size-4" />
        </span>
      </div>
      <p className="text-[26px] font-semibold leading-none tracking-tight text-primary tabular-nums">
        {value}
      </p>
      <div className="mt-auto">
        {change !== undefined ? (
          <ChangePill change={change} />
        ) : (
          <span className="text-[12px] text-secondary">{hint}</span>
        )}
      </div>
    </DashboardCard>
  );
}

/* ------------------------------------------------------------------ */
/* Trend chart                                                         */
/* ------------------------------------------------------------------ */

const TREND_METRICS = [
  { value: "gmv", label: "GMV", format: (v) => formatCurrency(v) },
  { value: "orders", label: "Orders", format: formatNumber },
  { value: "signups", label: "Signups", format: formatNumber },
];

export function TrendChart({
  trend = [],
  metrics = TREND_METRICS,
  title = "Platform activity",
  // Unique counts can't be added up per day, so a page can word its own total.
  totalLabel,
  className = "",
}) {
  const gradId = useId();
  const [metric, setMetric] = useState(metrics[0].value);
  const [hoverIdx, setHoverIdx] = useState(null);
  const config = metrics.find((m) => m.value === metric) ?? metrics[0];

  const width = 640;
  const height = 240;
  const padX = 12;
  const padTop = 16;
  const padBottom = 28;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const values = trend.map((d) => Number(d[metric]) || 0);
  const maxVal = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  const step = trend.length > 1 ? plotW / (trend.length - 1) : 0;

  const points = trend.map((d, i) => ({
    x: trend.length > 1 ? padX + i * step : padX + plotW / 2,
    y: padTop + plotH - ((Number(d[metric]) || 0) / maxVal) * plotH,
    date: d.date,
    value: Number(d[metric]) || 0,
  }));

  const line = points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const area = points.length
    ? `${line} L${points.at(-1).x.toFixed(1)} ${padTop + plotH} L${points[0].x.toFixed(1)} ${padTop + plotH} Z`
    : "";

  const labelEvery = Math.max(1, Math.ceil(trend.length / 6));
  const active = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <SectionCard
      className={className}
      title={title}
      description={
        totalLabel?.(config.value, total) ??
        `${config.format(total)} total ${config.label.toLowerCase()} in this period`
      }
      action={
        <Segmented label="Metric" value={config.value} onChange={setMetric} options={metrics} />
      }
    >
      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-60 w-full text-accent"
          preserveAspectRatio="none"
          role="img"
          aria-label={`${config.label} per day`}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <line
              key={f}
              x1={padX}
              x2={width - padX}
              y1={padTop + plotH * (1 - f)}
              y2={padTop + plotH * (1 - f)}
              className="stroke-subtle"
              strokeDasharray="3 5"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={area} fill={`url(#${gradId})`} />
          <path
            d={line}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          {active && (
            <line
              x1={active.x}
              x2={active.x}
              y1={padTop}
              y2={padTop + plotH}
              stroke="currentColor"
              strokeOpacity="0.4"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {points.map((p, i) => (
            <rect
              key={p.date}
              x={p.x - Math.max(step, 8) / 2}
              y={0}
              width={Math.max(step, 8)}
              height={height}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
            />
          ))}
          {points.map((p, i) =>
            i % labelEvery === 0 || i === points.length - 1 ? (
              <text
                key={`l-${p.date}`}
                x={p.x}
                y={height - 8}
                textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}
                className="fill-secondary text-[11px]"
              >
                {formatDay(p.date)}
              </text>
            ) : null,
          )}
        </svg>
        {active && (
          <div
            className="pointer-events-none absolute top-1 -translate-x-1/2 rounded-xl border border-subtle bg-elevated px-3 py-2 text-center shadow-card"
            style={{ left: `${Math.min(88, Math.max(12, (active.x / width) * 100))}%` }}
          >
            <p className="text-[11px] text-secondary">{formatDay(active.date)}</p>
            <p className="text-sm font-semibold text-primary tabular-nums">
              {config.format(active.value)}
            </p>
          </div>
        )}
      </div>
    </SectionCard>
  );
}

/* ------------------------------------------------------------------ */
/* Subscription breakdown                                              */
/* ------------------------------------------------------------------ */

const SUBSCRIPTION_SEGMENTS = [
  { key: "active", label: "Active", bar: "bg-success" },
  { key: "trial", label: "Trial", bar: "bg-accent" },
  { key: "past_due", label: "Past due", bar: "bg-warning" },
  { key: "cancelled", label: "Cancelled", bar: "bg-error" },
  { key: "none", label: "No plan", bar: "bg-secondary/40" },
];

export function SubscriptionBreakdown({ subscriptions = {}, planDistribution = [], className = "" }) {
  const total = SUBSCRIPTION_SEGMENTS.reduce((sum, s) => sum + (subscriptions[s.key] ?? 0), 0);
  const planTotal = planDistribution.reduce((sum, p) => sum + p.count, 0);

  return (
    <SectionCard
      className={className}
      title="Subscriptions"
      description={`${formatNumber(total)} restaurants by subscription status`}
    >
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-card-2">
        {total > 0 &&
          SUBSCRIPTION_SEGMENTS.map((s) => {
            const count = subscriptions[s.key] ?? 0;
            if (!count) return null;
            return (
              <span
                key={s.key}
                className={cx("h-full", s.bar)}
                style={{ width: `${(count / total) * 100}%` }}
                title={`${s.label}: ${count}`}
              />
            );
          })}
      </div>

      <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5">
        {SUBSCRIPTION_SEGMENTS.map((s) => (
          <li key={s.key} className="flex items-center justify-between gap-2 text-[13px]">
            <span className="flex items-center gap-2 text-secondary">
              <span className={cx("size-2 rounded-full", s.bar)} aria-hidden="true" />
              {s.label}
            </span>
            <span className="font-medium text-primary tabular-nums">
              {formatNumber(subscriptions[s.key] ?? 0)}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-5 border-t border-subtle pt-4">
        <h3 className="mb-3 text-[12px] font-medium uppercase tracking-wide text-secondary">
          Live plans
        </h3>
        {planDistribution.length === 0 ? (
          <p className="text-[13px] text-secondary">No restaurants on a plan yet.</p>
        ) : (
          <ul className="space-y-2.5">
            {planDistribution.map((p) => (
              <li key={p.plan}>
                <div className="mb-1 flex items-center justify-between text-[13px]">
                  <span className="truncate text-primary">{p.plan}</span>
                  <span className="text-secondary tabular-nums">{formatNumber(p.count)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-card-2">
                  <span
                    className="block h-full rounded-full bg-accent"
                    style={{ width: `${planTotal ? (p.count / planTotal) * 100 : 0}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionCard>
  );
}

/* ------------------------------------------------------------------ */
/* Skeleton                                                            */
/* ------------------------------------------------------------------ */

export function DashboardSkeleton() {
  const block = "animate-pulse";
  return (
    <div role="status" aria-label="Loading dashboard" className="space-y-4 sm:space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <DashboardCard key={i} burst={false} className={cx("h-36", block)}>
            <div className="h-3 w-24 rounded bg-card-2" />
            <div className="mt-5 h-7 w-32 rounded bg-card-2" />
            <div className="mt-5 h-3 w-28 rounded bg-card-2" />
          </DashboardCard>
        ))}
      </div>
      <div className="grid gap-4 sm:gap-6 xl:grid-cols-3">
        <DashboardCard burst={false} className={cx("h-80 xl:col-span-2", block)} />
        <DashboardCard burst={false} className={cx("h-80", block)} />
      </div>
      <div className="grid gap-4 sm:gap-6 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <DashboardCard key={i} burst={false} className={cx("h-64", block)} />
        ))}
      </div>
    </div>
  );
}
