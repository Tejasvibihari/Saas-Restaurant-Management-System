import { useId } from "react";
import { Link } from "react-router-dom";
import Avatar from "../../../components/ui/Avatar";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import NoticeCard from "../../../components/ui/NoticeCard";
import PageHeader from "../../../components/ui/PageHeader";
import StatusBadge from "../../../components/ui/StatusBadge";
import useTheme from "../../../hooks/useTheme";
import cx from "../../../lib/cx";
import { formatRelative } from "../../admin/dashboardFormat";
import UserPagination from "../../users/components/UserPagination";
import useUsers from "../../users/hooks/useUsers";
import { ACCOUNT_STATUS_VARIANT, SUBSCRIPTION_STATUS, titleCase } from "../labels";

/** Every restaurant on the platform; each card opens that restaurant's dashboard. */
export default function RestaurantsPage() {
  const searchId = useId();
  const { isDark } = useTheme();
  const { query, users, pagination, status, error, reload, updateQuery } = useUsers();

  return (
    <>
      <PageHeader
        title="Restaurants"
        description={
          status === "ready"
            ? `${pagination.total} restaurant${pagination.total === 1 ? "" : "s"} on the platform. Open one to see its branches, staff, tables and orders.`
            : "Every restaurant (tenant) running on the platform."
        }
      />

      <div className="relative mb-5 max-w-xl">
        <label htmlFor={searchId} className="sr-only">Search restaurants</label>
        <Icon
          name="search"
          className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary"
        />
        <input
          id={searchId}
          type="search"
          value={query.search}
          placeholder="Search by restaurant, owner, email, phone or plan"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => updateQuery({ search: e.target.value })}
          style={{ colorScheme: isDark ? "dark" : "light" }}
          className={cx(inputBase, inputState(false), "h-11 pl-10 pr-4")}
        />
      </div>

      {status === "error" ? (
        <NoticeCard
          tone="error"
          icon="alert"
          title="Couldn't load restaurants"
          message={error}
          actionLabel="Try again"
          actionIcon="refresh"
          onAction={reload}
        />
      ) : status === "loading" ? (
        <ul className="grid gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-3" role="status" aria-label="Loading restaurants">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i}>
              <DashboardCard burst={false} className="h-40 animate-pulse" />
            </li>
          ))}
        </ul>
      ) : users.length === 0 ? (
        <NoticeCard
          icon="restaurants"
          title={query.search ? "No matching restaurants" : "No restaurants yet"}
          message={query.search ? "Try a different search." : "Restaurants appear here once owners sign up."}
        />
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-3">
            {users.map((user) => {
              const name = user.restaurant?.name || user.name || user.email || user.phone || "Unnamed restaurant";
              const subStatus = user.subscription?.status ?? "none";
              const sub = SUBSCRIPTION_STATUS[subStatus] ?? SUBSCRIPTION_STATUS.none;
              return (
                <li key={user.id}>
                  <DashboardCard
                    as={Link}
                    to={`/restaurants/${user.id}`}
                    interactive
                    className="group flex h-full flex-col gap-4"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar src={user.restaurant?.logoUrl || user.avatarUrl} name={name} />
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-semibold text-primary">{name}</h2>
                        <p className="truncate text-[13px] text-secondary">
                          {[user.name, user.restaurant?.city].filter(Boolean).join(" · ") ||
                            user.email ||
                            user.phone}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <StatusBadge variant={ACCOUNT_STATUS_VARIANT[user.status] ?? "neutral"} dot>
                        {titleCase(user.status)}
                      </StatusBadge>
                      <StatusBadge variant={sub.variant}>
                        {user.subscription?.planName ? `${user.subscription.planName} · ${sub.label}` : sub.label}
                      </StatusBadge>
                      {!user.onboarding?.isComplete && <StatusBadge variant="warning">Onboarding</StatusBadge>}
                    </div>
                    <div className="mt-auto flex items-center justify-between text-[12px] text-secondary">
                      <span>Joined {formatRelative(user.createdAt)}</span>
                      <span className="flex items-center gap-1 font-medium transition-colors group-hover:text-primary">
                        Open dashboard
                        <Icon name="arrowRight" className="size-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </DashboardCard>
                </li>
              );
            })}
          </ul>
          <UserPagination pagination={pagination} onPageChange={(page) => updateQuery({ page })} />
        </>
      )}
    </>
  );
}
