import { useState } from "react";
import Button from "../../../components/ui/Button";
import Modal from "../../../components/ui/Modal";
import cx from "../../../lib/cx";
import inventoryApi from "../api/inventoryApi";
import { MOVE_TYPES, formatCurrency, formatQty, unitLabel } from "../inventoryConfig";
import { FieldLabel, ItemAvatar, ModalHeader, Notice, QuantityStepper, TextInput } from "./InventoryShared";

/** Add / Use / Waste / Correct – one modal, one big number. */
export default function StockMoveModal({ open, item, type, onClose, onSaved }) {
  return (
    <Modal open={open} onClose={onClose} size="sm">
      {open && item && (
        <MoveForm key={`${item.id}-${type}`} item={item} initialType={type} onClose={onClose} onSaved={onSaved} />
      )}
    </Modal>
  );
}

function MoveForm({ item, initialType, onClose, onSaved }) {
  const [type, setType] = useState(initialType);
  const [quantity, setQuantity] = useState(type === "adjustment" ? String(item.currentStock) : "");
  const [unitCost, setUnitCost] = useState(item.costPerUnit ? String(item.costPerUnit) : "");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const unit = unitLabel(item.unit);
  const meta = MOVE_TYPES[type];
  const qty = Number(quantity);
  const isRemoval = type === "usage" || type === "wastage";
  const preview =
    Number.isNaN(qty) || quantity === ""
      ? null
      : type === "restock"
        ? item.currentStock + qty
        : isRemoval
          ? Math.max(0, item.currentStock - qty)
          : qty;

  const submit = async (e) => {
    e.preventDefault();
    if (quantity === "" || Number.isNaN(qty) || qty < 0 || (type !== "adjustment" && qty === 0)) {
      setError("Please enter a quantity.");
      return;
    }
    if (isRemoval && qty > item.currentStock + 1e-9) {
      setError(`Only ${formatQty(item.currentStock)} ${unit} is in stock.`);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await inventoryApi.adjust(item.id, {
        type,
        quantity: qty,
        ...(type === "restock" && unitCost !== "" ? { unitCost: Number(unitCost) } : {}),
        note,
      });
      const verb =
        type === "restock" ? "Added" : type === "adjustment" ? "Count saved for" : "Removed from";
      onSaved?.(
        type === "adjustment"
          ? `${verb} ${item.name}: now ${formatQty(res.currentStock)} ${unit}.`
          : `${verb} ${item.name}: ${formatQty(qty)} ${unit}. Now ${formatQty(res.currentStock)} ${unit}.`,
        res.menuSync,
      );
    } catch (err) {
      setError(err?.message || "Couldn't update stock.");
    } finally {
      setSaving(false);
    }
  };

  const quick = ["kg", "l"].includes(item.unit) ? [0.5, 1, 5] : ["g", "ml"].includes(item.unit) ? [100, 250, 500] : [1, 6, 12, 24];

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <ModalHeader title={meta.title} subtitle={item.name} onClose={onClose} disabled={saving} />
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <div className="flex items-center gap-3 rounded-xl border border-subtle bg-card-2/60 p-3">
          <ItemAvatar category={item.category} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-primary">{item.name}</p>
            <p className="text-xs text-secondary">
              In stock now: <strong className="text-primary tabular-nums">{formatQty(item.currentStock)} {unit}</strong>
            </p>
          </div>
        </div>

        {isRemoval && (
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: "usage", label: "Used in kitchen" },
              { id: "wastage", label: "Wasted / spoiled" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setType(opt.id)}
                className={cx(
                  "h-11 rounded-xl border text-[13px] font-semibold transition-colors",
                  type === opt.id ? "border-accent bg-accent text-white" : "border-subtle bg-card-2 text-secondary",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {error && <Notice tone="error">{error}</Notice>}

        <div>
          <FieldLabel htmlFor="move-qty">{meta.verb}</FieldLabel>
          <QuantityStepper
            id="move-qty"
            value={quantity}
            onChange={setQuantity}
            unit={unit}
            quickValues={type === "adjustment" ? [] : quick}
            step={["g", "ml"].includes(item.unit) ? 50 : 1}
            autoFocus
          />
          {item.packUnit && Number(item.packSize) > 0 && qty > 0 && (
            <p className="mt-1.5 text-[11px] text-secondary">
              = {formatQty(qty * item.packSize)} {unitLabel(item.packUnit)}
            </p>
          )}
        </div>

        {type === "restock" && (
          <div>
            <FieldLabel htmlFor="move-cost" hint="Optional. Keeps your stock value and dish cost correct.">
              Price per {unit} this time (₹)
            </FieldLabel>
            <TextInput
              id="move-cost"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={unitCost}
              onChange={(e) => setUnitCost(e.target.value)}
            />
            {qty > 0 && Number(unitCost) > 0 && (
              <p className="mt-1.5 text-[11px] text-secondary">
                Bill total: <strong className="text-primary">{formatCurrency(qty * Number(unitCost))}</strong>
              </p>
            )}
          </div>
        )}

        <div>
          <FieldLabel htmlFor="move-note">Note (optional)</FieldLabel>
          <TextInput
            id="move-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={250}
            placeholder={type === "restock" ? "e.g. Morning delivery" : type === "wastage" ? "e.g. Milk went sour" : "e.g. Staff meal"}
          />
        </div>

        {preview !== null && (
          <p className="rounded-xl bg-card-2/60 px-3.5 py-2.5 text-[13px] text-secondary">
            Stock after saving:{" "}
            <strong className="text-primary tabular-nums">
              {formatQty(preview)} {unit}
            </strong>
          </p>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-subtle px-5 py-4">
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {meta.button}
        </Button>
      </div>
    </form>
  );
}
