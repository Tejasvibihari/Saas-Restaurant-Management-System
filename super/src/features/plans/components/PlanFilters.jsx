import { useId } from "react";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Pressable from "../../../components/ui/Pressable";
import Segmented from "../../../components/ui/Segmented";
import useTheme from "../../../hooks/useTheme";
import cx from "../../../lib/cx";

const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

const VISIBILITY_OPTIONS = [
  { value: "all", label: "All" },
  { value: "public", label: "Public" },
  { value: "private", label: "Private" },
];

const CYCLE_OPTIONS = [
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
];

/** Search + status / visibility filters + billing preview cycle toggle. */
export default function PlanFilters({ filters, onChange, cycle, onCycleChange, disabled = false }) {
  const searchId = useId();
  const { isDark } = useTheme();
  const set = (patch) => onChange({ ...filters, ...patch });

  return (
    <div className="mb-6 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto] lg:items-center">
      <div className="relative">
        <label htmlFor={searchId} className="sr-only">
          Search plans
        </label>
        <Icon
          name="search"
          className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary"
        />
        <input
          id={searchId}
          type="search"
          value={filters.search}
          disabled={disabled}
          placeholder="Search by plan name, slug, or feature"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => set({ search: e.target.value })}
          style={{ colorScheme: isDark ? "dark" : "light" }}
          className={cx(
            inputBase,
            inputState(false),
            "h-11 pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden",
          )}
        />
        {filters.search && (
          <Pressable
            aria-label="Clear search"
            onClick={() => set({ search: "" })}
            burst={{ opacity: 0.5 }}
            className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-secondary hover:bg-elevated hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Icon name="close" className="size-3.5" />
          </Pressable>
        )}
      </div>

      <Segmented
        label="Plan status"
        value={filters.status}
        disabled={disabled}
        options={STATUS_OPTIONS}
        onChange={(status) => set({ status })}
      />

      <Segmented
        label="Plan visibility"
        value={filters.visibility}
        disabled={disabled}
        options={VISIBILITY_OPTIONS}
        onChange={(visibility) => set({ visibility })}
      />

      <Segmented
        label="Billing cycle preview"
        value={cycle}
        disabled={disabled}
        options={CYCLE_OPTIONS}
        onChange={onCycleChange}
      />
    </div>
  );
}
