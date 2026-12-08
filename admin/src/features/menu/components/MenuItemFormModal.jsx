import { useEffect, useId, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import Spinner from "../../../components/ui/Spinner";
import apiClient from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import { applyDiscount } from "../menuPricing";
import DishImageFinder from "./DishImageFinder";

const FOOD_TYPES = [
  { value: "veg", label: "Veg" },
  { value: "non_veg", label: "Non-Veg" },
  { value: "egg", label: "Egg" },
  { value: "vegan", label: "Vegan" },
];

const VARIANT_PRESETS = {
  pizza: [
    { name: "Regular", price: 199, isDefault: true, isAvailable: true },
    { name: "Medium", price: 349, isDefault: false, isAvailable: true },
    { name: "Large", price: 499, isDefault: false, isAvailable: true },
  ],
  portion: [
    { name: "Quarter", price: 80, isDefault: false, isAvailable: true },
    { name: "Half", price: 140, isDefault: true, isAvailable: true },
    { name: "Full", price: 240, isDefault: false, isAvailable: true },
  ],
};

const CUSTOMIZATION_PRESETS = {
  style: {
    name: "Preparation Style",
    selectionType: "single",
    required: true,
    minSelect: 1,
    maxSelect: 1,
    options: [
      { name: "Steam", price: 0, isDefault: true, isAvailable: true },
      { name: "Fried", price: 20, isDefault: false, isAvailable: true },
      { name: "Kurkure", price: 40, isDefault: false, isAvailable: true },
    ],
  },
  crust: {
    name: "Pizza Crust",
    selectionType: "single",
    required: true,
    minSelect: 1,
    maxSelect: 1,
    options: [
      { name: "Classic Hand Tossed", price: 0, isDefault: true, isAvailable: true },
      { name: "Thin Crust", price: 30, isDefault: false, isAvailable: true },
      { name: "Cheese Burst", price: 80, isDefault: false, isAvailable: true },
    ],
  },
  toppings: {
    name: "Extra Toppings",
    selectionType: "multiple",
    required: false,
    minSelect: 0,
    maxSelect: 5,
    options: [
      { name: "Extra Cheese", price: 50, isDefault: false, isAvailable: true },
      { name: "Black Olives", price: 30, isDefault: false, isAvailable: true },
      { name: "Sweet Corn", price: 25, isDefault: false, isAvailable: true },
    ],
  },
  spicy: {
    name: "Spicy Level",
    selectionType: "single",
    required: false,
    minSelect: 0,
    maxSelect: 1,
    options: [
      { name: "Mild", price: 0, isDefault: true, isAvailable: true },
      { name: "Medium", price: 0, isDefault: false, isAvailable: true },
      { name: "Extra Spicy", price: 0, isDefault: false, isAvailable: true },
    ],
  },
  extras: {
    name: "Extras & Add-ons",
    selectionType: "multiple",
    required: false,
    minSelect: 0,
    maxSelect: 4,
    options: [
      { name: "Extra Onion", price: 15, isDefault: false, isAvailable: true },
      { name: "Extra Sauce", price: 20, isDefault: false, isAvailable: true },
    ],
  },
};

function toDateTimeInput(val) {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function MenuItemFormModal({
  open,
  initial,
  defaultCombo = false,
  categories,
  allItems,
  onClose,
  onSave,
  onSearchImages,
  onGenerateDescription,
}) {
  const titleId = useId();

  const [name, setName] = useState(initial?.name ?? "");
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? "");
  const [foodType, setFoodType] = useState(initial?.foodType ?? "veg");
  const [price, setPrice] = useState(initial?.price ?? "");
  const [prepTimeMinutes, setPrepTimeMinutes] = useState(
    initial?.prepTimeMinutes ?? 15,
  );
  const [description, setDescription] = useState(initial?.description ?? "");
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? "");
  const [isAvailable, setIsAvailable] = useState(initial?.isAvailable ?? true);

  const [variants, setVariants] = useState(initial?.variants ?? []);
  const [groups, setGroups] = useState(initial?.customizationGroups ?? []);

  const [isCombo, setIsCombo] = useState(initial?.isCombo ?? defaultCombo);
  const [comboItems, setComboItems] = useState(initial?.comboItems ?? []);
  const [comboPickId, setComboPickId] = useState("");

  const [discountEnabled, setDiscountEnabled] = useState(
    initial?.discount?.enabled ?? false,
  );
  const [discountType, setDiscountType] = useState(
    initial?.discount?.type ?? "percentage",
  );
  const [discountValue, setDiscountValue] = useState(
    initial?.discount?.value ?? 30,
  );
  const [discountLabel, setDiscountLabel] = useState(
    initial?.discount?.label ?? "",
  );
  const [startsAt, setStartsAt] = useState(
    toDateTimeInput(initial?.discount?.startsAt),
  );
  const [endsAt, setEndsAt] = useState(
    toDateTimeInput(initial?.discount?.endsAt),
  );

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [ingredients, setIngredients] = useState(() =>
    Array.isArray(initial?.ingredients)
      ? initial.ingredients.map((ing) => ({
          inventoryItemId: String(ing.inventoryItemId || ""),
          name: ing.name || "",
          quantityPerUnit: String(ing.quantityPerUnit ?? 1),
          unit: ing.unit || "",
          variantName: ing.variantName || "",
          customizationOption: ing.customizationOption || "",
        }))
      : [],
  );
  const [ingPickId, setIngPickId] = useState("");
  const [generatingDesc, setGeneratingDesc] = useState(false);
  const [genBurstCount, setGenBurstCount] = useState(0);
  const [genTotalCount, setGenTotalCount] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    apiClient
      .get("/api/v1/admin/inventory")
      .then((res) => {
        if (!cancelled && Array.isArray(res?.items)) {
          setInventoryItems(res.items);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return undefined;
    const id = setInterval(() => {
      setCooldownSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [cooldownSeconds]);

  const handleGenerateDescription = async () => {
    if (cooldownSeconds > 0 || generatingDesc) return;
    if (!name.trim()) {
      setError("Enter a dish name first to generate a description.");
      return;
    }
    setError("");
    setGeneratingDesc(true);
    try {
      const selectedCat = categories.find((c) => c.id === categoryId);
      const generated = await onGenerateDescription({
        name: name.trim(),
        category: selectedCat?.name ?? "",
        foodType,
        variants,
        customizationGroups: groups,
        isCombo,
        comboItems,
        previousDescription: description,
        variation: genTotalCount,
      });
      if (generated) setDescription(generated);

      const nextBurst = genBurstCount + 1;
      setGenTotalCount((c) => c + 1);
      if (nextBurst >= 3) {
        setGenBurstCount(0);
        setCooldownSeconds(10);
      } else {
        setGenBurstCount(nextBurst);
      }
    } catch (err) {
      setError(err?.message || "Couldn't generate description.");
    } finally {
      setGeneratingDesc(false);
    }
  };

  const previewBase =
    variants.length > 0
      ? Math.min(...variants.map((v) => Number(v.price) || 0))
      : Number(price) || 100;
  const previewDiscountObj = {
    enabled: discountEnabled,
    type: discountType,
    value: Number(discountValue) || 0,
  };
  const previewFinal = applyDiscount(previewBase, previewDiscountObj);

  const addComboDish = () => {
    const picked = allItems.find((it) => it.id === comboPickId);
    if (!picked) return;
    setComboItems((prev) => [
      ...prev,
      { itemId: picked.id, name: picked.name, variantName: "", quantity: 1 },
    ]);
    setComboPickId("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Dish name is required.");
      return;
    }
    if (variants.length === 0 && (price === "" || Number(price) < 0)) {
      setError("Enter a valid price or add at least one size/variant.");
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          name: trimmedName,
          categoryId: categoryId || null,
          foodType,
          price:
            variants.length > 0 && price === ""
              ? Math.min(...variants.map((v) => Number(v.price) || 0))
              : Number(price),
          prepTimeMinutes: Number(prepTimeMinutes) || 15,
          description: description.trim(),
          imageUrl,
          isAvailable,
          variants: variants.map((v) => ({
            name: v.name.trim(),
            price: Number(v.price) || 0,
            isDefault: Boolean(v.isDefault),
            isAvailable: v.isAvailable !== false,
          })),
          customizationGroups: groups.map((g) => ({
            name: g.name.trim(),
            selectionType: g.selectionType,
            required: Boolean(g.required),
            minSelect: g.required ? 1 : 0,
            maxSelect:
              g.selectionType === "single"
                ? 1
                : Math.max(1, g.options?.length || 5),
            options: (g.options ?? []).map((o) => ({
              name: o.name.trim(),
              price: Number(o.price) || 0,
              isDefault: Boolean(o.isDefault),
              isAvailable: o.isAvailable !== false,
            })),
          })),
          isCombo,
          comboItems: isCombo ? comboItems : [],
          ingredients: ingredients
            .filter((ing) => ing.inventoryItemId && Number(ing.quantityPerUnit) > 0)
            .map((ing) => ({
              inventoryItemId: ing.inventoryItemId,
              name: ing.name,
              quantityPerUnit: Number(ing.quantityPerUnit),
              unit: ing.unit,
              variantName: ing.variantName || "",
              customizationOption: ing.customizationOption || "",
            })),
          discount: {
            enabled: discountEnabled,
            type: discountType,
            value: Number(discountValue) || 0,
            label: discountLabel.trim(),
            startsAt: startsAt ? new Date(startsAt).toISOString() : null,
            endsAt: endsAt ? new Date(endsAt).toISOString() : null,
          },
        },
        initial?.id ?? null,
      );
      onClose();
    } catch (err) {
      setError(err?.message || "Couldn't save menu item.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!saving}
      labelledBy={titleId}
      size="xl"
    >
      <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
        <div>
          <h2 id={titleId} className="text-base font-semibold text-primary">
            {initial
              ? `Edit ${initial.name}`
              : isCombo
                ? "Create combo deal"
                : "Create menu item"}
          </h2>
          <p className="mt-0.5 text-xs text-secondary">
            Configure sizes, customizable add-ons, combo items, and timed offers.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2 hover:text-primary"
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col gap-5 overflow-y-auto p-4 sm:p-6"
      >
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-xs text-error"
          >
            {error}
          </p>
        )}

        {/* 1. Basic Info */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-primary">
              Dish / Deal name
            </label>
            <input
              type="text"
              value={name}
              placeholder="e.g. Margherita Pizza, Veg Chowmein, Family Combo"
              onChange={(e) => setName(e.target.value)}
              className={cx(inputBase, inputState(false), "h-11 px-3.5")}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-primary">
              Category
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className={cx(inputBase, inputState(false), "h-11 px-3.5")}
            >
              <option value="" className="bg-card text-primary">
                Uncategorized
              </option>
              {categories.map((cat) => (
                <option
                  key={cat.id}
                  value={cat.id}
                  className="bg-card text-primary"
                >
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-primary">
              Dietary type
            </label>
            <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-subtle bg-card-2 p-1">
              {FOOD_TYPES.map((ft) => (
                <button
                  key={ft.value}
                  type="button"
                  onClick={() => setFoodType(ft.value)}
                  className={cx(
                    "rounded-lg py-2 text-xs font-semibold transition-colors",
                    foodType === ft.value
                      ? "bg-elevated text-primary shadow-sm"
                      : "text-secondary hover:text-primary",
                  )}
                >
                  {ft.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-primary">
                Base price (₹)
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={price}
                placeholder={variants.length > 0 ? "Auto from variants" : "100"}
                onChange={(e) => setPrice(e.target.value)}
                className={cx(inputBase, inputState(false), "h-11 px-3.5")}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-primary">
                Prep time (mins)
              </label>
              <input
                type="number"
                min={0}
                value={prepTimeMinutes}
                onChange={(e) => setPrepTimeMinutes(e.target.value)}
                className={cx(inputBase, inputState(false), "h-11 px-3.5")}
              />
            </div>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label className="text-[13px] font-medium text-primary">
              Description (short bullet points)
            </label>
            <button
              type="button"
              disabled={generatingDesc || cooldownSeconds > 0}
              onClick={handleGenerateDescription}
              className={cx(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-all duration-150",
                "backdrop-blur-md bg-accent/15 border-accent/35 text-accent shadow-sm",
                "hover:bg-accent/25 hover:border-accent/50 active:scale-[0.98]",
                "disabled:cursor-not-allowed disabled:opacity-55",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              )}
            >
              {generatingDesc ? (
                <>
                  <Spinner size="sm" />
                  <span>Generating…</span>
                </>
              ) : cooldownSeconds > 0 ? (
                <span>Cooldown ({cooldownSeconds}s)</span>
              ) : (
                <span>
                  ✦ AI Generate{genTotalCount > 0 ? " (New)" : ""}
                </span>
              )}
            </button>
          </div>
          <textarea
            rows={3}
            value={description}
            placeholder={"• Freshly prepared to order\n• Customizable sizes & toppings\n• Served hot for dine-in & delivery"}
            onChange={(e) => setDescription(e.target.value)}
            className={cx(inputBase, inputState(false), "px-3.5 py-2.5")}
          />
        </div>

        {/* 2. Smart Image Finder + Cropper */}
        <DishImageFinder
          dishName={name}
          category={categories.find((c) => c.id === categoryId)?.name ?? ""}
          value={imageUrl}
          onChange={setImageUrl}
          onSearchImages={onSearchImages}
        />

        {/* 3. Variants / Sizes / Portions */}
        <div className="rounded-2xl border border-subtle bg-card-2/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-primary">
                Sizes / Portions (Variants)
              </p>
              <p className="text-[11px] text-secondary">
                Optional: e.g. Regular / Medium / Large for Pizza, or Quarter / Half / Full for Chowmein.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setVariants(VARIANT_PRESETS.pizza)}
              >
                + Pizza Sizes
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setVariants(VARIANT_PRESETS.portion)}
              >
                + Quarter/Half/Full
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setVariants((prev) => [
                    ...prev,
                    { name: "", price: "", isDefault: prev.length === 0, isAvailable: true },
                  ])
                }
              >
                + Custom
              </Button>
            </div>
          </div>

          {variants.length > 0 && (
            <div className="mt-3 flex flex-col gap-2">
              {variants.map((v, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-[minmax(0,1fr)_110px_auto] items-center gap-2"
                >
                  <input
                    type="text"
                    value={v.name}
                    placeholder="Size name (e.g. Medium)"
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, name: e.target.value } : row,
                        ),
                      )
                    }
                    className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                  />
                  <input
                    type="number"
                    min={0}
                    value={v.price}
                    placeholder="Price ₹"
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, price: e.target.value } : row,
                        ),
                      )
                    }
                    className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setVariants((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="rounded-lg px-2 py-1.5 text-xs text-secondary hover:bg-error/10 hover:text-error"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 4. Customization / Add-on Groups */}
        <div className="rounded-2xl border border-subtle bg-card-2/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-primary">
                Customizations &amp; Add-ons
              </p>
              <p className="text-[11px] text-secondary">
                Let customers pick crust, extra toppings, spicy level, extra onion, etc.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setGroups((prev) => [...prev, structuredClone(CUSTOMIZATION_PRESETS.style)])
                }
              >
                + Style (Steam/Fried/Kurkure)
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setGroups((prev) => [...prev, structuredClone(CUSTOMIZATION_PRESETS.crust)])
                }
              >
                + Crust
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setGroups((prev) => [...prev, structuredClone(CUSTOMIZATION_PRESETS.toppings)])
                }
              >
                + Toppings
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setGroups((prev) => [...prev, structuredClone(CUSTOMIZATION_PRESETS.spicy)])
                }
              >
                + Spicy
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setGroups((prev) => [...prev, structuredClone(CUSTOMIZATION_PRESETS.extras)])
                }
              >
                + Extras
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setGroups((prev) => [
                    ...prev,
                    {
                      name: "",
                      selectionType: "multiple",
                      required: false,
                      options: [{ name: "", price: 0, isDefault: false, isAvailable: true }],
                    },
                  ])
                }
              >
                + Custom Group
              </Button>
            </div>
          </div>

          {groups.length > 0 && (
            <div className="mt-3 flex flex-col gap-3">
              {groups.map((grp, gIdx) => (
                <div
                  key={gIdx}
                  className="rounded-xl border border-subtle bg-card p-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={grp.name}
                      placeholder="Group name (e.g. Extra Toppings)"
                      onChange={(e) =>
                        setGroups((prev) =>
                          prev.map((g, i) =>
                            i === gIdx ? { ...g, name: e.target.value } : g,
                          ),
                        )
                      }
                      className={cx(
                        inputBase,
                        inputState(false),
                        "h-9 min-w-[160px] flex-1 px-3 text-xs",
                      )}
                    />
                    <select
                      value={grp.selectionType}
                      onChange={(e) =>
                        setGroups((prev) =>
                          prev.map((g, i) =>
                            i === gIdx ? { ...g, selectionType: e.target.value } : g,
                          ),
                        )
                      }
                      className={cx(inputBase, inputState(false), "h-9 w-28 px-2 text-xs")}
                    >
                      <option value="single" className="bg-card text-primary">
                        Single
                      </option>
                      <option value="multiple" className="bg-card text-primary">
                        Multiple
                      </option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setGroups((prev) =>
                          prev.map((g, i) =>
                            i === gIdx ? { ...g, required: !g.required } : g,
                          ),
                        )
                      }
                      className={cx(
                        "h-9 rounded-lg border px-2.5 text-xs font-semibold",
                        grp.required
                          ? "border-accent/40 bg-accent/15 text-accent"
                          : "border-subtle bg-card-2 text-secondary",
                      )}
                    >
                      {grp.required ? "Required" : "Optional"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setGroups((prev) => prev.filter((_, i) => i !== gIdx))
                      }
                      className="rounded-lg px-2 py-1.5 text-xs text-secondary hover:bg-error/10 hover:text-error"
                    >
                      Remove
                    </button>
                  </div>

                  <div className="mt-2.5 flex flex-col gap-2">
                    {(grp.options ?? []).map((opt, oIdx) => (
                      <div
                        key={oIdx}
                        className="grid grid-cols-[minmax(0,1fr)_96px_auto] items-center gap-2"
                      >
                        <input
                          type="text"
                          value={opt.name}
                          placeholder="Option (e.g. Extra Cheese)"
                          onChange={(e) =>
                            setGroups((prev) =>
                              prev.map((g, i) =>
                                i === gIdx
                                  ? {
                                      ...g,
                                      options: g.options.map((o, oi) =>
                                        oi === oIdx ? { ...o, name: e.target.value } : o,
                                      ),
                                    }
                                  : g,
                              ),
                            )
                          }
                          className={cx(inputBase, inputState(false), "h-8 px-2.5 text-xs")}
                        />
                        <input
                          type="number"
                          min={0}
                          value={opt.price}
                          placeholder="+ ₹"
                          onChange={(e) =>
                            setGroups((prev) =>
                              prev.map((g, i) =>
                                i === gIdx
                                  ? {
                                      ...g,
                                      options: g.options.map((o, oi) =>
                                        oi === oIdx ? { ...o, price: e.target.value } : o,
                                      ),
                                    }
                                  : g,
                              ),
                            )
                          }
                          className={cx(inputBase, inputState(false), "h-8 px-2.5 text-xs")}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setGroups((prev) =>
                              prev.map((g, i) =>
                                i === gIdx
                                  ? {
                                      ...g,
                                      options: g.options.filter((_, oi) => oi !== oIdx),
                                    }
                                  : g,
                              ),
                            )
                          }
                          className="rounded-md px-2 py-1 text-xs text-secondary hover:text-error"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setGroups((prev) =>
                          prev.map((g, i) =>
                            i === gIdx
                              ? {
                                  ...g,
                                  options: [
                                    ...(g.options ?? []),
                                    { name: "", price: 0, isDefault: false, isAvailable: true },
                                  ],
                                }
                              : g,
                          ),
                        )
                      }
                      className="self-start text-xs font-semibold text-accent hover:underline"
                    >
                      + Add option
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 5. Combo Deal & Timed Offer */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-subtle bg-card-2/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-primary">Combo Deal</p>
                <p className="text-[11px] text-secondary">
                  Bundle multiple dishes into one meal deal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCombo((v) => !v)}
                className={cx(
                  "h-8 rounded-full border px-3 text-xs font-semibold",
                  isCombo
                    ? "border-accent/40 bg-accent/15 text-accent"
                    : "border-subtle bg-card text-secondary",
                )}
              >
                {isCombo ? "Combo On" : "Off"}
              </button>
            </div>

            {isCombo && (
              <div className="mt-3 flex flex-col gap-2.5">
                <div className="flex gap-2">
                  <select
                    value={comboPickId}
                    onChange={(e) => setComboPickId(e.target.value)}
                    className={cx(inputBase, inputState(false), "h-9 flex-1 px-3 text-xs")}
                  >
                    <option value="" className="bg-card text-primary">
                      Pick a dish to bundle…
                    </option>
                    {allItems
                      .filter((it) => it.id !== initial?.id)
                      .map((it) => (
                        <option key={it.id} value={it.id} className="bg-card text-primary">
                          {it.name} (₹{it.price})
                        </option>
                      ))}
                  </select>
                  <Button type="button" size="sm" variant="secondary" onClick={addComboDish}>
                    Add
                  </Button>
                </div>

                {comboItems.map((ci, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 rounded-xl border border-subtle bg-card px-3 py-2 text-xs"
                  >
                    <span className="truncate font-medium text-primary">
                      {ci.quantity}× {ci.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setComboItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-secondary hover:text-error"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-subtle bg-card-2/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-primary">
                  Timed Offer / Discount
                </p>
                <p className="text-[11px] text-secondary">
                  e.g. ₹{previewBase} with {discountValue || 0}
                  {discountType === "percentage" ? "%" : "₹"} off → Grab it at ₹{previewFinal}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDiscountEnabled((v) => !v)}
                className={cx(
                  "h-8 rounded-full border px-3 text-xs font-semibold",
                  discountEnabled
                    ? "border-success/40 bg-success/15 text-success"
                    : "border-subtle bg-card text-secondary",
                )}
              >
                {discountEnabled ? "Offer Active" : "Off"}
              </button>
            </div>

            {discountEnabled && (
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value)}
                  className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                >
                  <option value="percentage" className="bg-card text-primary">
                    Percentage (%)
                  </option>
                  <option value="flat" className="bg-card text-primary">
                    Flat amount (₹)
                  </option>
                </select>
                <input
                  type="number"
                  min={0}
                  max={discountType === "percentage" ? 100 : undefined}
                  value={discountValue}
                  placeholder="30"
                  onChange={(e) => setDiscountValue(e.target.value)}
                  className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                />
                <input
                  type="text"
                  value={discountLabel}
                  placeholder={`Promo badge (e.g. Grab it at ₹${previewFinal})`}
                  onChange={(e) => setDiscountLabel(e.target.value)}
                  className={cx(inputBase, inputState(false), "col-span-2 h-9 px-3 text-xs")}
                />
                <div>
                  <label className="mb-1 block text-[10px] text-secondary">
                    Starts at (optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                    className={cx(inputBase, inputState(false), "h-9 px-2.5 text-xs")}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-secondary">
                    Ends at (optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                    className={cx(inputBase, inputState(false), "h-9 px-2.5 text-xs")}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Inventory Auto-Deduction */}
          <div className="rounded-xl border border-subtle bg-card-2/50 p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-primary">
                  Inventory Auto-Deduction (Stock / Recipe Link)
                </p>
                <p className="text-[11px] text-secondary">
                  Automatically deducts linked stock when an order is placed (supports pack &amp; ml/l/g/kg conversion).
                </p>
              </div>
            </div>

            {inventoryItems.length === 0 ? (
              <p className="text-[11px] text-secondary">
                No inventory items found in this branch yet. Add items in Inventory first.
              </p>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <select
                    value={ingPickId}
                    onChange={(e) => setIngPickId(e.target.value)}
                    className={cx(inputBase, inputState(false), "h-9 flex-1 px-2.5 text-xs")}
                  >
                    <option value="">Select inventory item to link…</option>
                    {inventoryItems.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.name} ({inv.currentStock} {inv.unit}
                        {inv.packUnit ? `, ${inv.packSize} ${inv.packUnit}/${inv.unit}` : ""})
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const picked = inventoryItems.find((i) => i.id === ingPickId);
                      if (!picked) return;
                      setIngredients((prev) => [
                        ...prev,
                        {
                          inventoryItemId: picked.id,
                          name: picked.name,
                          quantityPerUnit: "1",
                          unit: picked.unit,
                          variantName: "",
                          customizationOption: "",
                        },
                      ]);
                      setIngPickId("");
                    }}
                  >
                    + Link Stock
                  </Button>
                </div>

                {ingredients.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {ingredients.map((ing, idx) => {
                      const targetValue = ing.variantName
                        ? `v:${ing.variantName}`
                        : ing.customizationOption
                          ? `c:${ing.customizationOption}`
                          : "all";
                      const customOptions = groups.flatMap((g) =>
                        (g.options || [])
                          .map((o) => (o.name || "").trim())
                          .filter(Boolean)
                          .map((optName) => ({
                            group: g.name || "Option",
                            name: optName,
                          })),
                      );
                      return (
                        <div
                          key={`${ing.inventoryItemId}-${idx}`}
                          className="flex flex-wrap items-center gap-2 rounded-lg border border-subtle bg-card px-2.5 py-2 text-xs"
                        >
                          <span className="min-w-[110px] flex-1 font-medium text-primary">
                            {ing.name || "Inventory Item"}
                          </span>
                          <select
                            value={targetValue}
                            onChange={(e) => {
                              const val = e.target.value;
                              setIngredients((prev) =>
                                prev.map((row, i) => {
                                  if (i !== idx) return row;
                                  if (val.startsWith("v:")) {
                                    return { ...row, variantName: val.slice(2), customizationOption: "" };
                                  }
                                  if (val.startsWith("c:")) {
                                    return { ...row, variantName: "", customizationOption: val.slice(2) };
                                  }
                                  return { ...row, variantName: "", customizationOption: "" };
                                }),
                              );
                            }}
                            className={cx(inputBase, inputState(false), "h-8 max-w-[170px] px-2 text-xs")}
                          >
                            <option value="all">Always (all orders)</option>
                            {variants
                              .filter((v) => v.name?.trim())
                              .map((v) => (
                                <option key={`v:${v.name}`} value={`v:${v.name.trim()}`}>
                                  Variant: {v.name.trim()}
                                </option>
                              ))}
                            {customOptions.map((opt) => (
                              <option key={`c:${opt.group}:${opt.name}`} value={`c:${opt.name}`}>
                                Option: {opt.name}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min="0.001"
                            step="any"
                            value={ing.quantityPerUnit}
                            onChange={(e) =>
                              setIngredients((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, quantityPerUnit: e.target.value } : row,
                                ),
                              )
                            }
                            className={cx(inputBase, inputState(false), "h-8 w-20 px-2 text-xs")}
                          />
                          <select
                            value={ing.unit || "pcs"}
                            onChange={(e) =>
                              setIngredients((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, unit: e.target.value } : row,
                                ),
                              )
                            }
                            className={cx(inputBase, inputState(false), "h-8 w-20 px-2 text-xs")}
                          >
                            {["pkt", "pcs", "box", "ml", "l", "g", "kg"].map((u) => (
                              <option key={u} value={u}>{u}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              setIngredients((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-xs font-semibold text-error hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-subtle pt-4">
          <button
            type="button"
            onClick={() => setIsAvailable((v) => !v)}
            className={cx(
              "rounded-full border px-3.5 py-1.5 text-xs font-semibold",
              isAvailable
                ? "border-success/30 bg-success/10 text-success"
                : "border-subtle bg-card-2 text-secondary",
            )}
          >
            {isAvailable ? "Available for ordering" : "Marked out of stock"}
          </button>

          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {initial ? "Save changes" : "Add to menu"}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
