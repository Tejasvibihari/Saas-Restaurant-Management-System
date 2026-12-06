import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import { NAV_ITEMS } from "../../../config/navigation";
import useTheme from "../../../hooks/useTheme";
import apiClient from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import useAuth from "../../auth/hooks/useAuth";
import { canAccessPath } from "../../auth/permissions";
import {
  OrdersLineChart,
  RevenueAreaChart,
  TopDishesPieChart,
} from "../components/DashboardCharts";

const ORDER_STATUS_TONE = {
  placed: "accent",
  preparing: "warning",
  ready: "success",
  served: "success",
  completed: "neutral",
  cancelled: "error",
};

function formatCurrency(val) {
  const n = Number(val) || 0;
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { isDark } = useTheme();
  // "my_branch" (default: owner's main branch), "all" (overall), or a specific branchId
  const [scopeMode, setScopeMode] = useState("my_branch");
  const [branchId, setBranchId] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const isOwner =
    user?.userType === "admin" || (!user?.userType && user?.role === "admin");
  const isManager = user?.userType === "branch_manager";

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (isOwner) {
        if (scopeMode === "all") {
          params.set("scope", "all");
        } else if (scopeMode === "branch" && branchId) {
          params.set("branchId", branchId);
        }
      }
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await apiClient.get(`/api/v1/admin/dashboard${qs}`);
      setData(res);
    } catch (err) {
      setError(err?.message || "Couldn't load dashboard metrics.");
    } finally {
      setLoading(false);
    }
  }, [isOwner, scopeMode, branchId]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    const onOrdersUpdated = () => loadDashboard();
    window.addEventListener("rms:orders-updated", onOrdersUpdated);
    return () => window.removeEventListener("rms:orders-updated", onOrdersUpdated);
  }, [loadDashboard]);

  const quickLinks = useMemo(
    () =>
      NAV_ITEMS.filter(
        (item) =>
          item.to !== "/" &&
          item.to !== "/settings" &&
          canAccessPath(user, item.to),
      ),
    [user],
  );

  const branches = data?.branches ?? [];
  const mainBranch = branches.find((b) => b.isMainBranch) ?? branches[0] ?? null;
  const activeBranch =
    scopeMode === "all"
      ? null
      : branches.find((b) => b.id === (branchId || data?.selectedBranchId)) ??
        mainBranch;

  const kpis = data?.kpis ?? {};
  const counts = data?.statusCounts ?? {};
  const trend = data?.dailyTrend ?? [];
  const maxTrendRevenue = Math.max(1, ...trend.map((d) => d.revenue || 0));
  const recentOrders = data?.recentOrders ?? [];
  const sub = data?.subscription;

  const title = isOwner
    ? "Restaurant Dashboard"
    : activeBranch
      ? `${activeBranch.name} Dashboard`
      : "Branch Dashboard";

  const description = isOwner
    ? scopeMode === "all"
      ? "Viewing overall metrics across all branches."
      : activeBranch
        ? `Viewing metrics for ${activeBranch.name} only.`
        : "Viewing metrics for your main branch."
    : isManager
      ? "Live branch revenue, kitchen queue, table occupancy, and staff operations."
      : "Live kitchen & service queue for your assigned branch.";

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={description}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {isOwner && sub && (
              <StatusBadge
                variant={
                  sub.daysLeft !== null && sub.daysLeft <= 0
                    ? "error"
                    : sub.daysLeft !== null && sub.daysLeft <= 7
                      ? "warning"
                      : "accent"
                }
                dot
              >
                {sub.planName}
                {sub.daysLeft !== null
                  ? sub.daysLeft > 0
                    ? ` · ${sub.daysLeft}d left`
                    : " · Expired"
                  : ""}
              </StatusBadge>
            )}

            {!isOwner && activeBranch && (
              <StatusBadge variant="accent" dot>
                {isManager ? "Branch Manager" : (user?.role || "Staff").replace("_", " ")}
              </StatusBadge>
            )}

            {isOwner && branches.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl border border-subtle bg-card-2 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setScopeMode("my_branch");
                      setBranchId("");
                    }}
                    className={cx(
                      "rounded-lg px-2.5 py-1.5 font-medium transition-colors",
                      scopeMode === "my_branch"
                        ? "bg-accent text-white"
                        : "text-secondary hover:text-primary",
                    )}
                  >
                    My Branch
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScopeMode("all");
                      setBranchId("");
                    }}
                    className={cx(
                      "rounded-lg px-2.5 py-1.5 font-medium transition-colors",
                      scopeMode === "all"
                        ? "bg-accent text-white"
                        : "text-secondary hover:text-primary",
                    )}
                  >
                    Overall (All)
                  </button>
                </div>

                <select
                  value={scopeMode === "branch" ? branchId : ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) {
                      setScopeMode("my_branch");
                      setBranchId("");
                    } else {
                      setScopeMode("branch");
                      setBranchId(val);
                    }
                  }}
                  aria-label="Choose specific branch"
                  style={{ colorScheme: isDark ? "dark" : "light" }}
                  className={cx(
                    inputBase,
                    inputState(false),
                    "h-9 w-auto min-w-[160px] px-3 text-xs",
                  )}
                >
                  <option value="">Choose Branch…</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                      {b.isMainBranch ? " (Main)" : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <Button
              variant="secondary"
              size="sm"
              onClick={loadDashboard}
              disabled={loading}
            >
              Refresh
            </Button>
          </div>
        }
      />

      {loading && !data ? (
        <DashboardCard className="flex items-center justify-center py-16">
          <div className="flex items-center gap-3 text-sm text-secondary">
            <Spinner size="md" />
            <span>Loading live dashboard…</span>
          </div>
        </DashboardCard>
      ) : error && !data ? (
        <DashboardCard className="flex items-center justify-between gap-4 p-5">
          <p className="text-sm text-error">{error}</p>
          <Button size="sm" variant="secondary" onClick={loadDashboard}>
            Retry
          </Button>
        </DashboardCard>
      ) : (
        <>
          {/* KPI Grid */}
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {(isOwner || isManager) && (
              <DashboardCard className="space-y-1.5 p-5">
                <p className="text-xs font-medium text-secondary">
                  Today&apos;s Revenue
                </p>
                <p className="text-2xl font-bold text-primary">
                  {formatCurrency(kpis.todayRevenue)}
                </p>
                <p className="text-xs text-secondary">
                  All-time paid: {formatCurrency(kpis.totalRevenue)}
                </p>
              </DashboardCard>
            )}

            <DashboardCard className="space-y-1.5 p-5">
              <p className="text-xs font-medium text-secondary">
                Today&apos;s Orders
              </p>
              <p className="text-2xl font-bold text-primary">
                {kpis.todayOrders ?? 0}
              </p>
              <p className="text-xs text-secondary">
                Active queue: <span className="font-semibold text-accent">{kpis.activeOrders ?? 0}</span>
              </p>
            </DashboardCard>

            <DashboardCard className="space-y-1.5 p-5">
              <p className="text-xs font-medium text-secondary">
                Pending Payment Verification
              </p>
              <p className="text-2xl font-bold text-primary">
                {kpis.pendingPayments ?? 0}
              </p>
              <Link
                to="/orders"
                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
              >
                Review in Orders
                <Icon name="arrowRight" className="size-3" />
              </Link>
            </DashboardCard>

            <DashboardCard className="space-y-1.5 p-5">
              <p className="text-xs font-medium text-secondary">
                Tables &amp; Operations
              </p>
              <p className="text-2xl font-bold text-primary">
                {kpis.occupiedTables ?? 0} / {kpis.totalTables ?? 0}
                <span className="ml-1.5 text-xs font-normal text-secondary">
                  occupied
                </span>
              </p>
              <p className="text-xs text-secondary">
                {kpis.availableMenuItems ?? 0} dishes · {kpis.activeStaff ?? 0} staff ·{" "}
                {kpis.totalCustomers ?? 0} customers
              </p>
            </DashboardCard>
          </section>

          {/* 7-Day Trend + Order Pipeline */}
          <section className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            {(isOwner || isManager) && (
              <DashboardCard className="flex flex-col justify-between p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-primary">
                      Last 7 Days Revenue &amp; Orders
                    </h2>
                    <p className="text-xs text-secondary">
                      Daily paid revenue across{" "}
                      {scopeMode === "all"
                        ? "all branches (overall)"
                        : activeBranch
                          ? activeBranch.name
                          : "your branch"}
                    </p>
                  </div>
                </div>

                <div className="flex h-44 items-end gap-2 pt-4">
                  {trend.map((day) => {
                    const pct = Math.max(
                      6,
                      Math.round(((day.revenue || 0) / maxTrendRevenue) * 100),
                    );
                    return (
                      <div
                        key={day.date}
                        title={`${day.date}: ${formatCurrency(day.revenue)} (${day.orders} orders)`}
                        className="flex flex-1 flex-col items-center gap-1.5"
                      >
                        <span className="text-[10px] font-medium text-secondary">
                          {day.orders > 0 ? day.orders : ""}
                        </span>
                        <div className="flex h-28 w-full items-end rounded-lg bg-card-2 p-1">
                          <div
                            className="w-full rounded-md bg-accent transition-all duration-300"
                            style={{ height: `${day.revenue > 0 ? pct : 6}%`, opacity: day.revenue > 0 ? 1 : 0.25 }}
                          />
                        </div>
                        <span className="text-[11px] font-medium text-secondary">
                          {day.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </DashboardCard>
            )}

            <DashboardCard className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-primary">
                    Live Order Pipeline
                  </h2>
                  <p className="text-xs text-secondary">
                    Real-time status breakdown
                  </p>
                </div>
                <Link
                  to="/orders"
                  className="text-xs font-medium text-accent hover:underline"
                >
                  Open Orders
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {[
                  { key: "placed", label: "Placed" },
                  { key: "preparing", label: "Preparing" },
                  { key: "ready", label: "Ready" },
                  { key: "served", label: "Served" },
                  { key: "completed", label: "Completed" },
                  { key: "cancelled", label: "Cancelled" },
                ].map((s) => (
                  <div
                    key={s.key}
                    className="rounded-xl border border-subtle bg-card-2 px-3 py-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-secondary">
                        {s.label}
                      </span>
                      <StatusBadge variant={ORDER_STATUS_TONE[s.key]}>
                        {counts[s.key] ?? 0}
                      </StatusBadge>
                    </div>
                  </div>
                ))}
              </div>
            </DashboardCard>
          </section>

          {/* Area Graph, Line Graph & Pie Chart */}
          {(isOwner || isManager) && (
            <section className="space-y-5">
              <div className="grid gap-5 lg:grid-cols-2">
                <RevenueAreaChart
                  trend={trend}
                  subtitle={
                    scopeMode === "all"
                      ? "Combined across all branches"
                      : activeBranch?.name || "Your branch"
                  }
                />
                <OrdersLineChart
                  trend={trend}
                  subtitle={
                    scopeMode === "all"
                      ? "Daily order count (all branches)"
                      : `Daily order count (${activeBranch?.name || "branch"})`
                  }
                />
              </div>
              <TopDishesPieChart
                topDishes={data?.topDishes ?? []}
                orderTypeSplit={data?.orderTypeSplit ?? []}
              />
            </section>
          )}

          {/* Recent Orders + Role-Filtered Quick Access */}
          <section className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <DashboardCard className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-primary">
                  Recent Orders
                </h2>
                <Link
                  to="/orders"
                  className="text-xs font-medium text-accent hover:underline"
                >
                  View all
                </Link>
              </div>
              {recentOrders.length === 0 ? (
                <p className="py-6 text-center text-xs text-secondary">
                  No orders yet.
                </p>
              ) : (
                <div className="divide-y divide-subtle/70">
                  {recentOrders.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-primary">
                          {o.orderNumber} ·{" "}
                          {o.orderType === "takeaway"
                            ? "Takeaway"
                            : o.orderType === "delivery"
                              ? "Delivery"
                              : `Table ${o.tableNumber}`}
                        </p>
                        <p className="truncate text-[11px] text-secondary">
                          {o.customerName || "Guest"} ·{" "}
                          {new Date(o.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge variant={ORDER_STATUS_TONE[o.status] ?? "neutral"}>
                          {o.status}
                        </StatusBadge>
                        <span className="font-bold text-primary">
                          {formatCurrency(o.totalAmount)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </DashboardCard>

            <DashboardCard className="p-5">
              <h2 className="mb-3 text-sm font-semibold text-primary">
                Quick Access
              </h2>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {quickLinks.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="group flex items-center gap-3 rounded-xl border border-subtle bg-card-2 p-3 transition-colors hover:border-accent/40 hover:bg-elevated"
                  >
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-subtle bg-card text-accent">
                      <Icon name={item.icon} className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-primary">
                        {item.label}
                      </p>
                      <p className="truncate text-[11px] text-secondary">
                        Open section
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </DashboardCard>
          </section>

          {/* Owner Multi-Branch Performance Table (below main sections so toggling doesn't shift layout) */}
          {isOwner && scopeMode === "all" && branches.length > 0 && (
            <DashboardCard padding="none" className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
                <div>
                  <h2 className="text-sm font-semibold text-primary">
                    Branches Overview ({branches.length})
                  </h2>
                  <p className="text-xs text-secondary">
                    Click a branch to inspect its live dashboard metrics.
                  </p>
                </div>
                <Link
                  to="/tables"
                  className="text-xs font-medium text-accent hover:underline"
                >
                  Manage Branches
                </Link>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-subtle bg-card-2/60 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      <th className="px-5 py-3">Branch</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Tables / Menu / Staff</th>
                      <th className="px-4 py-3">Active Queue</th>
                      <th className="px-4 py-3">Today&apos;s Orders</th>
                      <th className="px-4 py-3">Today&apos;s Revenue</th>
                      <th className="px-5 py-3 text-right">Focus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-subtle/70">
                    {branches.map((b) => (
                      <tr key={b.id} className="hover:bg-card-2/40">
                        <td className="px-5 py-3.5 font-semibold text-primary">
                          {b.name}
                          {b.isMainBranch && (
                            <span className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent">
                              Main
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge
                            variant={b.status === "active" ? "success" : "warning"}
                            dot
                          >
                            {b.status}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3.5 text-secondary">
                          {b.tableCount} tables · {b.menuItemCount} dishes · {b.staffCount} staff
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-accent">
                          {b.activeOrders}
                        </td>
                        <td className="px-4 py-3.5 text-primary">{b.todayOrders}</td>
                        <td className="px-4 py-3.5 font-semibold text-primary">
                          {formatCurrency(b.todayRevenue)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setScopeMode("branch");
                              setBranchId(b.id);
                            }}
                          >
                            View Branch
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </DashboardCard>
          )}
        </>
      )}
    </div>
  );
}
