import { useCallback, useEffect, useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import cx from "../../../lib/cx";
import inventoryApi from "../api/inventoryApi";
import { formatCurrency, formatQty, unitLabel } from "../inventoryConfig";
import { EmptyState, ItemAvatar, Notice } from "./InventoryShared";

function buildMessage(branchName, supplier) {
  const lines = supplier.rows.map((r) => `• ${r.name} — ${formatQty(r.qty)} ${unitLabel(r.unit)}`);
  return `Order for ${branchName || "our restaurant"}:\n${lines.join("\n")}\n\nThank you.`;
}

/**
 * Auto-made shopping list: everything that is finished, low, or will finish in ~3 days,
 * with a suggested amount. Edit amounts, share with the supplier, then tap “I bought these”.
 */
export default function ShoppingListPanel({ branchParam, canUpdate, refreshKey, onChanged }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [qty, setQty] = useState({}); // id -> string
  const [checked, setChecked] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await inventoryApi.shoppingList(branchParam);
      setData(res);
      setQty(Object.fromEntries(res.items.map((i) => [i.id, String(i.suggestedBuy || "")])));
      setChecked(new Set(res.items.map((i) => i.id)));
      setError("");
    } catch (err) {
      setError(err?.message || "Couldn't load shopping list.");
    } finally {
      setLoading(false);
    }
    // oxlint-disable-next-line react/exhaustive-deps
  }, [branchParam.branchId]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const suppliers = useMemo(
    () =>
      (data?.suppliers ?? []).map((s) => ({
        ...s,
        rows: s.items
          .filter((i) => checked.has(i.id) && Number(qty[i.id]) > 0)
          .map((i) => ({ name: i.name, qty: Number(qty[i.id]), unit: i.unit })),
      })),
    [checked, data, qty],
  );

  const selectedTotal = useMemo(
    () =>
      (data?.items ?? [])
        .filter((i) => checked.has(i.id))
        .reduce((s, i) => s + (Number(qty[i.id]) || 0) * (i.costPerUnit || 0), 0),
    [checked, data, qty],
  );

  const copyList = async (supplier) => {
    const text = buildMessage(data?.branch?.name, supplier);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(supplier.supplierName);
      setTimeout(() => setCopied(""), 2500);
    } catch {
      setError("Couldn't copy. Please select the list and copy it by hand.");
    }
  };

  const whatsappLink = (supplier) => {
    const phone = String(supplier.supplierPhone || "").replace(/\D/g, "");
    const intl = phone.length === 10 ? `91${phone}` : phone;
    const text = encodeURIComponent(buildMessage(data?.branch?.name, supplier));
    return intl ? `https://wa.me/${intl}?text=${text}` : `https://wa.me/?text=${text}`;
  };

  const markBought = async () => {
    const items = (data?.items ?? [])
      .filter((i) => checked.has(i.id) && Number(qty[i.id]) > 0)
      .map((i) => ({ id: i.id, quantity: Number(qty[i.id]) }));
    if (items.length === 0) {
      setError("Tick the items you bought and enter how much.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await inventoryApi.bulkRestock({ items, note: "Bought from shopping list" });
      onChanged?.(`${res.updated.length} item${res.updated.length === 1 ? "" : "s"} added to stock.`, res.menuSync);
    } catch (err) {
      setError(err?.message || "Couldn't update stock.");
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) {
    return (
      <DashboardCard className="flex items-center justify-center gap-2 py-14 text-sm text-secondary">
        <Spinner /> Making your shopping list…
      </DashboardCard>
    );
  }

  if (!data || data.items.length === 0) {
    return (
      <DashboardCard padding="none">
        {error && <Notice tone="error" className="m-4">{error}</Notice>}
        <EmptyState icon="cart" title="Nothing to buy right now">
          Items appear here automatically when they finish, fall below their alert level, or will finish within about 3
          days at your current sales.
        </EmptyState>
      </DashboardCard>
    );
  }

  return (
    <div className="space-y-4">
      {error && <Notice tone="error" onClose={() => setError("")}>{error}</Notice>}

      <DashboardCard padding="sm" className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[13px] text-secondary">
            {data.totalItems} item{data.totalItems === 1 ? "" : "s"} to buy · approx.{" "}
            <strong className="text-primary tabular-nums">{formatCurrency(selectedTotal)}</strong>
          </p>
          <p className="text-[11px] text-secondary">Amounts are suggestions based on your usage. Change them if needed.</p>
        </div>
        {canUpdate && (
          <Button onClick={markBought} loading={saving} leftIcon={<Icon name="check" className="size-4" />}>
            I bought the ticked items
          </Button>
        )}
      </DashboardCard>

      {data.suppliers.map((group, gi) => {
        const supplier = suppliers[gi];
        return (
          <DashboardCard key={group.supplierName} padding="none" burst={false}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle px-4 py-3">
              <div>
                <p className="text-[14px] font-semibold text-primary">{group.supplierName}</p>
                {group.supplierPhone && <p className="text-[11px] text-secondary">{group.supplierPhone}</p>}
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => copyList(supplier)}
                  disabled={supplier.rows.length === 0}
                  leftIcon={<Icon name={copied === group.supplierName ? "check" : "copy"} className="size-4" />}
                >
                  {copied === group.supplierName ? "Copied" : "Copy list"}
                </Button>
                <a
                  href={supplier.rows.length ? whatsappLink(supplier) : undefined}
                  target="_blank"
                  rel="noreferrer"
                  aria-disabled={supplier.rows.length === 0}
                  className={cx(
                    "inline-flex h-9 items-center gap-2 rounded-full border border-subtle bg-card-2 px-4 text-[13px] font-semibold text-primary transition-colors hover:bg-elevated",
                    supplier.rows.length === 0 && "pointer-events-none opacity-40",
                  )}
                >
                  <Icon name="share" className="size-4" /> WhatsApp
                </a>
              </div>
            </div>
            <ul className="divide-y divide-subtle">
              {group.items.map((it) => {
                const isChecked = checked.has(it.id);
                return (
                  <li key={it.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      aria-label={`Buy ${it.name}`}
                      onChange={() =>
                        setChecked((prev) => {
                          const next = new Set(prev);
                          if (next.has(it.id)) next.delete(it.id);
                          else next.add(it.id);
                          return next;
                        })
                      }
                      className="size-5 shrink-0 accent-[var(--color-accent)]"
                    />
                    <ItemAvatar category={it.category} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-primary">{it.name}</p>
                      <p className="text-[11px] text-secondary">
                        Have {formatQty(it.currentStock)} {unitLabel(it.unit)} ·{" "}
                        <StatusBadge variant={it.priority === 0 ? "error" : "warning"} className="ml-0.5 align-middle">
                          {it.reason}
                        </StatusBadge>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-secondary">Buy</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        value={qty[it.id] ?? ""}
                        onChange={(e) => setQty((p) => ({ ...p, [it.id]: e.target.value }))}
                        aria-label={`Quantity of ${it.name} to buy`}
                        className={cx(inputBase, inputState(false), "h-10 w-24 px-3 text-center tabular-nums")}
                      />
                      <span className="w-8 text-xs text-secondary">{unitLabel(it.unit)}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </DashboardCard>
        );
      })}
    </div>
  );
}
