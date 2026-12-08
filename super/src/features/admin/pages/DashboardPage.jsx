import { Link } from "react-router-dom";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import NoticeCard from "../../../components/ui/NoticeCard";
import PageHeader from "../../../components/ui/PageHeader";
import Segmented from "../../../components/ui/Segmented";
import StatusBadge from "../../../components/ui/StatusBadge";
import { NAV_ITEMS } from "../../../config/navigation";
import {
  DashboardSkeleton,
  EmptyRow,
  KpiTile,
  SectionCard,
  SubscriptionBreakdown,
  TrendChart,
} from "../components/DashboardWidgets";
import { formatCurrency, formatNumber, formatRelative } from "../dashboardFormat";
import useDashboard from "../hooks/useDashboard";

const RANGE_OPTIONS = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

const QUICK_LINKS = NAV_ITEMS.filter(
  (item) => item.to !== "/dashboard" && item.to !== "/settings",
);

const SUB_STATUS_BADGE = {
  active: { variant: "success", label: "Active" },
  trial: { variant: "accent", label: "Trial" },
  past_due: { variant: "warning", label: "Past due" },
  cancelled: { variant: "error", label: "Cancelled" },
  none: { variant: "neutral", label: "No plan" },
};

const SEVERITY_VARIANT = { info: "neutral", warning: "warning", critical: "error" };

function ViewAll({ to }) {
  return (
    <Link
      to={to}
      className="flex shrink-0 items-center gap-1 text-[13px] font-medium text-secondary transition-colors hover:text-primary"
    >
      View all
      <Icon name="arrowRight" className="size-3.5" />
    </Link>
  );
}

function daysUntil(value) {
  const diff = new Date(value).getTime() - Date.now();
  const days = Math.ceil(diff / (24 * 60 * 60 * 1000));
  if (days <= 0) return "today";
  return days === 1 ? "in 1 day" : `in ${days} days`;
}

