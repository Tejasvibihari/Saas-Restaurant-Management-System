import { useEffect, useId, useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import NoticeCard from "../../../components/ui/NoticeCard";
import PageHeader from "../../../components/ui/PageHeader";
import Pressable from "../../../components/ui/Pressable";
import Spinner from "../../../components/ui/Spinner";
import useTheme from "../../../hooks/useTheme";
import axiosClient from "../../../lib/axiosClient";
import cx from "../../../lib/cx";
import UserPagination from "../../users/components/UserPagination";
import UserSubscriptionModal from "../../users/components/UserSubscriptionModal";
import useUsers from "../../users/hooks/useUsers";
import SubscriptionsTable from "../components/SubscriptionsTable";

const SUB_STATUS_OPTIONS = [
  { value: "all", label: "All subscriptions" },
  { value: "trial", label: "Trial" },
  { value: "active", label: "Active" },
  { value: "past_due", label: "Past due" },
  { value: "cancelled", label: "Cancelled" },
  { value: "none", label: "No plan" },
];

export default function SubscriptionsPage() {
  const searchId = useId();
  const { isDark } = useTheme();
  const {
    query,
    users,
    pagination,
    status,
    error,
    updatingId,
    reload,
    updateQuery,
    toggleSort,
    resetFilters,
    updateUserSubscription,
  } = useUsers();

  const [subUser, setSubUser] = useState(null);
  const [featureCatalog, setFeatureCatalog] = useState([]);

  useEffect(() => {
    let cancelled = false;
    axiosClient
      .get("/api/v1/super-admin/features")
      .then(({ data }) => {
        if (!cancelled) {
          setFeatureCatalog(Array.isArray(data?.features) ? data.features : []);
        }
      })
      .catch(() => {
        // Fallback to raw feature keys if catalog fails to load
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const featureMap = useMemo(() => {
    const map = new Map();
    for (const feat of featureCatalog) {
      if (feat._id) map.set(String(feat._id), feat);
      if (feat.id) map.set(String(feat.id), feat);
      if (feat.key) map.set(feat.key, feat);
    }
    return map;
  }, [featureCatalog]);

  const hasFilters = Boolean(
    query.search || query.subscriptionStatus !== "all",
  );

  const countText =
    status === "ready"
      ? `${pagination.total} ${pagination.total === 1 ? "subscription" : "subscriptions"} across registered restaurants`
      : "Inspect plans, enabled features, and timing, and update plan or duration.";

  return (
    <>
      <PageHeader
        title="Subscriptions"
        description={countText}
        actions={
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Icon name="subscriptions" className="size-4" />}
            onClick={reload}
            disabled={status === "loading"}
          >
            Refresh
          </Button>
        }
      />

      {/* Search & subscription status filter matching UserFilters */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <label htmlFor={searchId} className="sr-only">
            Search subscriptions
          </label>
          <Icon
            name="search"
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary"
          />
          <input
            id={searchId}
            type="search"
            value={query.search}
            disabled={status === "loading"}
            onChange={(e) => updateQuery({ search: e.target.value })}
            placeholder="Search by restaurant, admin name, email, or plan"
            autoComplete="off"
            spellCheck={false}
            style={{ colorScheme: isDark ? "dark" : "light" }}
            className={cx(
              inputBase,
              inputState(false),
              "h-11 pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden",
            )}
          />
          {query.search && (
            <Pressable
              aria-label="Clear search"
              onClick={() => updateQuery({ search: "" })}
              burst={{ opacity: 0.5 }}
              className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-secondary hover:bg-elevated hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Icon name="close" className="size-3.5" />
            </Pressable>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={query.subscriptionStatus}
            disabled={status === "loading"}
            onChange={(e) =>
              updateQuery({ subscriptionStatus: e.target.value })
            }
            aria-label="Filter by subscription status"
            style={{ colorScheme: isDark ? "dark" : "light" }}
            className={cx(
              inputBase,
              inputState(false),
              "h-11 w-auto min-w-[170px] px-3.5 text-sm",
            )}
          >
            {SUB_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              Clear
            </Button>
          )}
        </div>
      </div>

      {status === "loading" && (
        <DashboardCard className="flex items-center justify-center py-16">
          <div className="flex items-center gap-3 text-sm text-secondary">
            <Spinner size="md" />
            <span>Loading subscriptions…</span>
          </div>
        </DashboardCard>
      )}

      {status === "error" && (
        <NoticeCard
          tone="error"
          title="Couldn't load subscriptions"
          message={error || "Please try again."}
          actionLabel="Try again"
          onAction={reload}
        />
      )}

      {status === "ready" && users.length === 0 && (
        <NoticeCard
          icon="subscriptions"
          title={
            hasFilters ? "No matching subscriptions" : "No subscriptions yet"
          }
          message={
            hasFilters
              ? "Try adjusting your search or subscription status filter."
              : "Restaurant admin subscriptions will appear here once admins sign up."
          }
          actionLabel={hasFilters ? "Clear filters" : undefined}
          onAction={hasFilters ? resetFilters : undefined}
        />
      )}

      {status === "ready" && users.length > 0 && (
        <>
          <SubscriptionsTable
            users={users}
            featureMap={featureMap}
            sortBy={query.sortBy}
            sortOrder={query.sortOrder}
            updatingId={updatingId}
            onSort={toggleSort}
            onEditSubscription={setSubUser}
          />
          <UserPagination
            pagination={pagination}
            onPageChange={(page) => updateQuery({ page })}
            disabled={status === "loading"}
          />
        </>
      )}

      {subUser && (
        <UserSubscriptionModal
          open={Boolean(subUser)}
          user={subUser}
          onClose={() => setSubUser(null)}
          onSave={async (id, payload) => {
            const updated = await updateUserSubscription(id, payload);
            if (updated) setSubUser(null);
            return updated;
          }}
        />
      )}
    </>
  );
}
