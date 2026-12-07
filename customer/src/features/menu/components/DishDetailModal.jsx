import { useEffect, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import Modal from "../../../components/ui/Modal";
import StatusBadge from "../../../components/ui/StatusBadge";
import { resolveMediaUrl } from "../../../lib/apiClient";
import { applyOfferPrice, getDishPricing } from "../menuPricing";

const FOOD_DOT = {
  veg: { border: "border-emerald-600", dot: "bg-emerald-600", label: "Veg" },
  non_veg: { border: "border-red-600", dot: "bg-red-600", label: "Non-Veg" },
  egg: { border: "border-amber-500", dot: "bg-amber-500", label: "Egg" },
};

export default function DishDetailModal({ item, orderingEnabled = true, onAddToCart, onClose }) {
  const variants = Array.isArray(item?.variants) ? item.variants : [];
  const defaultVariant =
    variants.find((v) => v.isDefault) ?? variants[0] ?? null;

  const [selectedVariant, setSelectedVariant] = useState(defaultVariant?.name || "");
  const [selectedCustomizations, setSelectedCustomizations] = useState({});
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!item) return;
    const defVar =
      item.variants?.find((v) => v.isDefault) ?? item.variants?.[0] ?? null;
    setSelectedVariant(defVar?.name || "");
    const defaults = {};
    for (const group of item.customizationGroups ?? []) {
      const defOpts = (group.options ?? [])
        .filter((o) => o.isDefault && o.isAvailable !== false)
        .map((o) => o.name);
      if (defOpts.length > 0) defaults[group.name] = defOpts;
    }
    setSelectedCustomizations(defaults);
    setQuantity(1);
    setNotes("");
    setError("");
  }, [item]);

  if (!item) return null;

  const pricing = getDishPricing(item);
  const food = FOOD_DOT[item.foodType] ?? FOOD_DOT.veg;

  const activeVariantObj =
    variants.find((v) => v.name === selectedVariant) ?? defaultVariant;
  const basePrice = activeVariantObj
    ? Number(activeVariantObj.price) || 0
    : Number(item.price) || 0;
  const discountedBase = applyOfferPrice(basePrice, item.discount);

  let customizationExtra = 0;
  const customizationList = [];
  for (const group of item.customizationGroups ?? []) {
    const chosen = selectedCustomizations[group.name] ?? [];
    if (chosen.length > 0) {
      let groupExtra = 0;
      for (const name of chosen) {
        const opt = (group.options ?? []).find((o) => o.name === name);
        if (opt) groupExtra += Number(opt.price) || 0;
      }
      customizationExtra += groupExtra;
      customizationList.push({
        groupName: group.name,
        optionNames: chosen,
        extraPrice: groupExtra,
      });
    }
  }

  const unitPrice = discountedBase + customizationExtra;

  const toggleOption = (group, optName) => {
    setError("");
    setSelectedCustomizations((prev) => {
      const current = prev[group.name] ?? [];
      if (group.selectionType === "single") {
        return { ...prev, [group.name]: [optName] };
      }
      const exists = current.includes(optName);
      if (exists) {
        return { ...prev, [group.name]: current.filter((x) => x !== optName) };
      }
      const max = group.maxSelect || 5;
      if (current.length >= max) return prev;
      return { ...prev, [group.name]: [...current, optName] };
    });
  };

  const handleAdd = () => {
    for (const group of item.customizationGroups ?? []) {
      const chosen = selectedCustomizations[group.name] ?? [];
      if (group.required && chosen.length === 0) {
        setError(`Please select an option for "${group.name}".`);
        return;
      }
    }
    onAddToCart?.({
      menuItemId: item.id,
      name: item.name,
      foodType: item.foodType,
      variantName: activeVariantObj?.name || "",
      customizations: customizationList,
      unitPrice,
      quantity,
      notes: notes.trim(),
    });
    onClose?.();
  };

  return (
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      title={item.name}
      description={item.category || "Dish details"}
      size="md"
    >
      <div className="flex flex-col gap-4">
        {item.imageUrl && (
          <img
            src={resolveMediaUrl(item.imageUrl)}
            alt={item.name}
            className="h-48 w-full rounded-2xl object-cover"
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`flex size-4 items-center justify-center rounded-sm border ${food.border}`}
            >
              <span className={`size-2 rounded-full ${food.dot}`} />
            </span>
            <span className="text-xs font-semibold">{food.label}</span>
            {item.isCombo && <StatusBadge tone="secondary">Combo Deal</StatusBadge>}
            {pricing.offerBadge && (
              <StatusBadge tone="primary">{pricing.offerBadge}</StatusBadge>
            )}
          </div>

          <span className="inline-flex items-center gap-1 text-xs opacity-75">
            <Icon name="clock" className="size-3.5" />
            {item.prepTimeMinutes || 15} mins
          </span>
        </div>

        {item.description && (
          <p className="whitespace-pre-line text-xs leading-relaxed opacity-85 sm:text-sm">
            {item.description}
          </p>
        )}

        {/* Variants Selection */}
        {variants.length > 0 && (
          <div className="rounded-2xl border border-black/10 p-3.5">
            <p className="text-xs font-bold uppercase tracking-wider opacity-70">
              Choose Size / Variant
            </p>
            <div className="mt-2 flex flex-col gap-2">
              {variants.map((v) => {
                const disabled = v.isAvailable === false;
                const active = selectedVariant === v.name;
                return (
                  <button
                    key={v.name}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedVariant(v.name)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs transition-colors ${
                      active ? "border-2 font-bold" : "border-black/10"
                    } ${disabled ? "cursor-not-allowed opacity-45" : ""}`}
                    style={
                      active ? { borderColor: "var(--cust-primary)" } : undefined
                    }
                  >
                    <span>
                      {v.name}
                      {disabled ? " (Unavailable)" : ""}
                    </span>
                    <span className="font-bold">₹{v.price}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Customizations Selection */}
        {Array.isArray(item.customizationGroups) &&
          item.customizationGroups.length > 0 && (
            <div className="flex flex-col gap-3">
              {item.customizationGroups.map((group) => {
                const chosen = selectedCustomizations[group.name] ?? [];
                return (
                  <div
                    key={group.name}
                    className="rounded-2xl border border-black/10 p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold">{group.name}</p>
                      <span className="text-[10px] font-semibold opacity-65">
                        {group.required ? "Required" : "Optional"} ·{" "}
                        {group.selectionType === "single"
                          ? "Pick 1"
                          : `Up to ${group.maxSelect || 5}`}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(group.options ?? []).map((opt) => {
                        const active = chosen.includes(opt.name);
                        const disabled = opt.isAvailable === false;
                        return (
                          <button
                            key={opt.name}
                            type="button"
                            disabled={disabled}
                            onClick={() => toggleOption(group, opt.name)}
                            style={
                              active
                                ? {
                                    backgroundColor: "var(--cust-primary)",
                                    color: "#ffffff",
                                  }
                                : undefined
                            }
                            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                              active ? "border-transparent" : "border-black/15"
                            } ${disabled ? "opacity-40" : ""}`}
                          >
                            {opt.name}
                            {opt.price > 0 ? ` (+₹${opt.price})` : ""}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

        {item.isCombo &&
          Array.isArray(item.comboItems) &&
          item.comboItems.length > 0 && (
            <div className="rounded-2xl border border-black/10 p-3.5">
              <p className="text-xs font-bold uppercase tracking-wider opacity-70">
                Includes in this Combo
              </p>
              <ul className="mt-2 space-y-1 text-xs">
                {item.comboItems.map((c, idx) => (
                  <li key={`${c.name}-${idx}`}>
                    • {c.quantity || 1}x {c.name}
                    {c.variantName ? ` (${c.variantName})` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}

        {/* Special Note */}
        {orderingEnabled && item.isAvailable !== false && (
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Cooking instruction (e.g. less spicy, no onion)"
            className="h-10 rounded-2xl border border-black/15 bg-transparent px-3.5 text-xs outline-none"
          />
        )}

        {error && <p className="text-xs font-medium text-red-600">{error}</p>}

        {/* Live Price Breakdown */}
        {orderingEnabled && item.isAvailable !== false && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/10 bg-black/[0.03] px-3.5 py-2 text-xs">
            <span>
              Base{activeVariantObj ? ` (${activeVariantObj.name})` : ""}:{" "}
              <strong>₹{discountedBase}</strong>
              {customizationExtra > 0 && (
                <>
                  {" "}
                  + Add-ons/Style: <strong>+₹{customizationExtra}</strong>
                </>
              )}
            </span>
            <span className="font-bold" style={{ color: "var(--cust-primary)" }}>
              ₹{unitPrice} each
            </span>
          </div>
        )}

        {/* Quantity & Add to Cart */}
        {orderingEnabled && item.isAvailable !== false ? (
          <div className="flex items-center justify-between gap-3 border-t border-black/10 pt-3">
            <div className="flex items-center gap-2 rounded-full border border-black/15 px-2 py-1">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="flex size-7 items-center justify-center rounded-full text-sm font-bold hover:bg-black/5"
              >
                −
              </button>
              <span className="w-6 text-center text-xs font-bold">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                className="flex size-7 items-center justify-center rounded-full text-sm font-bold hover:bg-black/5"
              >
                +
              </button>
            </div>

            <Button size="md" className="flex-1" onClick={handleAdd}>
              Add to Cart · ₹{unitPrice * quantity}
            </Button>
          </div>
        ) : (
          <p className="text-center text-xs font-semibold text-red-600">
            {item.isAvailable === false
              ? "Currently Out of Stock"
              : "Ordering is paused for this branch"}
          </p>
        )}
      </div>
    </Modal>
  );
}
