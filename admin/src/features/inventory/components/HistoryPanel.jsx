import { useEffect, useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import cx from "../../../lib/cx";
import inventoryApi from "../api/inventoryApi";
import { ACTIVITY_LABELS, formatCurrency, formatQty, unitLabel } from "../inventoryConfig";
import { EmptyState, Notice } from "./InventoryShared";

const FILTERS = [
  { id: "all", label: "Everything" },
  { id: "restock", label: "Bought" },
  { id: "order_deduction", label: "Sold (auto)" },
  { id: "usage", label: "Used" },
  { id: "wastage", label: "Wasted" },
  { id: "stock_count", label: "Counts" },
];

function dayLabel(date) {
  const d = new Date(date);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
}

function toCsv(rows) {
  const header = ["Date", "Item", "What happened", "Change", "Unit", "Stock after", "Value (₹)", "By", "Note"];
  const esc = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const lines = rows.map((t) =>
    [
      new Date(t.createdAt).toLocaleString(),
      t.itemName,
      ACTIVITY_LABELS[t.type]?.label ?? t.type,
      t.quantityDelta,
      t.unit,
      t.newStock,
      t.totalCost,
      t.performedByName,
      t.note,
    ]
      .map(esc)
      .join(","),
  );
  return [header.map(esc).join(","), ...lines].join("\n");
}

/** Plain-language timeline of every stock change, grouped by day. */
export default function HistoryPanel({ branchParam, refreshKey, focusItem, onClearFocus }) {
  const [type, setType] = useState("all");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const branchKey = branchParam.branchId;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    inventoryApi
      .transactions({
        ...(branchKey ? { branchId: branchKey } : {}),
        type,
        itemId: focusItem?.id,
        limit: 300,
      })
      .then((res) => !cancelled && (setData(res), setError("")))
      .catch((err) => !cancelled && setError(err?.message || "Couldn't load history."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [branchKey, focusItem?.id, refreshKey, type]);

  const grouped = useMemo(() => {
    const map = new Map();
    for (const t of data?.transactions ?? []) {
      const key = dayLabel(t.createdAt);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(t);
    }
    return [...map.entries()];
  }, [data]);

  const exportCsv = () => {
    const blob = new Blob([toCsv(data?.transactions ?? [])], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `stock-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const today = data?.today;

  return (
    <div className="space-y-4">
      {today && (
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "Bought today", value: formatCurrency(today.boughtValue), tone: "text-success" },
            { label: "Used today", value: formatCurrency(today.usedValue), tone: "text-primary" },
            { label: "Wasted today", value: formatCurrency(today.wastedValue), tone: today.wastedValue > 0 ? "text-error" : "text-primary" },
            { label: "Auto-reduced by orders", value: `${today.autoDeductions} time${today.autoDeductions === 1 ? "" : "s"}`, tone: "text-accent" },
          ].map((s) => (
            <DashboardCard key={s.label} padding="sm" burst={false}>
              <p className="text-[11px] text-secondary">{s.label}</p>
              <p className={cx("mt-1 text-lg font-semibold tabular-nums", s.tone)}>{s.value}</p>
            </DashboardCard>
          ))}
        </section>
      )}

      {focusItem && (
        <Notice tone="info" onClose={onClearFocus}>
          Showing history for <strong className="text-primary">{focusItem.name}</strong> only.
        </Notice>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setType(f.id)}
              className={cx(
                "h-9 rounded-full border px-3.5 text-[13px] font-semibold",
                type === f.id ? "border-accent bg-accent text-white" : "border-subtle bg-card-2 text-secondary",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={exportCsv}
          disabled={!data?.transactions?.length}
          leftIcon={<Icon name="copy" className="size-4" />}
        >
          Download (Excel)
        </Button>
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      <DashboardCard padding="none" burst={false}>
        {loading && !data ? (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-secondary">
            <Spinner /> Loading history…
          </div>
        ) : grouped.length === 0 ? (
          <EmptyState icon="clock" title="No activity yet">
            Every purchase, use, waste and order deduction will appear here.
          </EmptyState>
        ) : (
          grouped.map(([day, rows]) => (
            <section key={day}>
              <h3 className="sticky top-0 z-[1] border-b border-subtle bg-card/95 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-secondary backdrop-blur">
                {day}
              </h3>
              <ul className="divide-y divide-subtle">
                {rows.map((t) => {
                  const info = ACTIVITY_LABELS[t.type] ?? { label: t.type, variant: "neutral" };
                  const positive = t.quantityDelta >= 0;
                  return (
                    <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                      <span
                        className={cx(
                          "flex size-9 shrink-0 items-center justify-center rounded-full",
                          positive ? "bg-success/10 text-success" : "bg-card-2 text-secondary",
                        )}
                      >
                        <Icon name={positive ? "plus" : "minus"} className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium text-primary">{t.itemName}</p>
                        <p className="truncate text-[11px] text-secondary">
                          <StatusBadge variant={info.variant} className="mr-1.5 align-middle">
                            {info.label}
                          </StatusBadge>
                          {new Date(t.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} ·{" "}
                          {t.note || t.performedByName}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className={cx("text-[14px] font-semibold tabular-nums", positive ? "text-success" : "text-primary")}>
                          {positive ? "+" : "−"}
                          {formatQty(Math.abs(t.quantityDelta))} {unitLabel(t.unit)}
                        </p>
                        <p className="text-[11px] text-secondary tabular-nums">
                          left {formatQty(t.newStock)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </DashboardCard>

      {(data?.usageSummary?.length ?? 0) > 0 && !focusItem && (
        <DashboardCard padding="none" burst={false}>
          <div className="border-b border-subtle px-4 py-3">
            <p className="text-[14px] font-semibold text-primary">Last 30 days — most used</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-[13px]">
              <thead>
                <tr className="text-[11px] uppercase tracking-wider text-secondary">
                  <th className="px-4 py-2 font-semibold">Item</th>
                  <th className="px-4 py-2 text-right font-semibold">Bought</th>
                  <th className="px-4 py-2 text-right font-semibold">Used</th>
                  <th className="px-4 py-2 text-right font-semibold">Wasted</th>
                  <th className="px-4 py-2 text-right font-semibold">Used value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-subtle">
                {data.usageSummary.map((u) => (
                  <tr key={u.itemName}>
                    <td className="px-4 py-2.5 text-primary">{u.itemName}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-secondary">
                      {formatQty(u.restocked)} {unitLabel(u.unit)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-primary">
                      {formatQty(u.used)} {unitLabel(u.unit)}
                    </td>
                    <td className={cx("px-4 py-2.5 text-right tabular-nums", u.wasted > 0 ? "text-error" : "text-secondary")}>
                      {formatQty(u.wasted)} {unitLabel(u.unit)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-secondary">{formatCurrency(u.usedCost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DashboardCard>
      )}
    </div>
  );
}
