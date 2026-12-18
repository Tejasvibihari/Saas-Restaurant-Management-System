import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Avatar from "../../../components/ui/Avatar";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import NoticeCard from "../../../components/ui/NoticeCard";
import Segmented from "../../../components/ui/Segmented";
import StatusBadge from "../../../components/ui/StatusBadge";
import cx from "../../../lib/cx";
import {
  DashboardSkeleton,
  EmptyRow,
  KpiTile,
  SectionCard,
  TrendChart,
} from "../../admin/components/DashboardWidgets";
import { formatCurrency, formatNumber, formatRelative } from "../../admin/dashboardFormat";
import BranchCard from "../components/BranchCard";
import DeleteAccountModal from "../components/DeleteAccountModal";
import useToast from "../../../hooks/useToast";
import useRestaurantOverview from "../hooks/useRestaurantOverview";
import {
  ACCOUNT_STATUS_VARIANT,
  ORDER_STATUS,
  ORDER_TYPE_LABELS,
  PAYMENT_MODE_LABELS,
  PAYMENT_STATUS,
  STAFF_ROLE_LABELS,
  SUBSCRIPTION_STATUS,
  titleCase,
} from "../labels";

const RANGE_OPTIONS = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

const TREND_METRICS = [
  { value: "revenue", label: "Revenue", format: (v) => formatCurrency(v) },
  { value: "orders", label: "Orders", format: formatNumber },
];

