import { useId, useState } from "react";
import cx from "../../../../lib/cx";
import { formatCurrency } from "../../inventoryConfig";

/** Same palette as the main dashboard charts so both sections read as one system. */
export const CHART_COLORS = ["#10b981", "#6366f1", "#f59e0b", "#ec4899", "#06b6d4", "#8b5cf6", "#94a3b8"];

export const SERIES = {
  bought: { label: "Bought", color: "var(--color-success)" },
  used: { label: "Used / sold", color: "#6366f1" },
  wasted: { label: "Wasted", color: "var(--color-error)" },
  staffCash: { label: "Staff cash", color: "var(--color-warning)" },
};

function compactCurrency(n) {
  const v = Number(n) || 0;
  if (v >= 1e7) return `₹${(v / 1e7).toFixed(1)}Cr`;
  if (v >= 1e5) return `₹${(v / 1e5).toFixed(1)}L`;
  if (v >= 1e3) return `₹${(v / 1e3).toFixed(1)}k`;
  return `₹${Math.round(v)}`;
}

export function Legend({ items }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5 text-[11px] text-secondary">
          <span className="size-2.5 rounded-sm" style={{ background: it.color }} aria-hidden="true" />
          {it.label}
        </span>
      ))}
    </div>
  );
}

function ChartEmpty({ children = "No data for this period." }) {
  return (
    <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-subtle text-xs text-secondary">
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Grouped bar chart: bought / used / wasted per day (or hour, month)   */
/* ------------------------------------------------------------------ */
export function GroupedBarChart({ data, keys = ["bought", "used", "wasted"], height = 240 }) {
  const [hover, setHover] = useState(null);
  const width = 640;
  const padL = 44;
  const padR = 8;
  const padT = 12;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const max = Math.max(1, ...data.flatMap((d) => keys.map((k) => Number(d[k]) || 0)));
  const hasData = data.some((d) => keys.some((k) => Number(d[k]) > 0));
  if (!hasData) return <ChartEmpty />;

  const groupW = plotW / data.length;
  const barGap = Math.max(1, groupW * 0.08);
  const barW = Math.max(1.5, (groupW * 0.78 - barGap * (keys.length - 1)) / keys.length);
  const labelEvery = Math.ceil(data.length / 10);
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const active = hover !== null ? data[hover] : null;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-64 w-full" role="img" aria-label="Bought, used and wasted value over time">
        {ticks.map((t) => {
          const y = padT + plotH - t * plotH;
          return (
            <g key={t}>
              <line x1={padL} x2={width - padR} y1={y} y2={y} stroke="currentColor" className="text-subtle" strokeDasharray={t === 0 ? "0" : "3 4"} />
              <text x={padL - 6} y={y + 3} textAnchor="end" className="fill-secondary text-[10px]">
                {compactCurrency(max * t)}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const gx = padL + i * groupW + groupW * 0.11;
          return (
            <g key={d.key}>
              {hover === i && <rect x={padL + i * groupW} y={padT} width={groupW} height={plotH} className="fill-primary/5" />}
              {keys.map((k, ki) => {
                const v = Number(d[k]) || 0;
                const h = (v / max) * plotH;
                return (
                  <rect
                    key={k}
                    x={gx + ki * (barW + barGap)}
                    y={padT + plotH - h}
                    width={barW}
                    height={Math.max(0, h)}
                    rx={Math.min(3, barW / 2)}
                    fill={SERIES[k]?.color}
                    opacity={hover === null || hover === i ? 1 : 0.45}
                  />
                );
              })}
              {i % labelEvery === 0 && (
                <text x={padL + i * groupW + groupW / 2} y={height - 8} textAnchor="middle" className="fill-secondary text-[10px]">
                  {d.label}
                </text>
              )}
              <rect
                x={padL + i * groupW}
                y={padT}
                width={groupW}
                height={plotH}
                fill="transparent"
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
              />
            </g>
          );
        })}
      </svg>
      {active && (
        <div className="pointer-events-none absolute right-2 top-0 rounded-xl border border-subtle bg-elevated px-3 py-2 text-[11px] shadow-card">
          <p className="mb-1 font-semibold text-primary">{active.label}</p>
          {keys.map((k) => (
            <p key={k} className="flex items-center justify-between gap-4 text-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-sm" style={{ background: SERIES[k].color }} />
                {SERIES[k].label}
              </span>
              <span className="font-semibold text-primary tabular-nums">{formatCurrency(active[k])}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Donut chart                                                         */
/* ------------------------------------------------------------------ */
export function DonutChart({ segments, centerLabel, centerValue, formatValue = formatCurrency, size = 180 }) {
  const [hover, setHover] = useState(null);
  const total = segments.reduce((s, x) => s + (Number(x.value) || 0), 0);
  if (total <= 0) return <ChartEmpty />;

  const r = 70;
  const stroke = 22;
  const c = 2 * Math.PI * r;
  const offsets = segments.reduce((acc, s, i) => {
    acc.push(i === 0 ? 0 : acc[i - 1] + ((Number(segments[i - 1].value) || 0) / total) * c);
    return acc;
  }, []);
  const active = hover !== null ? segments[hover] : null;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 180 180" className="size-full -rotate-90" role="img" aria-label={centerLabel}>
          <circle cx="90" cy="90" r={r} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-card-2" />
          {segments.map((s, i) => {
            const len = ((Number(s.value) || 0) / total) * c;
            return (
              <circle
                key={s.label}
                cx="90"
                cy="90"
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={hover === i ? stroke + 4 : stroke}
                strokeDasharray={`${Math.max(0, len - 1.5)} ${c}`}
                strokeDashoffset={-offsets[i]}
                className="cursor-pointer transition-[stroke-width] duration-150"
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <p className="text-[11px] text-secondary">{active ? active.label : centerLabel}</p>
          <p className="text-base font-semibold text-primary tabular-nums">
            {active ? formatValue(active.value) : centerValue ?? formatValue(total)}
          </p>
          {active && <p className="text-[11px] text-secondary">{Math.round((active.value / total) * 100)}%</p>}
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-1.5">
        {segments.map((s, i) => (
          <li
            key={s.label}
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover(null)}
            className={cx("flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs", hover === i && "bg-card-2")}
          >
            <span className="inline-flex min-w-0 items-center gap-2 text-secondary">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
              <span className="truncate">{s.label}</span>
            </span>
            <span className="shrink-0 font-semibold text-primary tabular-nums">{formatValue(s.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Horizontal bars (ranking)                                           */
/* ------------------------------------------------------------------ */
export function HorizontalBars({ rows, color = SERIES.used.color, valueLabel = (r) => formatCurrency(r.value), subLabel }) {
  if (!rows.length) return <ChartEmpty />;
  const max = Math.max(1, ...rows.map((r) => Number(r.value) || 0));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.name}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
            <span className="min-w-0 truncate font-medium text-primary">{r.name}</span>
            <span className="shrink-0 text-secondary tabular-nums">
              <strong className="text-primary">{valueLabel(r)}</strong>
              {subLabel && <span className="ml-1.5">{subLabel(r)}</span>}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-card-2">
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{ width: `${Math.max(2, ((Number(r.value) || 0) / max) * 100)}%`, background: color }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Area line chart (single series, e.g. staff cash given)              */
/* ------------------------------------------------------------------ */
export function AreaLineChart({ data, valueKey, color = SERIES.staffCash.color, height = 200 }) {
  const gradId = useId();
  const [hover, setHover] = useState(null);
  const width = 640;
  const padL = 44;
  const padR = 10;
  const padT = 12;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const values = data.map((d) => Number(d[valueKey]) || 0);
  if (!values.some((v) => v > 0)) return <ChartEmpty>No staff cash given in this period.</ChartEmpty>;
  const max = Math.max(1, ...values);
  const pts = data.map((d, i) => ({
    x: data.length > 1 ? padL + (i / (data.length - 1)) * plotW : padL + plotW / 2,
    y: padT + plotH - ((Number(d[valueKey]) || 0) / max) * plotH,
    d,
  }));
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L${pts.at(-1).x.toFixed(1)} ${padT + plotH} L${pts[0].x.toFixed(1)} ${padT + plotH} Z`;
  const labelEvery = Math.ceil(data.length / 10);
  const active = hover !== null ? pts[hover] : null;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-52 w-full" role="img" aria-label="Staff cash given over time">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.35" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((t) => {
          const y = padT + plotH - t * plotH;
          return (
            <g key={t}>
              <line x1={padL} x2={width - padR} y1={y} y2={y} stroke="currentColor" className="text-subtle" strokeDasharray={t ? "3 4" : "0"} />
              <text x={padL - 6} y={y + 3} textAnchor="end" className="fill-secondary text-[10px]">
                {compactCurrency(max * t)}
              </text>
            </g>
          );
        })}
        <path d={area} fill={`url(#${gradId})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p, i) => (
          <g key={p.d.key}>
            {(hover === i || values[i] > 0) && (
              <circle cx={p.x} cy={p.y} r={hover === i ? 5 : 3} fill={color} stroke="var(--color-card)" strokeWidth="2" />
            )}
            {i % labelEvery === 0 && (
              <text x={p.x} y={height - 7} textAnchor="middle" className="fill-secondary text-[10px]">
                {p.d.label}
              </text>
            )}
            <rect
              x={p.x - plotW / data.length / 2}
              y={padT}
              width={plotW / data.length}
              height={plotH}
              fill="transparent"
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
            />
          </g>
        ))}
      </svg>
      {active && (
        <div className="pointer-events-none absolute right-2 top-0 rounded-xl border border-subtle bg-elevated px-3 py-2 text-[11px] shadow-card">
          <p className="font-semibold text-primary">{active.d.label}</p>
          <p className="text-secondary">
            Given: <strong className="text-primary tabular-nums">{formatCurrency(active.d[valueKey])}</strong>
          </p>
        </div>
      )}
    </div>
  );
}
