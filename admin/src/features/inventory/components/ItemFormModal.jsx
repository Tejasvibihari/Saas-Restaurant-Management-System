import { useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import cx from "../../../lib/cx";
import inventoryApi from "../api/inventoryApi";
import { ITEM_TYPES, UNIT_OPTIONS, inferStockDefaults, unitLabel } from "../inventoryConfig";
import { FieldLabel, ModalHeader, Notice, QuantityStepper, TextInput } from "./InventoryShared";

const STEPS = ["What is it?", "How do you count it?", "How much do you have?"];

const PACK_PRESETS = [
  { label: "200 ml", size: "200", unit: "ml" },
  { label: "250 ml", size: "250", unit: "ml" },
  { label: "500 ml", size: "500", unit: "ml" },
  { label: "750 ml", size: "750", unit: "ml" },
  { label: "1 L", size: "1", unit: "l" },
  { label: "2 L", size: "2", unit: "l" },
];

function toDateInput(value) {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

function initialForm(item, categories) {
  if (item) {
    return {
      name: item.name,
      itemType: item.itemType || "ingredient",
      category: item.category || "Other",
      unit: item.unit || "kg",
      packSize: String(item.packSize ?? 1),
      packUnit: item.packUnit || "",
      currentStock: String(item.currentStock ?? 0),
      minStock: String(item.minStock ?? 0),
      parLevel: item.parLevel ? String(item.parLevel) : "",
      costPerUnit: item.costPerUnit ? String(item.costPerUnit) : "",
      supplierName: item.supplierName || "",
      supplierPhone: item.supplierPhone || "",
      autoToggleMenu: item.autoToggleMenu !== false,
      expiresAt: toDateInput(item.expiresAt),
    };
  }
  return {
    name: "",
    itemType: "ingredient",
    category: categories?.[0] || "Other",
    unit: "kg",
    packSize: "1",
    packUnit: "",
    currentStock: "",
    minStock: "",
    parLevel: "",
    costPerUnit: "",
    supplierName: "",
    supplierPhone: "",
    autoToggleMenu: true,
    expiresAt: "",
  };
}

/**
 * Three short questions instead of one long form. The app fills in unit,
 * category and pack size from the item name so most people only type the name
 * and the quantity.
 */
export default function ItemFormModal({ open, item, categories, branchParam, onClose, onSaved }) {
  return (
    <Modal open={open} onClose={onClose} size="md">
      {open && (
        <ItemForm
          key={item?.id || "new"}
          item={item}
          categories={categories}
          branchParam={branchParam}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </Modal>
  );
}

function ItemForm({ item, categories, branchParam, onClose, onSaved }) {
  const isEdit = Boolean(item);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(() => initialForm(item, categories));
  const [hasPack, setHasPack] = useState(Boolean(item?.packUnit));
  const [touched, setTouched] = useState(isEdit ? { unit: true, category: true, itemType: true } : {});
  const [showMore, setShowMore] = useState(
    Boolean(item?.supplierName || item?.parLevel || item?.expiresAt),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [smartHint, setSmartHint] = useState("");

  const set = (key, value) => setForm((p) => ({ ...p, [key]: value }));
  const unit = unitLabel(form.unit);

  const onNameChange = (name) => {
    set("name", name);
    if (isEdit) return;
    const guess = inferStockDefaults(name, touched.category ? form.category : "");
    if (!guess) {
      setSmartHint("");
      return;
    }
    setForm((p) => ({
      ...p,
      name,
      ...(touched.itemType ? {} : { itemType: guess.itemType || p.itemType }),
      ...(touched.category || !guess.category ? {} : { category: guess.category }),
      ...(touched.unit ? {} : { unit: guess.unit, packSize: guess.packSize, packUnit: guess.packUnit }),
    }));
    if (!touched.unit) setHasPack(Boolean(guess.hasPackSize));
    setSmartHint("We filled in the type, category and unit for you. You can change them.");
  };

  const next = () => {
    setError("");
    if (step === 0 && !form.name.trim()) {
      setError("Please type the item name.");
      return;
    }
    if (step === 1 && hasPack && !(Number(form.packSize) > 0)) {
      setError("Please enter the size of one pack (for example 500 ml).");
      return;
    }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const save = async (e) => {
    e?.preventDefault();
    if (step < STEPS.length - 1) {
      next();
      return;
    }
    if (!form.name.trim()) {
      setStep(0);
      setError("Please type the item name.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const payload = {
        ...branchParam,
        name: form.name.trim(),
        itemType: form.itemType,
        category: form.category.trim() || "Other",
        unit: form.unit,
        packSize: hasPack ? Number(form.packSize) || 1 : 1,
        packUnit: hasPack ? form.packUnit : "",
        minStock: Number(form.minStock) || 0,
        parLevel: Number(form.parLevel) || 0,
        costPerUnit: Number(form.costPerUnit) || 0,
        supplierName: form.supplierName,
        supplierPhone: form.supplierPhone,
        autoToggleMenu: form.autoToggleMenu,
        expiresAt: form.expiresAt || null,
      };
      if (isEdit) {
        await inventoryApi.updateItem(item.id, payload);
      } else {
        await inventoryApi.createItem({ ...payload, currentStock: Number(form.currentStock) || 0 });
      }
      onSaved?.(isEdit ? `"${payload.name}" updated.` : `"${payload.name}" added to stock.`, {
        isNew: !isEdit,
        itemType: payload.itemType,
      });
    } catch (err) {
      setError(err?.message || "Couldn't save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
      <ModalHeader
        title={isEdit ? `Edit ${item.name}` : "Add a stock item"}
        subtitle={`Step ${step + 1} of ${STEPS.length} · ${STEPS[step]}`}
        onClose={onClose}
        disabled={saving}
      />

      {/* Progress */}
      <div className="flex gap-1.5 px-5 pt-4">
        {STEPS.map((label, i) => (
          <button
            key={label}
            type="button"
            onClick={() => (i < step || isEdit ? setStep(i) : undefined)}
            aria-label={`Go to step ${i + 1}: ${label}`}
            className={cx(
              "h-1.5 flex-1 rounded-full transition-colors",
              i <= step ? "bg-accent" : "bg-card-2",
            )}
          />
        ))}
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {error && <Notice tone="error">{error}</Notice>}

        {step === 0 && (
          <>
            <div>
              <FieldLabel htmlFor="inv-name" hint="Write it the way your staff say it, e.g. “Water 1L”, “Paneer”, “Parcel box”.">
                Item name
              </FieldLabel>
              <TextInput
                id="inv-name"
                autoFocus
                value={form.name}
                onChange={(e) => onNameChange(e.target.value)}
                placeholder="e.g. Water Bottle 1L"
                maxLength={120}
              />
              {smartHint && (
                <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-accent">
                  <Icon name="sparkles" className="size-3.5" /> {smartHint}
                </p>
              )}
            </div>

            <div>
              <FieldLabel>What kind of item is it?</FieldLabel>
              <div className="grid gap-2">
                {ITEM_TYPES.map((t) => {
                  const active = form.itemType === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTouched((p) => ({ ...p, itemType: true }));
                        set("itemType", t.id);
                      }}
                      className={cx(
                        "flex items-center gap-3 rounded-xl border p-3 text-left transition-colors",
                        active ? "border-accent bg-accent/10" : "border-subtle bg-card-2 hover:bg-elevated",
                      )}
                    >
                      <span
                        className={cx(
                          "flex size-10 shrink-0 items-center justify-center rounded-lg",
                          active ? "bg-accent text-white" : "bg-card text-secondary",
                        )}
                      >
                        <Icon name={t.icon} className="size-5" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[14px] font-semibold text-primary">{t.title}</span>
                        <span className="block text-xs text-secondary">{t.description}</span>
                      </span>
                      {active && <Icon name="check" className="ml-auto size-5 shrink-0 text-accent" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="inv-category" hint="Pick one or type your own.">
                Category
              </FieldLabel>
              <TextInput
                id="inv-category"
                list="inventory-category-options"
                value={form.category}
                onChange={(e) => {
                  setTouched((p) => ({ ...p, category: true }));
                  set("category", e.target.value);
                }}
                placeholder="e.g. Beverages"
              />
              <datalist id="inventory-category-options">
                {(categories ?? []).map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <div>
              <FieldLabel>How do you count “{form.name || "this item"}”?</FieldLabel>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {UNIT_OPTIONS.map((u) => {
                  const active = form.unit === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setTouched((p) => ({ ...p, unit: true }));
                        set("unit", u.id);
                      }}
                      className={cx(
                        "rounded-xl border p-3 text-left transition-colors",
                        active ? "border-accent bg-accent/10" : "border-subtle bg-card-2 hover:bg-elevated",
                      )}
                    >
                      <span className="block text-[14px] font-semibold text-primary">{u.label}</span>
                      <span className="block text-[11px] text-secondary">{u.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {["pkt", "box", "pcs"].includes(form.unit) && (
              <div className="space-y-3 rounded-xl border border-subtle bg-card-2/50 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[13px] font-semibold text-primary">
                      Does one {unit} have a fixed size?
                    </p>
                    <p className="text-[11px] text-secondary">
                      Example: 1 bottle = 500 ml. Lets recipes use ml and still reduce bottles correctly.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hasPack}
                    onClick={() => {
                      const nextVal = !hasPack;
                      setHasPack(nextVal);
                      if (nextVal && !form.packUnit) setForm((p) => ({ ...p, packSize: "500", packUnit: "ml" }));
                    }}
                    className={cx(
                      "relative h-7 w-12 shrink-0 rounded-full transition-colors",
                      hasPack ? "bg-accent" : "bg-card",
                    )}
                  >
                    <span
                      className={cx(
                        "absolute top-1 size-5 rounded-full bg-white transition-transform",
                        hasPack ? "translate-x-6" : "translate-x-1",
                      )}
                    />
                  </button>
                </div>
                {hasPack && (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {PACK_PRESETS.map((p) => {
                        const active = String(form.packSize) === p.size && form.packUnit === p.unit;
                        return (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => setForm((f) => ({ ...f, packSize: p.size, packUnit: p.unit }))}
                            className={cx(
                              "h-9 rounded-full border px-3.5 text-[13px] font-semibold",
                              active ? "border-accent bg-accent text-white" : "border-subtle bg-card text-secondary hover:text-primary",
                            )}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <TextInput
                        type="number"
                        inputMode="decimal"
                        min="0.001"
                        step="any"
                        value={form.packSize}
                        onChange={(e) => set("packSize", e.target.value)}
                        aria-label="Size of one pack"
                      />
                      <select
                        value={form.packUnit || "ml"}
                        onChange={(e) => set("packUnit", e.target.value)}
                        aria-label="Pack size unit"
                        className={cx(inputBase, inputState(false), "h-11 px-3")}
                      >
                        {["ml", "l", "g", "kg", "pcs"].map((u) => (
                          <option key={u} value={u}>
                            {unitLabel(u)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>
            )}
          </>
        )}

        {step === 2 && (
          <>
            {!isEdit && (
              <div>
                <FieldLabel htmlFor="inv-current">How much do you have right now?</FieldLabel>
                <QuantityStepper
                  id="inv-current"
                  value={form.currentStock}
                  onChange={(v) => set("currentStock", v)}
                  unit={unit}
                  quickValues={["kg", "l"].includes(form.unit) ? [1, 5, 10] : [1, 12, 24]}
                  autoFocus
                />
              </div>
            )}
            <div>
              <FieldLabel htmlFor="inv-min" hint="We'll warn you and add it to the shopping list when stock falls to this.">
                Warn me when it falls to
              </FieldLabel>
              <QuantityStepper
                id="inv-min"
                value={form.minStock}
                onChange={(v) => set("minStock", v)}
                unit={unit}
                quickValues={[]}
              />
            </div>
            <div>
              <FieldLabel htmlFor="inv-cost" hint="Optional. Used for stock value and dish cost.">
                Price you pay for 1 {unit} (₹)
              </FieldLabel>
              <TextInput
                id="inv-cost"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={form.costPerUnit}
                onChange={(e) => set("costPerUnit", e.target.value)}
                placeholder="e.g. 20"
              />
            </div>

            {form.itemType !== "supply" && (
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-subtle bg-card-2/50 p-3.5">
                <input
                  type="checkbox"
                  checked={form.autoToggleMenu}
                  onChange={(e) => set("autoToggleMenu", e.target.checked)}
                  className="mt-0.5 size-5 shrink-0 accent-[var(--color-accent)]"
                />
                <span>
                  <span className="block text-[13px] font-semibold text-primary">
                    Hide linked dishes when this finishes
                  </span>
                  <span className="block text-[11px] text-secondary">
                    Customers can't order a dish if this item is out. It comes back by itself after you add stock.
                  </span>
                </span>
              </label>
            )}

            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="flex items-center gap-1.5 text-[13px] font-semibold text-accent"
            >
              <Icon name="chevronDown" className={cx("size-4 transition-transform", showMore && "rotate-180")} />
              {showMore ? "Hide extra details" : "Add supplier, refill level & expiry (optional)"}
            </button>

            {showMore && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="inv-supplier">Supplier name</FieldLabel>
                  <TextInput
                    id="inv-supplier"
                    value={form.supplierName}
                    onChange={(e) => set("supplierName", e.target.value)}
                    placeholder="e.g. Sharma Traders"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="inv-phone">Supplier phone</FieldLabel>
                  <TextInput
                    id="inv-phone"
                    type="tel"
                    inputMode="tel"
                    value={form.supplierPhone}
                    onChange={(e) => set("supplierPhone", e.target.value)}
                    placeholder="e.g. 98xxxxxx10"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="inv-par" hint="When buying, we suggest enough to reach this.">
                    Fill up to ({unit})
                  </FieldLabel>
                  <TextInput
                    id="inv-par"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={form.parLevel}
                    onChange={(e) => set("parLevel", e.target.value)}
                    placeholder="e.g. 48"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="inv-exp" hint="For milk, paneer, bread…">
                    Best before
                  </FieldLabel>
                  <TextInput
                    id="inv-exp"
                    type="date"
                    value={form.expiresAt}
                    onChange={(e) => set("expiresAt", e.target.value)}
                  />
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-subtle px-5 py-4">
        {step > 0 ? (
          <Button variant="secondary" onClick={() => { setError(""); setStep((s) => s - 1); }} disabled={saving}>
            <Icon name="arrowLeft" className="size-4" /> Back
          </Button>
        ) : (
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
        )}
        <div className="flex gap-2">
          {isEdit && step < STEPS.length - 1 && (
            <Button variant="secondary" type="button" onClick={() => setStep(STEPS.length - 1)}>
              Skip
            </Button>
          )}
          <Button type="submit" loading={saving}>
            {step < STEPS.length - 1 ? (
              <>
                Next <Icon name="arrowRight" className="size-4" />
              </>
            ) : isEdit ? (
              "Save changes"
            ) : (
              "Save item"
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}
