import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import cx from "../../../lib/cx";
import inventoryApi from "../api/inventoryApi";
import { formatCurrency, formatQty, unitLabel } from "../inventoryConfig";
import {
  AreaLineChart,
  CHART_COLORS,
  DonutChart,
  GroupedBarChart,
  HorizontalBars,
  Legend,
  SERIES,
} from "./charts/InventoryCharts";
import { Notice } from "./InventoryShared";
import PeriodFilter, { defaultCustomRange, resolvePeriod } from "./PeriodFilter";
import StaffSalaryPanel from "./StaffSalaryPanel";

function Kpi({ label, value, hint, tone = "text-primary", icon }) {
  return (
    <DashboardCard padding="sm" burst={false} className="min-w-0">
      <div className="flex items-start justify-between gap-2">
        <p className="truncate text-xs text-secondary">{label}</p>
        {icon && <Icon name={icon} className="size-4 shrink-0 text-secondary" />}
      </div>
      <p className={cx("mt-1 truncate text-xl font-semibold tabular-nums sm:text-2xl", tone)}>{value}</p>
      {hint && <p className="mt-0.5 truncate text-[11px] text-secondary">{hint}</p>}
    </DashboardCard>
  );
}

function ChartCard({ title, subtitle, action, children, className = "" }) {
  return (
    <DashboardCard padding="none" burst={false} className={cx("flex flex-col", className)}>
      <div className="flex flex-wrap items-start justify-between gap-2 px-5 pt-4">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-primary">{title}</h3>
          {subtitle && <p className="text-xs text-secondary">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="flex-1 px-5 pb-5 pt-3">{children}</div>
    </DashboardCard>
  );
}

/**
 * Inventory + staff cash analytics, shown under the main dashboard.
 * `scopeParams` follows the dashboard's branch switcher: {} | { branchId } | { scope: "all" }.
 */
export default function InventoryDashboardSection({ scopeParams, scopeLabel, canUpdate, standalone = false }) {
  const [period, setPeriod] = useState("7d");
  const [custom, setCustom] = useState(defaultCustomRange);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [categoryMode, setCategoryMode] = useState("used"); // used | bought | stock

  const range = useMemo(() => resolvePeriod(period, custom), [period, custom]);
  const scopeKey = JSON.stringify(scopeParams);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    inventoryApi
      .dashboard({
        ...JSON.parse(scopeKey),
        from: range.from,
        to: range.to,
        granularity: range.granularity,
        tz: range.tz,
      })
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError("");
      })
      .catch((err) => !cancelled && setError(err?.message || "Couldn't load inventory dashboard."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [range, scopeKey, refreshKey]);

  const k = data?.kpis;

  const categorySegments = useMemo(() => {
    if (!data) return [];
    const rows =
      categoryMode === "stock"
        ? data.stockByCategory.map((c) => ({ label: c.category, value: c.value }))
        : data.categories.map((c) => ({ label: c.category, value: c[categoryMode] })).filter((c) => c.value > 0);
    rows.sort((a, b) => b.value - a.value);
    const top = rows.slice(0, 6);
    const rest = rows.slice(6).reduce((s, r) => s + r.value, 0);
    if (rest > 0) top.push({ label: "Others", value: rest });
    return top.map((r, i) => ({ ...r, color: CHART_COLORS[i % CHART_COLORS.length] }));
  }, [data, categoryMode]);

  const healthSegments = data
    ? [
        { label: "In stock", value: data.stockHealth.healthy, color: "var(--color-success)" },
        { label: "Running low", value: data.stockHealth.low, color: "var(--color-warning)" },
        { label: "Finished", value: data.stockHealth.out, color: "var(--color-error)" },
      ]
    : [];

  const outflowColors = {
    order_deduction: "#6366f1",
    usage: "#06b6d4",
    wastage: "var(--color-error)",
    stock_count: "#f59e0b",
    adjustment: "#94a3b8",
  };

  return (
    <section className="space-y-5" aria-labelledby="inventory-dashboard-title">
      {/* Section header + filters */}
      <div
        className={cx(
          "flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between",
          !standalone && "border-t border-subtle pt-6",
        )}
      >
        <div>
          <h2
            id="inventory-dashboard-title"
            className={standalone ? "sr-only" : "flex items-center gap-2 text-xl font-semibold text-primary"}
          >
            <Icon name="inventory" className="size-5 text-secondary" />
            Inventory &amp; staff cash
          </h2>
          <p className={cx("text-sm text-secondary", !standalone && "mt-1")}>
            {scopeLabel ? `${scopeLabel} · ` : ""}
            {range.label}
            {loading && data && <Spinner size="sm" className="ml-2 inline-block align-middle" />}
          </p>
        </div>
        <PeriodFilter value={period} onChange={setPeriod} custom={custom} onCustomChange={setCustom} />
      </div>

      {error && (
        <Notice tone="error" onClose={() => setError("")}>
          {error}{" "}
          <button type="button" className="font-semibold underline" onClick={() => setRefreshKey((x) => x + 1)}>
            Retry
          </button>
        </Notice>
      )}

      {!data && loading ? (
        <DashboardCard className="flex items-center justify-center gap-2 py-14 text-sm text-secondary">
          <Spinner /> Loading inventory dashboard…
        </DashboardCard>
      ) : (
        data && (
          <>
            {/* KPIs */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              <Kpi label="Bought" value={formatCurrency(k.bought)} hint="Stock purchased" tone="text-success" icon="cart" />
              <Kpi label="Used / sold" value={formatCurrency(k.used)} hint={`${k.autoDeductions} auto-deductions from orders`} icon="utensils" />
              <Kpi
                label="Wasted"
                value={formatCurrency(k.wasted)}
                hint={`${k.wastePercent}% of stock used`}
                tone={k.wasted > 0 ? "text-error" : "text-primary"}
                icon="trash"
              />
              <Kpi label="Stock value now" value={formatCurrency(k.stockValue)} hint={`${k.itemCount} items`} icon="box" />
              <Link to="/inventory" className="min-w-0">
                <Kpi
                  label="Need to buy"
                  value={k.lowCount + k.outCount}
                  hint={`${k.outCount} finished · ${k.lowCount} low`}
                  tone={k.lowCount + k.outCount > 0 ? "text-warning" : "text-success"}
                  icon="alert"
                />
              </Link>
              <Kpi
                label="Staff cash given"
                value={formatCurrency(k.staffCashGiven)}
                hint={k.staffCashPending > 0 ? `${formatCurrency(k.staffCashPending)} still pending` : "All settled"}
                tone={k.staffCashPending > 0 ? "text-warning" : "text-primary"}
                icon="user"
              />
            </div>

            {/* Main trend — grouped bar chart */}
            <ChartCard
              title="Stock in vs. out"
              subtitle={`Value of stock bought, used and wasted · per ${data.range.granularity}`}
              action={<Legend items={["bought", "used", "wasted"].map((x) => SERIES[x])} />}
            >
              <GroupedBarChart data={data.trend} />
            </ChartCard>

            <div className="grid gap-5 lg:grid-cols-2">
              {/* Donut: category split */}
              <ChartCard
                title="By category"
                subtitle={
                  categoryMode === "stock"
                    ? "Where your money is sitting right now"
                    : categoryMode === "bought"
                      ? "Where purchase money went"
                      : "What the kitchen consumed"
                }
                action={
                  <div className="flex gap-1 rounded-full border border-subtle bg-card-2 p-0.5">
                    {[
                      { id: "used", label: "Used" },
                      { id: "bought", label: "Bought" },
                      { id: "stock", label: "In stock" },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setCategoryMode(m.id)}
                        className={cx(
                          "h-7 rounded-full px-3 text-[11px] font-semibold",
                          categoryMode === m.id ? "bg-accent text-white" : "text-secondary hover:text-primary",
                        )}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                }
              >
                <DonutChart segments={categorySegments} centerLabel="Total" />
              </ChartCard>

              {/* Donut: stock health */}
              <ChartCard title="Stock health" subtitle="Current status of all items">
                <DonutChart
                  segments={healthSegments}
                  centerLabel="Items"
                  centerValue={k.itemCount}
                  formatValue={(v) => `${v} item${v === 1 ? "" : "s"}`}
                />
                {data.lowItems.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {data.lowItems.map((i) => (
                      <StatusBadge key={i.name} variant={i.currentStock <= 0 ? "error" : "warning"}>
                        {i.name}: {formatQty(i.currentStock)} {unitLabel(i.unit)}
                      </StatusBadge>
                    ))}
                  </div>
                )}
              </ChartCard>
            </div>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
              {/* Horizontal bars: top used */}
              <ChartCard title="Most used items" subtitle="By value consumed in this period">
                <HorizontalBars
                  rows={data.topUsed}
                  subLabel={(r) => `${formatQty(r.quantity)} ${unitLabel(r.unit)}`}
                />
              </ChartCard>

              {/* Donut: where stock went + top wasted */}
              <ChartCard title="Where stock went" subtitle="How items left the store">
                <DonutChart
                  segments={data.outflow.map((o) => ({ label: o.label, value: o.value, color: outflowColors[o.type] || "#94a3b8" }))}
                  centerLabel="Total out"
                />
                {data.topWasted.length > 0 && (
                  <div className="mt-5">
                    <p className="mb-2 text-xs font-semibold text-primary">Most wasted</p>
                    <HorizontalBars
                      rows={data.topWasted}
                      color="var(--color-error)"
                      subLabel={(r) => `${formatQty(r.quantity)} ${unitLabel(r.unit)}`}
                    />
                  </div>
                )}
              </ChartCard>
            </div>

            {/* Area chart: staff cash trend */}
            <ChartCard
              title="Staff cash given"
              subtitle={`${formatCurrency(k.staffCashGiven)} in ${data.kpis.staffCashCount} record${k.staffCashCount === 1 ? "" : "s"} this period`}
              action={
                <div className="flex flex-wrap gap-1.5">
                  <StatusBadge variant="warning">Pending {formatCurrency(k.staffCashPending)}</StatusBadge>
                  <StatusBadge variant="success">Cut from salary {formatCurrency(k.staffCashSalaryDeducted)}</StatusBadge>
                  <StatusBadge variant="neutral">Returned {formatCurrency(k.staffCashReturned)}</StatusBadge>
                </div>
              }
            >
              <AreaLineChart data={data.trend} valueKey="staffCash" />
            </ChartCard>
          </>
        )
      )}

      {/* Salary-day table (always today / this month / last month, independent of the period filter) */}
      <StaffSalaryPanel
        scopeParams={scopeParams}
        canUpdate={canUpdate}
        compact
        refreshKey={refreshKey}
        onChanged={() => setRefreshKey((x) => x + 1)}
      />

      <div className={cx("flex justify-end", standalone && "hidden")}>
        <Link
          to="/inventory"
          className="inline-flex h-9 items-center gap-2 rounded-full border border-subtle bg-card-2 px-4 text-[13px] font-semibold text-primary transition-colors hover:bg-elevated"
        >
          Open stock page <Icon name="arrowRight" className="size-4" />
        </Link>
      </div>
    </section>
  );
}
