import { useId } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Pressable from "../../../components/ui/Pressable";
import Segmented from "../../../components/ui/Segmented";
import useTheme from "../../../hooks/useTheme";
import cx from "../../../lib/cx";

const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "pending", label: "Pending" },
  { value: "suspended", label: "Suspended" },
];

const PROVIDER_OPTIONS = [
  { value: "all", label: "All auth" },
  { value: "local", label: "Email" },
  { value: "google", label: "Google" },
];

const SUBSCRIPTION_OPTIONS = [
  { value: "all", label: "All plans" },
  { value: "active", label: "Active" },
  { value: "trial", label: "Trial" },
  { value: "none", label: "No plan" },
  { value: "past_due", label: "Past due" },
  { value: "cancelled", label: "Cancelled" },
];

const LIMIT_OPTIONS = [10, 20, 50];

export default function UserFilters({
  query,
  onChange,
  onReset,
  disabled = false,
}) {
  const searchId = useId();
  const subId = useId();
  const limitId = useId();
  const { isDark } = useTheme();

  const hasActiveFilters =
    Boolean(query.search) ||
    query.status !== "all" ||
    query.provider !== "all" ||
    query.subscriptionStatus !== "all";

  return (
    <div className="mb-5 flex flex-col gap-3">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-center">
        <div className="relative">
          <label htmlFor={searchId} className="sr-only">
            Search users
          </label>
          <Icon
            name="search"
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary"
          />
          <input
            id={searchId}
            type="search"
            value={query.search}
            disabled={disabled}
            placeholder="Search by name, email, phone, or plan"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => onChange({ search: e.target.value })}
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
              onClick={() => onChange({ search: "" })}
              burst={{ opacity: 0.5 }}
              className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-secondary hover:bg-elevated hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Icon name="close" className="size-3.5" />
            </Pressable>
          )}
        </div>

        <Segmented
          label="User status"
          value={query.status}
          disabled={disabled}
          options={STATUS_OPTIONS}
          onChange={(status) => onChange({ status })}
        />

        <Segmented
          label="Auth provider"
          value={query.provider}
          disabled={disabled}
          options={PROVIDER_OPTIONS}
          onChange={(provider) => onChange({ provider })}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <label htmlFor={subId} className="sr-only">
              Subscription status
            </label>
            <select
              id={subId}
              value={query.subscriptionStatus}
              disabled={disabled}
              onChange={(e) =>
                onChange({ subscriptionStatus: e.target.value })
              }
              style={{ colorScheme: isDark ? "dark" : "light" }}
              className={cx(
                inputBase,
                inputState(false),
                "h-9 cursor-pointer appearance-none pl-3.5 pr-9 text-xs font-medium",
              )}
            >
              {SUBSCRIPTION_OPTIONS.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                  className="bg-card text-primary"
                >
                  {opt.label}
                </option>
              ))}
            </select>
            <Icon
              name="chevronDown"
              className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-secondary"
            />
          </div>

          <div className="relative">
            <label htmlFor={limitId} className="sr-only">
              Rows per page
            </label>
            <select
              id={limitId}
              value={query.limit}
              disabled={disabled}
              onChange={(e) =>
                onChange({ limit: Number(e.target.value), page: 1 })
              }
              style={{ colorScheme: isDark ? "dark" : "light" }}
              className={cx(
                inputBase,
                inputState(false),
                "h-9 cursor-pointer appearance-none pl-3.5 pr-9 text-xs font-medium",
              )}
            >
              {LIMIT_OPTIONS.map((size) => (
                <option
                  key={size}
                  value={size}
                  className="bg-card text-primary"
                >
                  {size} / page
                </option>
              ))}
            </select>
            <Icon
              name="chevronDown"
              className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-secondary"
            />
          </div>
        </div>

        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={onReset}
          >
            Reset filters
          </Button>
        )}
      </div>
    </div>
  );
}
