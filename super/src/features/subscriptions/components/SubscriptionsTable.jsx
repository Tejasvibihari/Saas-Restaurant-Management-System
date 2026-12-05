import { useState } from "react";
import Avatar from "../../../components/ui/Avatar";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import StatusBadge from "../../../components/ui/StatusBadge";
import cx from "../../../lib/cx";

const SUB_VARIANT = {
  active: "success",
  trial: "accent",
  past_due: "warning",
  cancelled: "error",
  none: "neutral",
};

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getDaysLeft(sub) {
  const endRaw = sub?.trialEndsAt || sub?.currentPeriodEnd;
  if (!endRaw) return null;
  const end = new Date(endRaw);
  if (Number.isNaN(end.getTime())) return null;
  return Math.ceil((end.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

function SortHeader({ label, column, sortBy, sortOrder, onSort }) {
  const active = sortBy === column;
  return (
    <button
      type="button"
      onClick={() => onSort(column)}
      className={cx(
        "inline-flex items-center gap-1.5 text-left text-[11px] font-semibold uppercase tracking-wider transition-colors",
        active ? "text-accent" : "text-secondary hover:text-primary",
      )}
    >
      <span>{label}</span>
      <span aria-hidden="true" className="text-[10px] leading-none">
        {active ? (sortOrder === "asc" ? "▲" : "▼") : "⇅"}
      </span>
    </button>
  );
}

export default function SubscriptionsTable({
  users,
  featureMap,
  sortBy,
  sortOrder,
  updatingId,
  onSort,
  onEditSubscription,
}) {
  const [expandedRows, setExpandedRows] = useState({});

  const toggleExpand = (userId) => {
    setExpandedRows((prev) => ({ ...prev, [userId]: !prev[userId] }));
  };

  return (
    <DashboardCard padding="none" burst={false} className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] border-collapse text-left">
          <thead>
            <tr className="border-b border-subtle bg-card-2/60">
              <th className="px-5 py-3.5">
                <SortHeader
                  label="Restaurant / Admin"
                  column="name"
                  sortBy={sortBy}
                  sortOrder={sortOrder}
                  onSort={onSort}
                />
              </th>
              <th className="px-4 py-3.5">
                <SortHeader
                  label="Plan & Status"
                  column="subscriptionStatus"
                  sortBy={sortBy}
                  sortOrder={sortOrder}
                  onSort={onSort}
                />
              </th>
              <th className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                Timing & Days Left
              </th>
              <th className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                Features & Limits
              </th>
              <th className="px-5 py-3.5 text-right text-[11px] font-semibold uppercase tracking-wider text-secondary">
                Update
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-subtle/70">
            {users.map((user) => {
              const id = user.id ?? user._id;
              const sub = user.subscription ?? {};
              const subStatus = sub.status ?? "none";
              const isBusy = updatingId === id;
              const endDate = sub.trialEndsAt || sub.currentPeriodEnd;
              const daysLeft = getDaysLeft(sub);

              const rawFeatures = Array.isArray(sub.features) ? sub.features : [];
              const enabledFeatures = rawFeatures.filter((f) => f.enabled);
              const disabledFeatures = rawFeatures.filter((f) => !f.enabled);
              const isExpanded = Boolean(expandedRows[id]);
              const visibleEnabled = isExpanded
                ? enabledFeatures
                : enabledFeatures.slice(0, 6);
              const hasMore =
                enabledFeatures.length > 6 || disabledFeatures.length > 0;

              return (
                <tr
                  key={id}
                  className="align-top transition-colors hover:bg-card-2/40"
                >
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <Avatar src={user.avatar} name={user.name} size="md" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-primary">
                          {user.restaurantName || user.name}
                        </p>
                        <p className="truncate text-xs text-secondary">
                          {user.name} · {user.email}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="px-4 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        variant={SUB_VARIANT[subStatus] ?? "neutral"}
                        dot
                      >
                        {subStatus.replace("_", " ")}
                      </StatusBadge>
                      <span className="text-xs font-semibold text-primary">
                        {sub.planName || "No plan"}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] capitalize text-secondary">
                      Billing: {sub.billingCycle || "free"}
                    </p>
                  </td>

                  <td className="px-4 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {daysLeft !== null ? (
                        <StatusBadge
                          variant={
                            daysLeft <= 0
                              ? "error"
                              : daysLeft <= 7
                                ? "warning"
                                : "success"
                          }
                        >
                          {daysLeft > 0 ? `${daysLeft} days left` : "Expired"}
                        </StatusBadge>
                      ) : (
                        <StatusBadge variant="neutral">No expiry</StatusBadge>
                      )}
                    </div>
                    <div className="mt-1.5 space-y-0.5 text-[11px] text-secondary">
                      <p>Start: {formatDate(sub.currentPeriodStart)}</p>
                      <p>
                        {sub.trialEndsAt ? "Trial ends: " : "Ends: "}
                        {formatDate(endDate)}
                      </p>
                    </div>
                  </td>

                  <td className="max-w-md px-4 py-4">
                    <div className="mb-1.5 flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-primary">
                        {enabledFeatures.length} enabled
                      </span>
                      {disabledFeatures.length > 0 && (
                        <span className="text-[11px] text-secondary">
                          · {disabledFeatures.length} disabled
                        </span>
                      )}
                    </div>

                    {rawFeatures.length === 0 ? (
                      <p className="text-xs text-secondary">
                        No features assigned
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {visibleEnabled.map((f) => {
                          const meta =
                            featureMap.get(String(f.featureId)) ||
                            featureMap.get(f.key);
                          const label = meta?.name || f.key;
                          const unit = meta?.unit ? ` ${meta.unit}` : "";
                          return (
                            <span
                              key={f.key || f.featureId}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
                            >
                              <span>{label}</span>
                              {f.limit !== null &&
                                f.limit !== undefined &&
                                f.limit !== "" && (
                                  <span className="font-mono text-[10px] opacity-85">
                                    ({f.limit}
                                    {unit})
                                  </span>
                                )}
                            </span>
                          );
                        })}

                        {isExpanded &&
                          disabledFeatures.map((f) => {
                            const meta =
                              featureMap.get(String(f.featureId)) ||
                              featureMap.get(f.key);
                            const label = meta?.name || f.key;
                            return (
                              <span
                                key={`off-${f.key || f.featureId}`}
                                className="inline-flex items-center rounded-md border border-subtle bg-card-2 px-2 py-0.5 text-[11px] text-secondary line-through opacity-65"
                              >
                                {label}
                              </span>
                            );
                          })}

                        {hasMore && (
                          <button
                            type="button"
                            onClick={() => toggleExpand(id)}
                            className="rounded-md border border-subtle bg-card-2 px-2 py-0.5 text-[11px] font-medium text-accent hover:border-accent/40"
                          >
                            {isExpanded
                              ? "Show less"
                              : `+${
                                  enabledFeatures.length -
                                  visibleEnabled.length +
                                  disabledFeatures.length
                                } more`}
                          </button>
                        )}
                      </div>
                    )}
                  </td>

                  <td className="px-5 py-4 text-right">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => onEditSubscription(user)}
                      leftIcon={<Icon name="subscriptions" className="size-3.5" />}
                    >
                      Update Plan &amp; Timing
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </DashboardCard>
  );
}
