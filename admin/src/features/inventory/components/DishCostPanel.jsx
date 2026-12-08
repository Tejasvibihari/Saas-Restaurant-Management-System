import { useEffect, useMemo, useState } from "react";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import cx from "../../../lib/cx";
import inventoryApi from "../api/inventoryApi";
import { formatCurrency, formatQty, unitLabel } from "../inventoryConfig";
import { EmptyState, Notice, TextInput } from "./InventoryShared";

function costTone(pct) {
  if (pct === null) return "neutral";
  if (pct <= 35) return "success";
  if (pct <= 50) return "warning";
  return "error";
}

/**
 * For every linked dish: what the ingredients cost, the profit per plate, and how many
 * more plates the current stock can make.
 */
export default function DishCostPanel({ branchParam, refreshKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(null);
  const branchKey = branchParam.branchId;

  useEffect(() => {
    let cancelled = false;
    inventoryApi
      .recipeCosts(branchKey ? { branchId: branchKey } : {})
      .then((res) => !cancelled && (setData(res), setError("")))
      .catch((err) => !cancelled && setError(err?.message || "Couldn't load dish costs."));
    return () => {
      cancelled = true;
    };
  }, [branchKey, refreshKey]);

  const dishes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.dishes ?? []).filter((d) => !q || d.name.toLowerCase().includes(q));
  }, [data, search]);

  if (!data && !error) {
    return (
      <DashboardCard className="flex items-center justify-center gap-2 py-14 text-sm text-secondary">
        <Spinner /> Working out dish costs…
      </DashboardCard>
    );
  }

  if (error) return <Notice tone="error">{error}</Notice>;

  if (data.dishes.length === 0) {
    return (
      <DashboardCard padding="none">
        <EmptyState icon="utensils" title="No dishes linked yet">
          Link stock items to dishes (use “Link to menu dishes” on any item). Then you'll see the cost of each plate,
          your profit, and how many plates you can still make.
        </EmptyState>
      </DashboardCard>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary" />
          <TextInput type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search dish…" className="pl-9" />
        </div>
        <p className="text-[11px] text-secondary">
          Cost only counts items you linked and gave a price. Green = healthy (≤35% of price).
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {dishes.map((d) => {
          const isOpen = open === d.id;
          return (
            <DashboardCard key={d.id} padding="none" burst={false} className="flex flex-col">
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : d.id)}
                aria-expanded={isOpen}
                className="flex flex-col gap-3 p-4 text-left"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold text-primary">{d.name}</p>
                    <p className="text-[11px] text-secondary">{d.category || "Menu"}</p>
                  </div>
                  {d.autoHidden ? (
                    <StatusBadge variant="warning">Hidden (no stock)</StatusBadge>
                  ) : d.servingsLeft !== null ? (
                    <StatusBadge variant={d.servingsLeft <= 5 ? "warning" : "success"}>
                      {d.servingsLeft} plate{d.servingsLeft === 1 ? "" : "s"} left
                    </StatusBadge>
                  ) : null}
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {[
                    { label: "Price", value: formatCurrency(d.price) },
                    { label: "Cost", value: formatCurrency(d.cost) },
                    { label: "Profit", value: formatCurrency(d.profit), tone: d.profit < 0 ? "text-error" : "text-success" },
                  ].map((s) => (
                    <div key={s.label} className="rounded-xl bg-card-2/70 px-2 py-2">
                      <p className="text-[11px] text-secondary">{s.label}</p>
                      <p className={cx("text-[14px] font-semibold tabular-nums", s.tone || "text-primary")}>{s.value}</p>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between text-[11px] text-secondary">
                  <span>
                    Food cost{" "}
                    <StatusBadge variant={costTone(d.costPercent)} className="ml-1 align-middle">
                      {d.costPercent === null ? "—" : `${d.costPercent}%`}
                    </StatusBadge>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    {isOpen ? "Hide" : "Show"} ingredients
                    <Icon name="chevronDown" className={cx("size-3.5 transition-transform", isOpen && "rotate-180")} />
                  </span>
                </div>
              </button>
              {isOpen && (
                <ul className="divide-y divide-subtle border-t border-subtle">
                  {d.ingredients.map((ing, i) => (
                    <li key={`${ing.name}-${i}`} className="flex items-center justify-between gap-2 px-4 py-2 text-[12px]">
                      <span className="min-w-0 truncate text-primary">
                        {ing.name}
                        <span className="ml-1 text-secondary">
                          {formatQty(ing.quantity)} {unitLabel(ing.unit)} · {ing.when}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums text-secondary">{formatCurrency(ing.cost)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </DashboardCard>
          );
        })}
      </div>
    </div>
  );
}
