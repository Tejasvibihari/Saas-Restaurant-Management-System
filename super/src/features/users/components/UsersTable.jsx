import { Link } from "react-router-dom";
import Avatar from "../../../components/ui/Avatar";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import StatusBadge from "../../../components/ui/StatusBadge";
import cx from "../../../lib/cx";

const STATUS_VARIANT = {
  active: "success",
  pending: "warning",
  suspended: "error",
};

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

export default function UsersTable({
  users,
  sortBy,
  sortOrder,
  updatingId,
  onSort,
  onView,
  onToggleStatus,
}) {
  return (
    <DashboardCard padding="none" burst={false} className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-left">
          <thead>
            <tr className="border-b border-subtle bg-card-2/60">
              <th className="px-5 py-3.5">
                <SortHeader
                  label="Admin user"
                  column="name"
                  sortBy={sortBy}
                  sortOrder={sortOrder}
                  onSort={onSort}
                />
              </th>
              <th className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                Auth
              </th>
              <th className="px-4 py-3.5">
                <SortHeader
                  label="Subscription"
                  column="subscriptionStatus"
                  sortBy={sortBy}
                  sortOrder={sortOrder}
                  onSort={onSort}
                />
              </th>
              <th className="px-4 py-3.5">
                <SortHeader
                  label="Status"
                  column="status"
                  sortBy={sortBy}
                  sortOrder={sortOrder}
                  onSort={onSort}
                />
              </th>
              <th className="px-4 py-3.5">
                <SortHeader
                  label="Last login"
                  column="lastLoginAt"
                  sortBy={sortBy}
                  sortOrder={sortOrder}
                  onSort={onSort}
                />
              </th>
              <th className="px-4 py-3.5">
                <SortHeader
                  label="Joined"
                  column="createdAt"
                  sortBy={sortBy}
                  sortOrder={sortOrder}
                  onSort={onSort}
                />
              </th>
              <th className="px-5 py-3.5 text-right text-[11px] font-semibold uppercase tracking-wider text-secondary">
                Actions
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-subtle">
            {users.map((user) => {
              const displayName = user.name || user.email || user.phone || "Unnamed Admin";
              const contact = user.email || user.phone || "No contact";
              const providers = Array.isArray(user.authProviders)
                ? user.authProviders
                : [];
              const subStatus = user.subscription?.status || "none";
              const planName = user.subscription?.planName || "No plan";
              const isSuspended = user.status === "suspended";

              return (
                <tr
                  key={user.id}
                  className="transition-colors hover:bg-card-2/50"
                >
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <Avatar src={user.avatarUrl} name={displayName} size="md" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-primary">
                          {displayName}
                        </p>
                        <p className="truncate text-xs text-secondary">{contact}</p>
                      </div>
                    </div>
                  </td>

                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {providers.map((p) => (
                        <StatusBadge
                          key={p}
                          variant={p === "google" ? "accent" : "neutral"}
                        >
                          {p === "google" ? "Google" : "Email"}
                        </StatusBadge>
                      ))}
                      {(user.emailVerified || user.phoneVerified) && (
                        <StatusBadge variant="success" dot>
                          Verified
                        </StatusBadge>
                      )}
                    </div>
                  </td>

                  <td className="px-4 py-3.5">
                    <div className="flex flex-col items-start gap-1">
                      <span className="text-xs font-medium text-primary">
                        {planName}
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        <StatusBadge variant={SUB_VARIANT[subStatus] ?? "neutral"}>
                          {subStatus.replace("_", " ")}
                        </StatusBadge>
                        {(() => {
                          const endDate =
                            user.subscription?.trialEndsAt ||
                            user.subscription?.currentPeriodEnd;
                          if (!endDate) return null;
                          const daysLeft = Math.ceil(
                            (new Date(endDate).getTime() - Date.now()) / 86400000,
                          );
                          return (
                            <span className="rounded-full bg-card-2 px-2 py-0.5 text-[10px] font-semibold text-secondary">
                              {daysLeft > 0 ? `${daysLeft}d left` : "Expired"}
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                  </td>

                  <td className="px-4 py-3.5">
                    <StatusBadge
                      variant={STATUS_VARIANT[user.status] ?? "neutral"}
                      dot
                    >
                      {user.status}
                    </StatusBadge>
                  </td>

                  <td className="px-4 py-3.5 text-xs text-secondary">
                    {formatDate(user.lastLoginAt)}
                  </td>

                  <td className="px-4 py-3.5 text-xs text-secondary">
                    {formatDate(user.createdAt)}
                  </td>

                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-end gap-2">
                      <Link
                        to={`/restaurants/${user.id}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-secondary transition-colors hover:bg-card-2 hover:text-primary"
                      >
                        <Icon name="dashboard" className="size-3.5" />
                        Dashboard
                      </Link>
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<Icon name="eye" className="size-3.5" />}
                        onClick={() => onView(user)}
                      >
                        View
                      </Button>
                      <Button
                        variant={isSuspended ? "secondary" : "danger"}
                        size="sm"
                        loading={updatingId === user.id}
                        onClick={() => onToggleStatus(user)}
                      >
                        {isSuspended ? "Activate" : "Suspend"}
                      </Button>
                    </div>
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
