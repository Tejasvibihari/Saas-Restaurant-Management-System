import { useId, useState } from "react";
import DashboardCard from "../../../components/ui/DashboardCard";

const PIE_COLORS = [
  "#10b981",
  "#6366f1",
  "#f59e0b",
  "#ec4899",
  "#06b6d4",
  "#8b5cf6",
];

function formatCurrency(val) {
  const n = Number(val) || 0;
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

/** Smooth SVG Area Graph for 7-Day Revenue */
export function RevenueAreaChart({ trend = [], subtitle = "" }) {
  const gradId = useId();
  const [hoverIdx, setHoverIdx] = useState(null);

  const width = 520;
  const height = 220;
  const padX = 28;
  const padTop = 20;
  const padBottom = 28;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const values = trend.map((d) => Number(d.revenue) || 0);
  const maxVal = Math.max(1, ...values);
  const totalRev = values.reduce((a, b) => a + b, 0);

  const points = trend.map((d, i) => {
    const x =
      trend.length > 1
        ? padX + (i / (trend.length - 1)) * plotW
        : padX + plotW / 2;
    const y = padTop + plotH - ((Number(d.revenue) || 0) / maxVal) * plotH;
    return { x, y, ...d };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : "";

  const active = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <DashboardCard className="flex flex-col justify-between p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-primary">
            7-Day Revenue (Area Graph)
          </h2>
          <p className="truncate text-xs text-secondary">{subtitle}</p>
        </div>
        <div className="w-32 shrink-0 text-right">
          <p className="text-sm font-bold text-accent tabular-nums">
            {active ? formatCurrency(active.revenue) : formatCurrency(totalRev)}
          </p>
          <p className="truncate text-[11px] text-secondary tabular-nums">
            {active ? `${active.label} · ${active.date}` : "7-day total"}
          </p>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-60 w-full overflow-visible"
        role="img"
        aria-label="7-day revenue area graph"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.4" />
            <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padTop + plotH - ratio * plotH;
          return (
            <line
              key={ratio}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="currentColor"
              strokeOpacity="0.1"
              strokeDasharray="3 3"
            />
          );
        })}

        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {points.map((p, i) => (
          <g key={p.date || i}>
            <circle
              cx={p.x}
              cy={p.y}
              r={hoverIdx === i ? 5.5 : 3.5}
              fill="var(--color-accent)"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
            <text
              x={p.x}
              y={height - 6}
              textAnchor="middle"
              className="fill-current text-[10px] opacity-65"
            >
              {p.label}
            </text>
            <rect
              x={p.x - plotW / Math.max(1, points.length * 2)}
              y={0}
              width={plotW / Math.max(1, points.length)}
              height={height}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          </g>
        ))}
      </svg>
    </DashboardCard>
  );
}

/** Crisp SVG Line Graph for 7-Day Order Volume */
export function OrdersLineChart({ trend = [], subtitle = "" }) {
  const [hoverIdx, setHoverIdx] = useState(null);

  const width = 520;
  const height = 220;
  const padX = 28;
  const padTop = 20;
  const padBottom = 28;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const values = trend.map((d) => Number(d.orders) || 0);
  const maxVal = Math.max(1, ...values);
  const totalOrders = values.reduce((a, b) => a + b, 0);

  const points = trend.map((d, i) => {
    const x =
      trend.length > 1
        ? padX + (i / (trend.length - 1)) * plotW
        : padX + plotW / 2;
    const y = padTop + plotH - ((Number(d.orders) || 0) / maxVal) * plotH;
    return { x, y, ...d };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const active = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <DashboardCard className="flex flex-col justify-between p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-primary">
            7-Day Order Volume (Line Graph)
          </h2>
          <p className="truncate text-xs text-secondary">{subtitle}</p>
        </div>
        <div className="w-32 shrink-0 text-right">
          <p className="text-sm font-bold text-primary tabular-nums">
            {active ? `${active.orders} orders` : `${totalOrders} orders`}
          </p>
          <p className="truncate text-[11px] text-secondary tabular-nums">
            {active ? `${active.label} · ${active.date}` : "7-day total"}
          </p>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-60 w-full overflow-visible"
        role="img"
        aria-label="7-day orders line graph"
      >
        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padTop + plotH - ratio * plotH;
          return (
            <line
              key={ratio}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="currentColor"
              strokeOpacity="0.1"
              strokeDasharray="3 3"
            />
          );
        })}

        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="#6366f1"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {points.map((p, i) => (
          <g key={p.date || i}>
            <circle
              cx={p.x}
              cy={p.y}
              r={hoverIdx === i ? 5.5 : 3.5}
              fill="#6366f1"
              stroke="#ffffff"
              strokeWidth="1.5"
            />
            {p.orders > 0 && (
              <text
                x={p.x}
                y={p.y - 8}
                textAnchor="middle"
                className="fill-current text-[10px] font-semibold opacity-75"
              >
                {p.orders}
              </text>
            )}
            <text
              x={p.x}
              y={height - 6}
              textAnchor="middle"
              className="fill-current text-[10px] opacity-65"
            >
              {p.label}
            </text>
            <rect
              x={p.x - plotW / Math.max(1, points.length * 2)}
              y={0}
              width={plotW / Math.max(1, points.length)}
              height={height}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          </g>
        ))}
      </svg>
    </DashboardCard>
  );
}

