import { inputBase, inputState } from "../../../components/ui/inputStyles";
import cx from "../../../lib/cx";

export const PERIODS = [
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 days" },
  { id: "month", label: "This month" },
  { id: "lastMonth", label: "Last month" },
  { id: "year", label: "This year" },
  { id: "custom", label: "Custom" },
];

function toInputDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function defaultCustomRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 13);
  return { from: toInputDate(from), to: toInputDate(to) };
}

/**
 * Turns a period choice into an exact { from, to, granularity, label } in the
 * viewer's local time. The server buckets in the same time zone (sent as `tz`).
 */
export function resolvePeriod(period, custom) {
  const now = new Date();
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  let from;
  let to = now;
  let granularity;
  let label;

  switch (period) {
    case "today":
      from = startOfDay(now);
      granularity = "hour";
      label = "Today";
      break;
    case "month":
      from = new Date(now.getFullYear(), now.getMonth(), 1);
      granularity = "day";
      label = now.toLocaleDateString([], { month: "long", year: "numeric" });
      break;
    case "lastMonth":
      from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      to = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, -1);
      granularity = "day";
      label = from.toLocaleDateString([], { month: "long", year: "numeric" });
      break;
    case "year":
      from = new Date(now.getFullYear(), 0, 1);
      granularity = "month";
      label = String(now.getFullYear());
      break;
    case "custom": {
      const f = custom?.from ? new Date(`${custom.from}T00:00:00`) : startOfDay(now);
      const t = custom?.to ? new Date(`${custom.to}T23:59:59.999`) : now;
      from = f <= t ? f : t;
      to = f <= t ? t : f;
      const days = (to - from) / 86_400_000;
      granularity = days <= 1.1 ? "hour" : days <= 62 ? "day" : "month";
      label = `${from.toLocaleDateString([], { day: "numeric", month: "short" })} – ${to.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}`;
      break;
    }
    case "7d":
    default:
      from = startOfDay(new Date(now.getTime() - 6 * 86_400_000));
      granularity = "day";
      label = "Last 7 days";
  }

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    granularity,
    label,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}

/** Period pills + date pickers for "Custom". */
export default function PeriodFilter({ value, onChange, custom, onCustomChange }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onChange(p.id)}
            aria-pressed={value === p.id}
            className={cx(
              "h-9 shrink-0 rounded-full border px-3.5 text-[13px] font-semibold transition-colors",
              value === p.id ? "border-accent bg-accent text-white" : "border-subtle bg-card-2 text-secondary hover:text-primary",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>
      {value === "custom" && (
        <div className="flex items-center gap-2">
          <input
            type="date"
            aria-label="From date"
            value={custom.from}
            max={custom.to}
            onChange={(e) => onCustomChange({ ...custom, from: e.target.value })}
            className={cx(inputBase, inputState(false), "h-9 w-auto px-2.5 text-xs")}
          />
          <span className="text-xs text-secondary">to</span>
          <input
            type="date"
            aria-label="To date"
            value={custom.to}
            min={custom.from}
            max={toInputDate(new Date())}
            onChange={(e) => onCustomChange({ ...custom, to: e.target.value })}
            className={cx(inputBase, inputState(false), "h-9 w-auto px-2.5 text-xs")}
          />
        </div>
      )}
    </div>
  );
}
