import { useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import cx from "../../../lib/cx";
import inventoryApi from "../api/inventoryApi";
import { formatCurrency, formatQty, unitLabel } from "../inventoryConfig";
import { EmptyState, ItemAvatar, Notice } from "./InventoryShared";

/**
 * End-of-day count. Staff walk the store, type what they see, and the system records
 * any difference (theft, spillage, missed entries) in one go.
 */
export default function StockCountPanel({ items, canUpdate, onChanged }) {
  const [counts, setCounts] = useState({});
  const [category, setCategory] = useState("all");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const categories = useMemo(() => [...new Set(items.map((i) => i.category))].sort(), [items]);
  const visible = category === "all" ? items : items.filter((i) => i.category === category);
  const entered = Object.entries(counts).filter(([, v]) => v !== "" && v !== undefined);

  const submit = async () => {
    if (entered.length === 0) {
      setError("Type the counted amount for at least one item.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await inventoryApi.stockCount({
        counts: entered.map(([id, actual]) => ({ id, actual: Number(actual) })),
      });
      setResult(res);
      setCounts({});
      onChanged?.(
        res.changes.length === 0
          ? `Count saved. All ${res.checked} item(s) matched — great!`
          : `Count saved. ${res.changes.length} item(s) corrected.`,
        res.menuSync,
      );
    } catch (err) {
      setError(err?.message || "Couldn't save the count.");
    } finally {
      setSaving(false);
    }
  };

  if (items.length === 0) {
    return (
      <DashboardCard padding="none">
        <EmptyState icon="clipboard" title="Add stock items first">
          Once you have items, you can count them here at the end of each day.
        </EmptyState>
      </DashboardCard>
    );
  }

  return (
    <div className="space-y-4">
      <Notice tone="info">
        Count what is physically in the store and type it below. Leave a box empty to skip that item. Differences are
        saved in History as “Daily count”.
      </Notice>

      {error && <Notice tone="error" onClose={() => setError("")}>{error}</Notice>}

      {result && result.changes.length > 0 && (
        <DashboardCard padding="none" burst={false}>
          <div className="flex items-center justify-between border-b border-subtle px-4 py-3">
            <p className="text-[14px] font-semibold text-primary">Last count: differences found</p>
            <button type="button" onClick={() => setResult(null)} className="text-xs text-secondary hover:text-primary">
              Hide
            </button>
          </div>
          <ul className="divide-y divide-subtle">
            {result.changes.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                <span className="text-primary">{c.name}</span>
                <span className="text-right text-secondary tabular-nums">
                  expected {formatQty(c.expected)} → counted {formatQty(c.actual)} {unitLabel(c.unit)}{" "}
                  <strong className={c.difference < 0 ? "text-error" : "text-success"}>
                    ({c.difference > 0 ? "+" : ""}
                    {formatQty(c.difference)}
                    {c.valueDifference ? `, ${formatCurrency(c.valueDifference)}` : ""})
                  </strong>
                </span>
              </li>
            ))}
          </ul>
        </DashboardCard>
      )}

      <div className="flex flex-wrap gap-2">
        {["all", ...categories].map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            className={cx(
              "h-9 rounded-full border px-3.5 text-[13px] font-semibold",
              category === c ? "border-accent bg-accent text-white" : "border-subtle bg-card-2 text-secondary",
            )}
          >
            {c === "all" ? "All" : c}
          </button>
        ))}
      </div>

      <DashboardCard padding="none" burst={false}>
        <ul className="divide-y divide-subtle">
          {visible.map((it) => {
            const val = counts[it.id] ?? "";
            const diff = val === "" ? null : Number(val) - it.currentStock;
            return (
              <li key={it.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <ItemAvatar category={it.category} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-primary">{it.name}</p>
                  <p className="text-[11px] text-secondary">
                    System says {formatQty(it.currentStock)} {unitLabel(it.unit)}
                    {diff !== null && !Number.isNaN(diff) && Math.abs(diff) > 1e-9 && (
                      <strong className={cx("ml-1.5", diff < 0 ? "text-error" : "text-success")}>
                        {diff > 0 ? "+" : ""}
                        {formatQty(diff)}
                      </strong>
                    )}
                    {diff !== null && Math.abs(diff) <= 1e-9 && (
                      <span className="ml-1.5 inline-flex items-center gap-0.5 text-success">
                        <Icon name="check" className="size-3" /> matches
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!canUpdate}
                    onClick={() => setCounts((p) => ({ ...p, [it.id]: String(it.currentStock) }))}
                    className="h-10 rounded-lg px-2.5 text-xs font-semibold text-accent hover:bg-card-2 disabled:opacity-40"
                    title="Same as system"
                  >
                    Same
                  </button>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    disabled={!canUpdate}
                    value={val}
                    placeholder="Count"
                    onChange={(e) => setCounts((p) => ({ ...p, [it.id]: e.target.value }))}
                    aria-label={`Counted ${it.name}`}
                    className={cx(inputBase, inputState(false), "h-10 w-24 px-3 text-center tabular-nums")}
                  />
                  <span className="w-8 text-xs text-secondary">{unitLabel(it.unit)}</span>
                </div>
              </li>
            );
          })}
        </ul>
      </DashboardCard>

      {canUpdate && (
        <div className="sticky bottom-3 z-10 flex justify-end">
          <Button onClick={submit} loading={saving} disabled={entered.length === 0} className="shadow-card">
            Save count ({entered.length})
          </Button>
        </div>
      )}
    </div>
  );
}