const FOOD_DOT = { veg: "bg-success", non_veg: "bg-error", egg: "bg-warning" };

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** Horizontal bars for a small breakdown, e.g. orders by type. */
function MixList({ rows, total, emptyText }) {
  if (!rows.length || !total) return <EmptyRow>{emptyText}</EmptyRow>;
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.key}>
          <div className="mb-1 flex items-center justify-between gap-2 text-[13px]">
            <span className="truncate text-primary">{row.label}</span>
            <span className="shrink-0 text-secondary tabular-nums">
              {formatNumber(row.count)}
              {row.revenue !== undefined && ` · ${formatCurrency(row.revenue, { compact: true })}`}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-card-2">
            <span
              className={cx("block h-full rounded-full", row.bar ?? "bg-accent")}
              style={{ width: `${(row.count / total) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function InfoRow({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 text-[13px]">
      <dt className="text-secondary">{label}</dt>
      <dd className="min-w-0 text-right text-primary">{children}</dd>
    </div>
  );
}

/** Super admin view of one restaurant: every branch, staff, table and order number. */
export default function RestaurantOverviewPage() {
  const { id } = useParams();
  const { days, setDays, data, status, refreshing, error, reload } = useRestaurantOverview(id, 30);
  const navigate = useNavigate();
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);

  const controls = (
    <div className="flex flex-wrap items-center gap-3">
      <Segmented
        label="Date range"
        value={days}
        onChange={setDays}
        options={RANGE_OPTIONS}
        disabled={refreshing && status !== "ready"}
      />
      <Button
        variant="secondary"
        size="sm"
        onClick={reload}
        loading={refreshing && status === "ready"}
        leftIcon={<Icon name="refresh" className="size-4" />}
      >
        Refresh
      </Button>
    </div>
  );

  const backLink = (
    <Link
      to="/restaurants"
      className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-secondary transition-colors hover:text-primary"
    >
      <Icon name="arrowRight" className="size-4 rotate-180" />
      All restaurants
    </Link>
  );

  if (status === "loading") {
    return (
      <>
        {backLink}
        <div className="mb-6 h-16 animate-pulse rounded-card bg-card" />
        <DashboardSkeleton />
      </>
    );
  }

  if (status === "error" || !data) {
    return (
      <>
        {backLink}
        <NoticeCard
          tone="error"
          icon="alert"
          title="Couldn't load this restaurant"
          message={error}
          actionLabel="Try again"
          actionIcon="refresh"
          onAction={reload}
        />
      </>
    );
  }

  const { restaurant, totals, branches, mix } = data;
  const { owner, subscription } = restaurant;
  const rangeLabel = `last ${data.range.days}d`;
  const displayName = restaurant.name || owner.name || owner.email || owner.phone || "Unnamed restaurant";
  const sub = SUBSCRIPTION_STATUS[subscription.status] ?? SUBSCRIPTION_STATUS.none;
  const subEnd = subscription.status === "trial" ? subscription.trialEndsAt : subscription.currentPeriodEnd;

  const typeTotal = mix.orderType.reduce((a, r) => a + r.count, 0);
  const payTotal = mix.paymentMode.reduce((a, r) => a + r.count, 0);
  const statusRows = Object.entries(mix.status)
    .sort((a, b) => b[1] - a[1])
    .map(([key, count]) => ({
      key,
      count,
      label: ORDER_STATUS[key]?.label ?? titleCase(key),
      bar: key === "cancelled" ? "bg-error" : key === "completed" || key === "served" ? "bg-success" : "bg-accent",
    }));
  const statusTotal = statusRows.reduce((a, r) => a + r.count, 0);
  const branchRevenueTotal = branches.reduce((a, b) => a + b.orders.periodRevenue, 0);
  const branchOrderTotal = branches.reduce((a, b) => a + b.orders.period, 0);
  const roleText = Object.entries(totals.staffRoles)
    .sort((a, b) => b[1] - a[1])
    .map(([role, count]) => `${count} ${STAFF_ROLE_LABELS[role] ?? titleCase(role)}`)
    .join(" · ");

  return (
    <>
      {backLink}

      {/* Identity header */}
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 sm:mb-8">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar src={restaurant.logoUrl || owner.avatarUrl} name={displayName} size="lg" />
          <div className="min-w-0">
            <h1 className="truncate text-[26px] font-semibold leading-tight text-primary sm:text-[30px]">
              {displayName}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-secondary">
              <span>
                {[owner.name, owner.email || owner.phone, restaurant.city].filter(Boolean).join(" · ")}
              </span>
              <StatusBadge variant={ACCOUNT_STATUS_VARIANT[owner.status] ?? "neutral"} dot>
                {titleCase(owner.status)}
              </StatusBadge>
              <StatusBadge variant={sub.variant}>
                {subscription.planName ? `${subscription.planName} · ${sub.label}` : sub.label}
              </StatusBadge>
              {!restaurant.onboarding?.isComplete && (
                <StatusBadge variant="warning">
                  Onboarding: {titleCase(restaurant.onboarding?.currentStep ?? "account")}
                </StatusBadge>
              )}
            </div>
          </div>
        </div>
        {controls}
      </header>

      {/* Super admin actions */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Link
          to={`/restaurants/${id}/setup`}
          className="inline-flex h-9 items-center gap-2 rounded-full bg-primary px-4 text-[13px] font-semibold text-app transition-all hover:-translate-y-px hover:bg-primary/90"
        >
          <Icon name="features" className="size-4" /> Set up menu
        </Link>
        <Link
          to={`/restaurants/${id}/setup?tab=tables`}
          className="inline-flex h-9 items-center gap-2 rounded-full border border-subtle bg-card-2 px-4 text-[13px] font-semibold text-primary transition-all hover:-translate-y-px hover:bg-elevated"
        >
          <Icon name="dashboard" className="size-4" /> Set up tables
        </Link>
        <Link
          to={`/restaurants/${id}/setup?tab=settings`}
          className="inline-flex h-9 items-center gap-2 rounded-full border border-subtle bg-card-2 px-4 text-[13px] font-semibold text-primary transition-all hover:-translate-y-px hover:bg-elevated"
        >
          <Icon name="settings" className="size-4" /> Restaurant settings
        </Link>
        <Link
          to={`/qr-analytics?restaurant=${id}`}
          className="inline-flex h-9 items-center gap-2 rounded-full border border-subtle bg-card-2 px-4 text-[13px] font-semibold text-primary transition-all hover:-translate-y-px hover:bg-elevated"
        >
          <Icon name="qr" className="size-4" /> QR analytics
        </Link>
        <Button
          variant="danger"
          size="sm"
          className="ml-auto"
          leftIcon={<Icon name="trash" className="size-4" />}
          onClick={() => setDeleting(true)}
        >
          Delete account
        </Button>
      </div>

      {deleting && (
        <DeleteAccountModal
          admin={{ id, name: owner.name, email: owner.email, phone: owner.phone, restaurantName: restaurant.name }}
          onClose={() => setDeleting(false)}
          onDeleted={() => {
            toast.success(`${displayName} and all its data were permanently deleted.`);
            navigate("/restaurants", { replace: true });
          }}
        />
      )}

      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-error/30 bg-error/10 px-4 py-2.5 text-[13px] text-error">
          {error} Showing the last loaded data.
        </p>
      )}

      <div className="space-y-4 sm:space-y-6">
        {/* KPIs */}
        <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-4">
          <KpiTile
            icon="payments"
            label={`Revenue, ${rangeLabel}`}
            tone="success"
            value={formatCurrency(totals.revenue.current)}
            change={totals.revenue.change}
          />
          <KpiTile
            icon="gauge"
            label={`Orders, ${rangeLabel}`}
            value={formatNumber(totals.orders.current)}
            change={totals.orders.change}
          />
          <KpiTile
            icon="subscriptions"
            label="Avg order value"
            value={formatCurrency(totals.avgOrderValue)}
            hint={`${formatCurrency(totals.discounts)} discounts · ${totals.cancelledOrders} cancelled`}
          />
          <KpiTile
            icon="bell"
            label="Live orders"
            tone="warning"
            value={formatNumber(totals.openOrders)}
            hint={`${totals.unpaidOrders} unpaid in period`}
          />
          <KpiTile
            icon="restaurants"
            label="Branches"
            value={formatNumber(totals.branches)}
            hint={`${totals.activeBranches} active · ${totals.managers} manager${totals.managers === 1 ? "" : "s"}`}
          />
          <KpiTile
            icon="users"
            label="Staff"
            value={formatNumber(totals.staff)}
            hint={roleText || "No staff yet"}
          />
          <KpiTile
            icon="dashboard"
            label="Tables"
            value={formatNumber(totals.tables)}
            hint={`${formatNumber(totals.seats)} seats · ${totals.tableStatus.occupied ?? 0} occupied`}
          />
          <KpiTile
            icon="features"
            label="Menu items"
            value={formatNumber(totals.menuItems)}
            hint={`${totals.categories} categories · ${totals.lowStockItems} low-stock ingredients`}
            tone={totals.lowStockItems ? "error" : "accent"}
          />
        </section>

        {/* Trend + branch comparison */}
        <section className="grid gap-4 sm:gap-6 xl:grid-cols-3">
          <TrendChart
            trend={data.trend}
            metrics={TREND_METRICS}
            title="Sales trend"
            className="xl:col-span-2"
          />
          <SectionCard title="Branch comparison" description={`Share of revenue and orders, ${rangeLabel}`}>
            {branches.length === 0 ? (
              <EmptyRow>No branches yet.</EmptyRow>
            ) : (
              <ul className="space-y-4">
                {branches.map((b) => (
                  <li key={b.id}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-[13px]">
                      <span className="truncate font-medium text-primary">{b.name}</span>
                      <span className="shrink-0 text-secondary tabular-nums">
                        {formatCurrency(b.orders.periodRevenue)} · {formatNumber(b.orders.period)} orders
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-card-2">
                      <span
                        className="block h-full rounded-full bg-success"
                        style={{ width: `${branchRevenueTotal ? (b.orders.periodRevenue / branchRevenueTotal) * 100 : 0}%` }}
                      />
                    </div>
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-card-2">
                      <span
                        className="block h-full rounded-full bg-accent"
                        style={{ width: `${branchOrderTotal ? (b.orders.period / branchOrderTotal) * 100 : 0}%` }}
                      />
                    </div>
                  </li>
                ))}
                <li className="flex gap-4 pt-1 text-[11px] text-secondary">
                  <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-success" /> Revenue</span>
                  <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-accent" /> Orders</span>
                </li>
              </ul>
            )}
          </SectionCard>
        </section>

        {/* Branches */}
        <section aria-label="Branches">
          <h2 className="mb-3 text-sm font-semibold text-primary">
            Branches <span className="font-normal text-secondary">({branches.length})</span>
          </h2>
          {branches.length === 0 ? (
            <NoticeCard icon="restaurants" title="No branches yet" message="This restaurant hasn't finished setting up a branch." />
          ) : (
            <div className="grid gap-4 sm:gap-6 2xl:grid-cols-2">
              {branches.map((b) => (
                <BranchCard key={b.id} branch={b} rangeLabel={rangeLabel} />
              ))}
            </div>
          )}
        </section>

        {/* Mixes */}
        <section className="grid gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-4">
          <SectionCard title="Order types" description={rangeLabel}>
            <MixList
              total={typeTotal}
              emptyText="No orders yet."
              rows={mix.orderType.map((r) => ({ ...r, label: ORDER_TYPE_LABELS[r.key] ?? titleCase(r.key) }))}
            />
          </SectionCard>
          <SectionCard title="Payment methods" description={rangeLabel}>
            <MixList
              total={payTotal}
              emptyText="No payments yet."
              rows={mix.paymentMode.map((r) => ({
                ...r,
                label: PAYMENT_MODE_LABELS[r.key] ?? titleCase(r.key),
                bar: "bg-success",
              }))}
            />
          </SectionCard>
          <SectionCard title="Order status" description={rangeLabel}>
            <MixList total={statusTotal} emptyText="No orders yet." rows={statusRows} />
          </SectionCard>
          <SectionCard title="Customers" description={`With a phone number, ${rangeLabel}`}>
            <dl className="divide-y divide-subtle">
              <InfoRow label="Unique customers">{formatNumber(totals.customers.unique)}</InfoRow>
              <InfoRow label="Repeat customers">{formatNumber(totals.customers.repeat)}</InfoRow>
              <InfoRow label="All-time orders">{formatNumber(totals.allTimeOrders)}</InfoRow>
              <InfoRow label="All-time revenue">{formatCurrency(totals.allTimeRevenue)}</InfoRow>
              <InfoRow label="Active coupons">{formatNumber(totals.activeCoupons)}</InfoRow>
            </dl>
          </SectionCard>
        </section>

        {/* Top items + recent orders */}
        <section className="grid gap-4 sm:gap-6 xl:grid-cols-3">
          <SectionCard title="Best-selling dishes" description={`By quantity, ${rangeLabel}`}>
            {data.topItems.length === 0 ? (
              <EmptyRow>No dishes sold in this period.</EmptyRow>
            ) : (
              <ol className="divide-y divide-subtle">
                {data.topItems.map((item, i) => (
                  <li key={item.name} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="w-4 text-secondary tabular-nums">{i + 1}</span>
                      <span className={cx("size-2 shrink-0 rounded-full", FOOD_DOT[item.foodType] ?? "bg-secondary")} />
                      <span className="truncate text-primary">{item.name}</span>
                    </span>
                    <span className="shrink-0 text-secondary tabular-nums">
                      {item.quantity} sold · {formatCurrency(item.revenue)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </SectionCard>

          <SectionCard className="xl:col-span-2" title="Recent orders" description="Latest 10 across all branches">
            {data.recentOrders.length === 0 ? (
              <EmptyRow>No orders yet.</EmptyRow>
            ) : (
              <div className="-mx-2 overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-[13px]">
                  <thead>
                    <tr className="text-[12px] text-secondary">
                      <th className="px-2 pb-2 font-medium">Order</th>
                      <th className="px-2 pb-2 font-medium">Branch</th>
                      <th className="px-2 pb-2 font-medium">Type</th>
                      <th className="px-2 pb-2 font-medium">Status</th>
                      <th className="px-2 pb-2 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentOrders.map((o) => {
                      const st = ORDER_STATUS[o.status] ?? { label: titleCase(o.status), variant: "neutral" };
                      const pay = PAYMENT_STATUS[o.paymentStatus] ?? { label: titleCase(o.paymentStatus), variant: "neutral" };
                      return (
                        <tr key={o.id} className="border-t border-subtle">
                          <td className="px-2 py-2.5">
                            <p className="font-medium text-primary">#{o.orderNumber}</p>
                            <p className="text-[12px] text-secondary">
                              {[o.customerName, formatRelative(o.createdAt)].filter(Boolean).join(" · ")}
                            </p>
                          </td>
                          <td className="px-2 py-2.5 text-secondary">{o.branch || "—"}</td>
                          <td className="px-2 py-2.5 text-secondary">
                            {ORDER_TYPE_LABELS[o.orderType] ?? titleCase(o.orderType)}
                            {o.orderType === "dine_in" && o.tableNumber ? ` · T${o.tableNumber}` : ""}
                          </td>
                          <td className="px-2 py-2.5">
                            <div className="flex flex-wrap gap-1">
                              <StatusBadge variant={st.variant}>{st.label}</StatusBadge>
                              <StatusBadge variant={pay.variant}>{pay.label}</StatusBadge>
                            </div>
                          </td>
                          <td className="px-2 py-2.5 text-right font-medium text-primary tabular-nums">
                            {formatCurrency(o.totalAmount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </section>

        {/* Account + subscription */}
        <section className="grid gap-4 sm:gap-6 xl:grid-cols-2">
          <SectionCard title="Owner account">
            <dl className="divide-y divide-subtle">
              <InfoRow label="Name">{owner.name || "—"}</InfoRow>
              <InfoRow label="Email">
                {owner.email || "—"} {owner.email && owner.emailVerified && <StatusBadge variant="success">Verified</StatusBadge>}
              </InfoRow>
              <InfoRow label="Phone">
                {owner.phone || "—"} {owner.phone && owner.phoneVerified && <StatusBadge variant="success">Verified</StatusBadge>}
              </InfoRow>
              <InfoRow label="Sign-in">{(owner.authProviders ?? []).map(titleCase).join(", ") || "—"}</InfoRow>
              <InfoRow label="Business">
                {[restaurant.category, restaurant.cuisine, restaurant.country].filter(Boolean).join(" · ") || "—"}
              </InfoRow>
              <InfoRow label="Joined">{formatDate(owner.createdAt)}</InfoRow>
              <InfoRow label="Last login">{owner.lastLoginAt ? formatRelative(owner.lastLoginAt) : "Never"}</InfoRow>
            </dl>
          </SectionCard>

          <SectionCard
            title="Subscription"
            action={
              <Link to="/subscriptions" className="text-[13px] font-medium text-secondary hover:text-primary">
                Manage
              </Link>
            }
          >
            <dl className="divide-y divide-subtle">
              <InfoRow label="Plan">{subscription.planName || "No plan"}</InfoRow>
              <InfoRow label="Status"><StatusBadge variant={sub.variant}>{sub.label}</StatusBadge></InfoRow>
              <InfoRow label="Billing">{titleCase(subscription.billingCycle)}</InfoRow>
              <InfoRow label={subscription.status === "trial" ? "Trial ends" : "Renews"}>{formatDate(subEnd)}</InfoRow>
            </dl>
            {subscription.features.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {subscription.features.map((f) => (
                  <StatusBadge key={f.key} variant={f.enabled ? "accent" : "neutral"} title={f.key}>
                    {f.name}
                    {f.valueType === "limit" && f.enabled ? `: ${f.limit ?? "∞"}` : ""}
                    {!f.enabled ? " (off)" : ""}
                  </StatusBadge>
                ))}
              </div>
            )}
          </SectionCard>
        </section>
      </div>
    </>
  );
}