/** Super admin home: platform health, revenue, growth and what needs attention. */
export default function DashboardPage() {
  const { days, setDays, data, status, refreshing, error, reload } = useDashboard(30);

  const header = (
    <PageHeader
      title="Dashboard"
      description="Platform health, revenue and growth across every restaurant."
      actions={
        <>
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
        </>
      }
    />
  );

  if (status === "loading") {
    return (
      <>
        {header}
        <DashboardSkeleton />
      </>
    );
  }

  if (status === "error" || !data) {
    return (
      <>
        {header}
        <NoticeCard
          tone="error"
          icon="alert"
          title="Couldn't load the dashboard"
          message={error}
          actionLabel="Try again"
          actionIcon="refresh"
          onAction={reload}
        />
      </>
    );
  }

  const { kpis, support } = data;
  const rangeLabel = `last ${data.range.days} days`;
  const attentionCount =
    support.awaitingReply + data.trialsEndingSoon.length + (data.subscriptions.past_due ?? 0);

  return (
    <>
      {header}

      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-error/30 bg-error/10 px-4 py-2.5 text-[13px] text-error">
          {error} Showing the last loaded data.
        </p>
      )}

      <div className="space-y-4 sm:space-y-6">
        {/* KPIs */}
        <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-4">
          <KpiTile
            icon="restaurants"
            label="Restaurants"
            value={formatNumber(kpis.tenants.total)}
            hint={`${formatNumber(kpis.tenants.onboarded)} onboarded · ${formatNumber(kpis.branches)} branches`}
          />
          <KpiTile
            icon="subscriptions"
            label="Monthly recurring revenue"
            tone="success"
            value={formatCurrency(kpis.mrr)}
            hint={`${formatNumber(kpis.payingSubscribers)} paying · ARR ${formatCurrency(kpis.arr, { compact: true })}`}
          />
          <KpiTile
            icon="payments"
            label={`GMV, ${rangeLabel}`}
            value={formatCurrency(kpis.gmv.current, { compact: true })}
            change={kpis.gmv.change}
          />
          <KpiTile
            icon="users"
            label={`New signups, ${rangeLabel}`}
            tone="warning"
            value={formatNumber(kpis.signups.current)}
            change={kpis.signups.change}
          />
        </section>

        {/* Trend + subscriptions */}
        <section className="grid gap-4 sm:gap-6 xl:grid-cols-3">
          <TrendChart trend={data.trend} className="xl:col-span-2" />
          <SubscriptionBreakdown
            subscriptions={data.subscriptions}
            planDistribution={data.planDistribution}
          />
        </section>

        {/* Health strip */}
        <section aria-label="Account health" className="grid gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-4">
          <KpiTile
            icon="check"
            label="Active accounts"
            tone="success"
            value={formatNumber(kpis.tenants.active)}
            hint={`${formatNumber(kpis.tenants.pending)} pending`}
          />
          <KpiTile
            icon="lock"
            label="Suspended accounts"
            tone="error"
            value={formatNumber(kpis.tenants.suspended)}
            hint="Blocked from signing in"
          />
          <KpiTile
            icon="gauge"
            label={`Paid orders, ${rangeLabel}`}
            value={formatNumber(kpis.orders.current)}
            change={kpis.orders.change}
          />
          <KpiTile
            icon="support"
            label="Open support threads"
            tone="warning"
            value={formatNumber(support.open)}
            hint={`${formatNumber(support.unread)} unread messages`}
          />
        </section>

        {/* Lists */}
        <section className="grid gap-4 sm:gap-6 xl:grid-cols-3">
          <SectionCard
            className="xl:col-span-2"
            title="Top restaurants"
            description={`By paid order value, ${rangeLabel}`}
            action={<ViewAll to="/restaurants" />}
          >
            {data.topRestaurants.length === 0 ? (
              <EmptyRow>No paid orders in this period yet.</EmptyRow>
            ) : (
              <div className="-mx-2 overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-[13px]">
                  <thead>
                    <tr className="text-[12px] text-secondary">
                      <th className="px-2 pb-2 font-medium">#</th>
                      <th className="px-2 pb-2 font-medium">Restaurant</th>
                      <th className="px-2 pb-2 font-medium">Plan</th>
                      <th className="px-2 pb-2 text-right font-medium">Orders</th>
                      <th className="px-2 pb-2 text-right font-medium">GMV</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.topRestaurants.map((r, i) => (
                      <tr key={r.id} className="border-t border-subtle">
                        <td className="px-2 py-2.5 text-secondary tabular-nums">{i + 1}</td>
                        <td className="px-2 py-2.5">
                          <Link to={`/restaurants/${r.id}`} className="font-medium text-primary hover:underline">
                            {r.name}
                          </Link>
                          <p className="text-[12px] text-secondary">
                            {[r.owner, r.city].filter(Boolean).join(" · ")}
                          </p>
                        </td>
                        <td className="px-2 py-2.5 text-secondary">{r.plan || "—"}</td>
                        <td className="px-2 py-2.5 text-right text-primary tabular-nums">
                          {formatNumber(r.orders)}
                        </td>
                        <td className="px-2 py-2.5 text-right font-medium text-primary tabular-nums">
                          {formatCurrency(r.gmv)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="Needs attention"
            description={
              attentionCount ? `${attentionCount} item${attentionCount === 1 ? "" : "s"} to look at` : "All clear"
            }
          >
            <ul className="space-y-2">
              <li>
                <Link
                  to="/support"
                  className="flex items-center justify-between gap-3 rounded-xl border border-subtle bg-card-2 px-3 py-2.5 transition-colors hover:bg-elevated"
                >
                  <span className="flex items-center gap-2.5 text-[13px] text-primary">
                    <Icon name="support" className="size-4 text-warning" />
                    Threads awaiting reply
                  </span>
                  <span className="font-semibold text-primary tabular-nums">{support.awaitingReply}</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/subscriptions"
                  className="flex items-center justify-between gap-3 rounded-xl border border-subtle bg-card-2 px-3 py-2.5 transition-colors hover:bg-elevated"
                >
                  <span className="flex items-center gap-2.5 text-[13px] text-primary">
                    <Icon name="alert" className="size-4 text-error" />
                    Past-due subscriptions
                  </span>
                  <span className="font-semibold text-primary tabular-nums">
                    {data.subscriptions.past_due ?? 0}
                  </span>
                </Link>
              </li>
            </ul>

            <h3 className="mb-2 mt-5 text-[12px] font-medium uppercase tracking-wide text-secondary">
              Trials ending in 7 days
            </h3>
            {data.trialsEndingSoon.length === 0 ? (
              <p className="text-[13px] text-secondary">No trials ending this week.</p>
            ) : (
              <ul className="space-y-2.5">
                {data.trialsEndingSoon.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 text-[13px]">
                    <div className="min-w-0">
                      <Link to={`/restaurants/${t.id}`} className="block truncate text-primary hover:underline">
                        {t.name}
                      </Link>
                      <p className="truncate text-[12px] text-secondary">{t.plan || "No plan"}</p>
                    </div>
                    <StatusBadge variant="warning">{daysUntil(t.trialEndsAt)}</StatusBadge>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </section>

        <section className="grid gap-4 sm:gap-6 xl:grid-cols-2">
          <SectionCard
            title="Recent signups"
            description="Newest restaurant owners on the platform"
            action={<ViewAll to="/users" />}
          >
            {data.recentSignups.length === 0 ? (
              <EmptyRow>No restaurants have signed up yet.</EmptyRow>
            ) : (
              <ul className="divide-y divide-subtle">
                {data.recentSignups.map((u) => {
                  const badge = SUB_STATUS_BADGE[u.subscriptionStatus] ?? SUB_STATUS_BADGE.none;
                  return (
                    <li key={u.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <Link
                          to={`/restaurants/${u.id}`}
                          className="block truncate text-[13px] font-medium text-primary hover:underline"
                        >
                          {u.restaurant || u.name || u.contact || "Unnamed restaurant"}
                        </Link>
                        <p className="truncate text-[12px] text-secondary">
                          {[u.name, u.contact, u.city].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {!u.onboarded && <StatusBadge variant="neutral">Onboarding</StatusBadge>}
                        <StatusBadge variant={badge.variant} dot>
                          {u.plan || badge.label}
                        </StatusBadge>
                        <span className="w-14 text-right text-[12px] text-secondary">
                          {formatRelative(u.createdAt)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>

          <SectionCard
            title="Recent admin activity"
            description="Latest actions from the audit log"
            action={<ViewAll to="/audit-logs" />}
          >
            {data.recentActivity.length === 0 ? (
              <EmptyRow>No activity recorded yet.</EmptyRow>
            ) : (
              <ul className="divide-y divide-subtle">
                {data.recentActivity.map((log) => (
                  <li key={log.id} className="flex items-start justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-[13px] text-primary">{log.summary}</p>
                      <p className="mt-0.5 truncate text-[12px] text-secondary">
                        {log.actorName} · {log.category}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {log.status === "failure" ? (
                        <StatusBadge variant="error">Failed</StatusBadge>
                      ) : (
                        log.severity !== "info" && (
                          <StatusBadge variant={SEVERITY_VARIANT[log.severity]}>{log.severity}</StatusBadge>
                        )
                      )}
                      <span className="w-14 text-right text-[12px] text-secondary">
                        {formatRelative(log.createdAt)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </section>

        {/* Quick access */}
        <section aria-label="Quick access">
          <h2 className="mb-3 text-sm font-semibold text-primary">Quick access</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
            {QUICK_LINKS.map((item) => (
              <li key={item.to}>
                <DashboardCard
                  as={Link}
                  to={item.to}
                  interactive
                  padding="sm"
                  className="group flex h-full items-center gap-3"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-subtle bg-card-2 text-accent">
                    <Icon name={item.icon} className="size-4" />
                  </span>
                  <span className="truncate text-[13px] font-medium text-primary">{item.label}</span>
                </DashboardCard>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
