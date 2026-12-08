import { useEffect, useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import { resolveMediaUrl } from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import inventoryApi from "../api/inventoryApi";
import { unitLabel } from "../inventoryConfig";
import { ModalHeader, Notice, TextInput } from "./InventoryShared";

/** Units a recipe may use for this item (the server converts them). */
function allowedUnits(item) {
  const set = new Set([item.unit]);
  const add = (u) => {
    if (u === "kg" || u === "g") ["kg", "g"].forEach((x) => set.add(x));
    if (u === "l" || u === "ml") ["l", "ml"].forEach((x) => set.add(x));
  };
  add(item.unit);
  if (item.packUnit) add(item.packUnit);
  return [...set];
}

function defaultQty(item) {
  if (item.itemType === "packaged") return "1";
  if (item.unit === "kg" || item.unit === "l") return "0.1";
  if (item.unit === "g" || item.unit === "ml") return "50";
  return "1";
}

/**
 * Connects one stock item to the dishes that use it. After saving, every order of
 * those dishes reduces the stock automatically.
 */
export default function LinkDishesModal({ open, item, onClose, onSaved }) {
  return (
    <Modal open={open} onClose={onClose} size="lg">
      {open && item && <LinkForm key={item.id} item={item} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function LinkForm({ item, onClose, onSaved }) {
  const [dishes, setDishes] = useState([]);
  const [rows, setRows] = useState({}); // dishId -> [{ quantityPerUnit, unit, when }]
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [onlyLinked, setOnlyLinked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    inventoryApi
      .getLinks(item.id)
      .then((res) => {
        if (cancelled) return;
        setDishes(res.dishes || []);
        const initial = {};
        for (const d of res.dishes || []) {
          if (d.links?.length) {
            initial[d.id] = d.links.map((l) => ({
              quantityPerUnit: String(l.quantityPerUnit),
              unit: l.unit || item.unit,
              when: l.variantName ? `v:${l.variantName}` : l.customizationOption ? `c:${l.customizationOption}` : "all",
            }));
          }
        }
        setRows(initial);
        setOnlyLinked(Object.keys(initial).length > 0);
      })
      .catch((err) => !cancelled && setError(err?.message || "Couldn't load dishes."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [item.id, item.unit]);

  const units = allowedUnits(item);
  const linkedCount = Object.keys(rows).length;

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dishes.filter((d) => {
      if (onlyLinked && !rows[d.id]) return false;
      if (!q) return true;
      return d.name.toLowerCase().includes(q) || d.category.toLowerCase().includes(q);
    });
  }, [dishes, onlyLinked, rows, search]);

  const toggleDish = (dish) => {
    setRows((prev) => {
      const next = { ...prev };
      if (next[dish.id]) delete next[dish.id];
      else next[dish.id] = [{ quantityPerUnit: defaultQty(item), unit: item.unit, when: "all" }];
      return next;
    });
  };

  const updateRow = (dishId, idx, patch) =>
    setRows((prev) => ({
      ...prev,
      [dishId]: prev[dishId].map((r, i) => (i === idx ? { ...r, ...patch } : r)),
    }));

  const addRow = (dish) =>
    setRows((prev) => ({
      ...prev,
      [dish.id]: [
        ...(prev[dish.id] || []),
        {
          quantityPerUnit: defaultQty(item),
          unit: item.unit,
          when: dish.variants[0] ? `v:${dish.variants[0]}` : dish.options[0] ? `c:${dish.options[0]}` : "all",
        },
      ],
    }));

  const removeRow = (dishId, idx) =>
    setRows((prev) => {
      const list = prev[dishId].filter((_, i) => i !== idx);
      const next = { ...prev };
      if (list.length === 0) delete next[dishId];
      else next[dishId] = list;
      return next;
    });

  const save = async () => {
    const links = [];
    for (const [menuItemId, list] of Object.entries(rows)) {
      for (const r of list) {
        const qty = Number(r.quantityPerUnit);
        if (!(qty > 0)) {
          setError("Every linked dish needs an amount greater than 0.");
          return;
        }
        links.push({
          menuItemId,
          quantityPerUnit: qty,
          unit: r.unit,
          variantName: r.when.startsWith("v:") ? r.when.slice(2) : "",
          customizationOption: r.when.startsWith("c:") ? r.when.slice(2) : "",
        });
      }
    }
    setSaving(true);
    setError("");
    try {
      const res = await inventoryApi.setLinks(item.id, links);
      onSaved?.(
        linkedCount > 0
          ? `${item.name} is now linked to ${linkedCount} dish${linkedCount > 1 ? "es" : ""}. Stock will reduce automatically with every order.`
          : `${item.name} is no longer linked to any dish.`,
        res.menuSync,
      );
    } catch (err) {
      setError(err?.message || "Couldn't save links.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ModalHeader
        title={`Link “${item.name}” to menu`}
        subtitle="Tick the dishes that use this item. Each order of those dishes will reduce the stock for you."
        onClose={onClose}
        disabled={saving}
      />

      <div className="space-y-3 border-b border-subtle px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary" />
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes…"
              className="pl-9"
              type="search"
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlyLinked((v) => !v)}
            className={cx(
              "h-11 rounded-full border px-4 text-[13px] font-semibold",
              onlyLinked ? "border-accent bg-accent text-white" : "border-subtle bg-card-2 text-secondary",
            )}
          >
            Linked ({linkedCount})
          </button>
        </div>
        {item.packUnit && (
          <p className="text-[11px] text-secondary">
            Tip: 1 {unitLabel(item.unit)} = {item.packSize} {unitLabel(item.packUnit)}. You can enter the amount in{" "}
            {units.map(unitLabel).join(" or ")}.
          </p>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
        {error && <Notice tone="error" className="mb-3">{error}</Notice>}
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-secondary">
            <Spinner /> Loading dishes…
          </div>
        ) : dishes.length === 0 ? (
          <p className="py-12 text-center text-[13px] text-secondary">
            No dishes in this branch's menu yet. Add dishes on the Menu page first.
          </p>
        ) : visible.length === 0 ? (
          <p className="py-12 text-center text-[13px] text-secondary">No dishes match.</p>
        ) : (
          <ul className="space-y-2">
            {visible.map((dish) => {
              const list = rows[dish.id];
              const checked = Boolean(list);
              const whenOptions = [
                { value: "all", label: "Every order" },
                ...dish.variants.map((v) => ({ value: `v:${v}`, label: `Only size: ${v}` })),
                ...dish.options.map((o) => ({ value: `c:${o}`, label: `Only with: ${o}` })),
              ];
              return (
                <li
                  key={dish.id}
                  className={cx(
                    "rounded-xl border transition-colors",
                    checked ? "border-accent/50 bg-accent/5" : "border-subtle bg-card-2/40",
                  )}
                >
                  <label className="flex cursor-pointer items-center gap-3 p-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDish(dish)}
                      className="size-5 shrink-0 accent-[var(--color-accent)]"
                    />
                    {dish.imageUrl ? (
                      <img
                        src={resolveMediaUrl(dish.imageUrl)}
                        alt=""
                        loading="lazy"
                        className="size-10 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-card text-secondary">
                        <Icon name="utensils" className="size-4" />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold text-primary">{dish.name}</span>
                      <span className="block truncate text-[11px] text-secondary">
                        {dish.category || "Menu"}
                        {dish.variants.length > 0 ? ` · Sizes: ${dish.variants.join(", ")}` : ""}
                        {dish.isCombo ? " · Combo" : ""}
                      </span>
                    </span>
                    {dish.autoHidden && <StatusBadge variant="warning">Hidden</StatusBadge>}
                  </label>

                  {checked && (
                    <div className="space-y-2 border-t border-subtle px-3 pb-3 pt-2.5">
                      {list.map((r, idx) => (
                        <div key={idx} className="flex flex-wrap items-center gap-2">
                          <span className="text-xs text-secondary">Uses</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0.001"
                            step="any"
                            value={r.quantityPerUnit}
                            onChange={(e) => updateRow(dish.id, idx, { quantityPerUnit: e.target.value })}
                            aria-label="Amount used per plate"
                            className={cx(inputBase, inputState(false), "h-10 w-24 px-3 text-center tabular-nums")}
                          />
                          <select
                            value={r.unit}
                            onChange={(e) => updateRow(dish.id, idx, { unit: e.target.value })}
                            aria-label="Unit"
                            className={cx(inputBase, inputState(false), "h-10 w-auto px-3")}
                          >
                            {units.map((u) => (
                              <option key={u} value={u}>
                                {unitLabel(u)}
                              </option>
                            ))}
                          </select>
                          <span className="text-xs text-secondary">per plate,</span>
                          {whenOptions.length > 1 ? (
                            <select
                              value={r.when}
                              onChange={(e) => updateRow(dish.id, idx, { when: e.target.value })}
                              aria-label="When to reduce"
                              className={cx(inputBase, inputState(false), "h-10 w-auto min-w-36 flex-1 px-3")}
                            >
                              {whenOptions.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-xs text-secondary">every order</span>
                          )}
                          {list.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeRow(dish.id, idx)}
                              aria-label="Remove this rule"
                              className="flex size-9 items-center justify-center rounded-lg text-secondary hover:bg-card-2 hover:text-error"
                            >
                              <Icon name="close" className="size-4" />
                            </button>
                          )}
                        </div>
                      ))}
                      {whenOptions.length > 1 && (
                        <button
                          type="button"
                          onClick={() => addRow(dish)}
                          className="text-xs font-semibold text-accent hover:underline"
                        >
                          + Different amount for another size / option
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-subtle px-5 py-4">
        <p className="text-xs text-secondary">
          {linkedCount} dish{linkedCount === 1 ? "" : "es"} selected
        </p>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving} disabled={loading}>
            Save links
          </Button>
        </div>
      </div>
    </div>
  );
}
