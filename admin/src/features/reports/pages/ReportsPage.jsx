import { useCallback, useEffect, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import useTheme from "../../../hooks/useTheme";
import apiClient from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import useAuth from "../../auth/hooks/useAuth";
import {
  OrdersLineChart,
  RevenueAreaChart,
  TopDishesPieChart,
} from "../../dashboard/components/DashboardCharts";

function toIsoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getPresetDates(preset) {
  const end = new Date();
  const start = new Date();
  if (preset === "today") {
    return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
  }
  if (preset === "7d") {
    start.setDate(end.getDate() - 6);
    return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
  }
  if (preset === "month") {
    start.setDate(1);
    return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
  }
  start.setDate(end.getDate() - 29);
  return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
}

function formatCurrency(val) {
  const n = Number(val) || 0;
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export default function ReportsPage() {
  const { user } = useAuth();
  const { isDark } = useTheme();
  const isOwner =
    user?.userType === "admin" || (!user?.userType && user?.role === "admin");

  const initial = getPresetDates("30d");
  const [preset, setPreset] = useState("30d");
  const [startDate, setStartDate] = useState(initial.startDate);
  const [endDate, setEndDate] = useState(initial.endDate);
  const [branchId, setBranchId] = useState("");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (startDate) qs.set("startDate", startDate);
      if (endDate) qs.set("endDate", endDate);
      if (isOwner && branchId) qs.set("branchId", branchId);
      const res = await apiClient.get(`/api/v1/admin/reports?${qs.toString()}`);
      setReport(res);
    } catch (err) {
      setError(err?.message || "Couldn't load reports.");
    } finally {
      setLoading(false);
    }
  }, [branchId, endDate, isOwner, startDate]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const applyPreset = (id) => {
    setPreset(id);
    const next = getPresetDates(id);
    setStartDate(next.startDate);
    setEndDate(next.endDate);
  };

  const exportCsv = () => {
    if (!report) return;
    const lines = [
      ["Sales Report", `${startDate} to ${endDate}`],
      [],
      ["Summary"],
      ["Paid Revenue", report.summary?.paidRevenue ?? 0],
      ["Total Orders", report.summary?.totalOrders ?? 0],
      ["Completed Orders", report.summary?.completedOrders ?? 0],
      ["Cancelled Orders", report.summary?.cancelledOrders ?? 0],
      ["Average Order Value", report.summary?.averageOrderValue ?? 0],
      ["Tax Collected", report.summary?.taxCollected ?? 0],
      ["Service Charge Collected", report.summary?.serviceChargeCollected ?? 0],
      ["Delivery Charge Collected", report.summary?.deliveryChargeCollected ?? 0],
      [],
      ["Daily Sales"],
      ["Date", "Orders", "Tax", "Service Charge", "Paid Revenue"],
      ...(report.dailySales ?? []).map((d) => [
        d.date,
        d.orders,
        d.tax,
        d.serviceCharge,
        d.revenue,
      ]),
      [],
      ["Top Dishes"],
      ["Dish Name", "Type", "Quantity Sold", "Revenue"],
      ...(report.topDishes ?? []).map((d) => [
        `"${String(d.name).replace(/"/g, '""')}"`,
        d.foodType,
        d.quantity,
        d.revenue,
      ]),
    ];

    const csv = lines.map((row) => row.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sales-report-${startDate}-to-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const branches = report?.branches ?? [];
  const summary = report?.summary ?? {};
  const dailySales = report?.dailySales ?? [];
  const topDishes = report?.topDishes ?? [];
  const paymentBreakdown = report?.paymentBreakdown ?? [];
  const orderTypeBreakdown = report?.orderTypeBreakdown ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description="Daily sales, tax & service charges, payment modes, and top-selling dishes."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={loadReports}
              disabled={loading}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={exportCsv}
              disabled={!report || loading}
            >
              Export CSV
            </Button>
          </div>
        }
      />

      {/* Filter Bar */}
      <DashboardCard className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "today", label: "Today" },
            { id: "7d", label: "Last 7 Days" },
            { id: "30d", label: "Last 30 Days" },
            { id: "month", label: "This Month" },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className={cx(
                "rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors",
                preset === p.id
                  ? "border-accent bg-accent text-white"
                  : "border-subtle bg-card-2 text-secondary hover:text-primary",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setPreset("custom");
              setStartDate(e.target.value);
            }}
            style={{ colorScheme: isDark ? "dark" : "light" }}
            className={cx(inputBase, inputState(false), "h-9 w-auto px-3 text-xs")}
          />
          <span className="text-xs text-secondary">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setPreset("custom");
              setEndDate(e.target.value);
            }}
            style={{ colorScheme: isDark ? "dark" : "light" }}
            className={cx(inputBase, inputState(false), "h-9 w-auto px-3 text-xs")}
          />

          {isOwner && branches.length > 1 && (
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              style={{ colorScheme: isDark ? "dark" : "light" }}
              className={cx(
                inputBase,
                inputState(false),
                "h-9 w-auto min-w-[160px] px-3 text-xs",
              )}
            >
              <option value="">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                  {b.isMainBranch ? " (Main)" : ""}
                </option>
              ))}
            </select>
          )}
        </div>
      </DashboardCard>

      {loading && !report ? (
        <DashboardCard className="flex items-center justify-center py-16">
          <div className="flex items-center gap-3 text-sm text-secondary">
            <Spinner size="md" />
            <span>Generating reports…</span>
          </div>
        </DashboardCard>
      ) : error && !report ? (
        <DashboardCard className="flex items-center justify-between gap-4 p-5">
          <p className="text-sm text-error">{error}</p>
          <Button size="sm" variant="secondary" onClick={loadReports}>
            Retry
          </Button>
        </DashboardCard>
      ) : (
        <>
          {/* Summary KPIs */}
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <DashboardCard className="space-y-1 p-5">
              <p className="text-xs font-medium text-secondary">Paid Revenue</p>
              <p className="text-2xl font-bold text-primary">
                {formatCurrency(summary.paidRevenue)}
              </p>
              <p className="text-xs text-secondary">
                {summary.paidOrders ?? 0} paid orders
              </p>
            </DashboardCard>

            <DashboardCard className="space-y-1 p-5">
              <p className="text-xs font-medium text-secondary">Total Orders</p>
              <p className="text-2xl font-bold text-primary">
                {summary.totalOrders ?? 0}
              </p>
              <p className="text-xs text-secondary">
                {summary.completedOrders ?? 0} completed ·{" "}
                {summary.cancelledOrders ?? 0} cancelled
              </p>
            </DashboardCard>

            <DashboardCard className="space-y-1 p-5">
              <p className="text-xs font-medium text-secondary">
                Avg. Order Value
              </p>
              <p className="text-2xl font-bold text-primary">
                {formatCurrency(summary.averageOrderValue)}
              </p>
              <p className="text-xs text-secondary">Per paid order</p>
            </DashboardCard>

            <DashboardCard className="space-y-1 p-5">
              <p className="text-xs font-medium text-secondary">
                Taxes &amp; Charges
              </p>
              <p className="text-2xl font-bold text-primary">
                {formatCurrency(
                  (summary.taxCollected ?? 0) +
                    (summary.serviceChargeCollected ?? 0) +
                    (summary.deliveryChargeCollected ?? 0),
                )}
              </p>
              <p className="text-xs text-secondary">
                Tax {formatCurrency(summary.taxCollected)} · Svc{" "}
                {formatCurrency(summary.serviceChargeCollected)}
              </p>
            </DashboardCard>
          </section>

          {/* Charts */}
          <section className="space-y-5">
            <div className="grid gap-5 lg:grid-cols-2">
              <RevenueAreaChart
                trend={dailySales}
                subtitle={`${startDate} → ${endDate}`}
              />
              <OrdersLineChart
                trend={dailySales}
                subtitle={`${startDate} → ${endDate}`}
              />
            </div>
            <TopDishesPieChart
              topDishes={topDishes}
              orderTypeSplit={orderTypeBreakdown}
            />
          </section>

          {/* Payment Breakdown + Top Selling Dishes Table */}
          <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <DashboardCard className="p-5">
              <h2 className="mb-3 text-sm font-semibold text-primary">
                Payment Mode &amp; Status
              </h2>
              {paymentBreakdown.length === 0 ? (
                <p className="py-6 text-center text-xs text-secondary">
                  No payments in this period.
                </p>
              ) : (
                <div className="divide-y divide-subtle/70 text-xs">
                  {paymentBreakdown.map((p, idx) => (
                    <div
                      key={`${p.paymentMode}-${p.paymentStatus}-${idx}`}
                      className="flex items-center justify-between gap-2 py-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-semibold capitalize text-primary">
                          {p.paymentMode.replace(/_/g, " ")}
                        </span>
                        <StatusBadge
                          variant={
                            p.paymentStatus === "paid"
                              ? "success"
                              : p.paymentStatus === "verification_pending"
                                ? "warning"
                                : "neutral"
                          }
                        >
                          {p.paymentStatus.replace(/_/g, " ")}
                        </StatusBadge>
                      </div>
                      <span className="font-semibold text-primary">
                        {p.count} · {formatCurrency(p.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </DashboardCard>

            <DashboardCard padding="none" className="overflow-hidden">
              <div className="border-b border-subtle px-5 py-3.5">
                <h2 className="text-sm font-semibold text-primary">
                  Top Selling Dishes
                </h2>
              </div>
              {topDishes.length === 0 ? (
                <p className="py-8 text-center text-xs text-secondary">
                  No dish sales in this period.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-subtle bg-card-2/60 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                        <th className="px-4 py-2.5">#</th>
                        <th className="px-4 py-2.5">Dish</th>
                        <th className="px-4 py-2.5 text-right">Qty</th>
                        <th className="px-4 py-2.5 text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-subtle/70">
                      {topDishes.map((d, idx) => (
                        <tr key={d.name} className="hover:bg-card-2/40">
                          <td className="px-4 py-2.5 text-secondary">
                            {idx + 1}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-primary">
                            {d.name}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-primary">
                            {d.quantity}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-accent">
                            {formatCurrency(d.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </DashboardCard>
          </section>

          {/* Daily Sales Table */}
          <DashboardCard padding="none" className="overflow-hidden">
            <div className="border-b border-subtle px-5 py-3.5">
              <h2 className="text-sm font-semibold text-primary">
                Daily Sales Breakdown
              </h2>
            </div>
            {dailySales.length === 0 ? (
              <p className="py-8 text-center text-xs text-secondary">
                No sales recorded in this date range.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-subtle bg-card-2/60 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      <th className="px-5 py-2.5">Date</th>
                      <th className="px-4 py-2.5 text-right">Orders</th>
                      <th className="px-4 py-2.5 text-right">Tax</th>
                      <th className="px-4 py-2.5 text-right">Service Charge</th>
                      <th className="px-5 py-2.5 text-right">Paid Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-subtle/70">
                    {dailySales.map((d) => (
                      <tr key={d.date} className="hover:bg-card-2/40">
                        <td className="px-5 py-2.5 font-medium text-primary">
                          {d.date}
                        </td>
                        <td className="px-4 py-2.5 text-right text-primary">
                          {d.orders}
                        </td>
                        <td className="px-4 py-2.5 text-right text-secondary">
                          {formatCurrency(d.tax)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-secondary">
                          {formatCurrency(d.serviceCharge)}
                        </td>
                        <td className="px-5 py-2.5 text-right font-bold text-primary">
                          {formatCurrency(d.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DashboardCard>
        </>
      )}
    </div>
  );
}