/** Horizontal Bar Chart for Most Ordered Dishes & Donut Chart for Order Types */
export function TopDishesPieChart({ topDishes = [], orderTypeSplit = [] }) {
  const [mode, setMode] = useState("dishes"); // "dishes" | "types"

  const rawItems =
    mode === "dishes"
      ? [...topDishes]
          .sort((a, b) => (Number(b.quantity) || 0) - (Number(a.quantity) || 0))
          .map((d) => ({
            label: d.name,
            value: Number(d.quantity) || 0,
            extra: formatCurrency(d.revenue),
          }))
      : orderTypeSplit.map((t) => ({
          label:
            t.orderType === "takeaway"
              ? "Takeaway"
              : t.orderType === "delivery"
                ? "Delivery"
                : "Dine-In",
          value: Number(t.count) || 0,
          extra: formatCurrency(t.revenue),
        }));

  const total = rawItems.reduce((s, it) => s + (Number(it.value) || 0), 0);
  const maxVal = rawItems.reduce((m, it) => Math.max(m, Number(it.value) || 0), 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  const slices = rawItems.reduce((acc, it, idx) => {
    const prevOffset =
      acc.length > 0 ? acc[acc.length - 1].nextOffset : 0;
    const pct = total > 0 ? it.value / total : 0;
    const length = pct * circumference;
    acc.push({
      ...it,
      pct: Math.round(pct * 100),
      barWidth: maxVal > 0 ? Math.max(6, Math.round((it.value / maxVal) * 100)) : 0,
      color: PIE_COLORS[idx % PIE_COLORS.length],
      dashArray: `${length} ${circumference}`,
      dashOffset: -prevOffset,
      nextOffset: prevOffset + length,
    });
    return acc;
  }, []);

  return (
    <DashboardCard className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-primary">
            {mode === "dishes"
              ? "Most Ordered Dishes"
              : "Order Type Breakdown"}
          </h2>
          <p className="text-xs text-secondary">
            {mode === "dishes"
              ? `Top-selling menu items ranked by quantity (${total} total sold)`
              : "Dine-in, Takeaway & Delivery distribution"}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-subtle bg-card-2 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setMode("dishes")}
            className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
              mode === "dishes"
                ? "bg-accent text-white"
                : "text-secondary hover:text-primary"
            }`}
          >
            Top Dishes
          </button>
          <button
            type="button"
            onClick={() => setMode("types")}
            className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
              mode === "types"
                ? "bg-accent text-white"
                : "text-secondary hover:text-primary"
            }`}
          >
            Order Types
          </button>
        </div>
      </div>

      {total === 0 ? (
        <p className="py-10 text-center text-xs text-secondary">
          No order data yet to plot.
        </p>
      ) : mode === "dishes" ? (
        <div className="space-y-3">
          {slices.map((s, idx) => (
            <div key={s.label} className="space-y-1.5">
              <div className="flex items-center justify-between gap-3 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-md bg-card-2 text-[10px] font-bold text-secondary">
                    #{idx + 1}
                  </span>
                  <span className="truncate font-semibold text-primary">
                    {s.label}
                  </span>
                </div>
                <span className="shrink-0 text-secondary">
                  <strong className="text-primary">{s.value}</strong> sold ({s.pct}%) ·{" "}
                  <span className="font-medium text-primary">{s.extra}</span>
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-card-2">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${s.barWidth}%`,
                    backgroundColor: s.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-6 sm:flex-row">
          <div className="relative flex size-48 shrink-0 items-center justify-center">
            <svg viewBox="0 0 140 140" className="size-48 -rotate-90">
              {slices.map((s) => (
                <circle
                  key={s.label}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="transparent"
                  stroke={s.color}
                  strokeWidth="24"
                  strokeDasharray={s.dashArray}
                  strokeDashoffset={s.dashOffset}
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-base font-bold text-primary">{total}</span>
              <span className="text-[10px] text-secondary">orders</span>
            </div>
          </div>

          <ul className="w-full space-y-2 text-xs">
            {slices.map((s) => (
              <li
                key={s.label}
                className="flex items-center justify-between gap-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="truncate font-medium text-primary">
                    {s.label}
                  </span>
                </div>
                <span className="shrink-0 text-secondary">
                  <strong className="text-primary">{s.value}</strong> ({s.pct}%) ·{" "}
                  {s.extra}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </DashboardCard>
  );
}
