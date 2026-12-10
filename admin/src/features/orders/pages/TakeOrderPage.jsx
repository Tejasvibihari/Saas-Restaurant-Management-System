import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import apiClient, { resolveMediaUrl } from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import useAuth from "../../auth/hooks/useAuth";

function getOfferPrice(price, discount) {
  if (!discount?.enabled || !discount.value) return price;
  const now = Date.now();
  if (discount.startsAt && now < new Date(discount.startsAt).getTime()) return price;
  if (discount.endsAt && now > new Date(discount.endsAt).getTime()) return price;
  if (discount.type === "percentage") {
    return Math.max(0, Math.round(price * (1 - discount.value / 100)));
  }
  return Math.max(0, price - discount.value);
}

function getDisplayPrice(item) {
  const variants = Array.isArray(item.variants) ? item.variants : [];
  const base =
    variants.length > 0
      ? (variants.find((v) => v.isDefault) ?? variants[0]).price
      : item.price ?? 0;
  return getOfferPrice(base, item.discount);
}

function formatCurrency(val) {
  const n = Number(val) || 0;
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export default function TakeOrderPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const canApplyDiscount =
    user?.userType === "admin" ||
    user?.userType === "branch_manager" ||
    (!user?.userType && user?.role === "admin") ||
    user?.role === "cashier" ||
    (Array.isArray(user?.permissions) &&
      (user.permissions.includes("*") || user.permissions.includes("billing.collect")));

  const [branchId, setBranchId] = useState("");
  const [context, setContext] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedTable, setSelectedTable] = useState(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState("all");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState([]);
  const cartRef = useRef(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerNote, setCustomerNote] = useState("");
  const [discountType, setDiscountType] = useState("percentage");
  const [discountValue, setDiscountValue] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  // Variant / customization modal state
  const [optionItem, setOptionItem] = useState(null);
  const [optionVariant, setOptionVariant] = useState("");
  const [optionCustomizations, setOptionCustomizations] = useState({});
  const [optionNotes, setOptionNotes] = useState("");

  const loadContext = useCallback(async (targetBranchId = branchId) => {
    setLoading(true);
    setError("");
    try {
      const qs = targetBranchId
        ? `?branchId=${encodeURIComponent(targetBranchId)}`
        : "";
      const res = await apiClient.get(`/api/v1/admin/orders/pos-context${qs}`);
      setContext(res);
      if (!targetBranchId && res?.selectedBranch?.id) {
        setBranchId(res.selectedBranch.id);
      }
    } catch (err) {
      setError(err?.message || "Couldn't load tables and menu.");
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  const branches = context?.branches ?? [];
  const availableTables = context?.availableTables ?? [];
  const occupiedTables = context?.occupiedTables ?? [];
  const categories = context?.categories ?? [];
  const items = useMemo(() => context?.items ?? [], [context]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategoryId !== "all" && item.categoryId !== selectedCategoryId) {
        return false;
      }
      if (q) {
        const hay = `${item.name} ${item.category} ${item.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedCategoryId, search]);

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.unitPrice * entry.quantity, 0),
    [cart],
  );
  // How many of each dish are in the cart (all sizes / add-ons together).
  const qtyByItem = useMemo(() => {
    const map = new Map();
    for (const c of cart) map.set(c.menuItemId, (map.get(c.menuItemId) ?? 0) + c.quantity);
    return map;
  }, [cart]);
  const cartCount = useMemo(() => cart.reduce((sum, c) => sum + c.quantity, 0), [cart]);

  const scrollToCart = () => {
    cartRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const manualDiscountAmount = useMemo(() => {
    const val = Number(discountValue) || 0;
    if (!canApplyDiscount || val <= 0) return 0;
    return discountType === "percentage"
      ? Math.round((cartSubtotal * Math.min(100, val)) / 100)
      : Math.min(cartSubtotal, val);
  }, [canApplyDiscount, discountType, discountValue, cartSubtotal]);

  const openItemPicker = (item) => {
    const variants = Array.isArray(item.variants) ? item.variants : [];
    const groups = Array.isArray(item.customizationGroups)
      ? item.customizationGroups
      : [];

    if (variants.length === 0 && groups.length === 0) {
      const unitPrice = getDisplayPrice(item);
      setCart((prev) => {
        const key = `${item.id}::`;
        const idx = prev.findIndex((c) => c.key === key);
        if (idx >= 0) {
          return prev.map((c, i) =>
            i === idx ? { ...c, quantity: c.quantity + 1 } : c,
          );
        }
        return [
          ...prev,
          {
            key,
            menuItemId: item.id,
            name: item.name,
            variantName: "",
            customizations: [],
            unitPrice,
            quantity: 1,
            notes: "",
          },
        ];
      });
      return;
    }

    const defVariant = variants.find((v) => v.isDefault) ?? variants[0];
    const initCustom = {};
    for (const g of groups) {
      const defs = (g.options ?? []).filter((o) => o.isDefault).map((o) => o.name);
      initCustom[g.name] = defs;
    }
    setOptionItem(item);
    setOptionVariant(defVariant?.name || "");
    setOptionCustomizations(initCustom);
    setOptionNotes("");
  };

  const confirmOptionItem = () => {
    if (!optionItem) return;
    const variants = Array.isArray(optionItem.variants) ? optionItem.variants : [];
    const chosenVar = variants.find((v) => v.name === optionVariant) ?? variants[0];
    const base = chosenVar ? chosenVar.price : optionItem.price ?? 0;
    const discounted = getOfferPrice(base, optionItem.discount);

    let extra = 0;
    const customizations = [];
    for (const group of optionItem.customizationGroups ?? []) {
      const chosen = optionCustomizations[group.name] ?? [];
      if (group.required && chosen.length === 0) {
        setSubmitError(`Please select "${group.name}" for ${optionItem.name}.`);
        return;
      }
      if (chosen.length > 0) {
        for (const optName of chosen) {
          const opt = (group.options ?? []).find((o) => o.name === optName);
          if (opt) extra += Number(opt.price) || 0;
        }
        customizations.push({ groupName: group.name, optionNames: chosen });
      }
    }

    const unitPrice = discounted + extra;
    const key = `${optionItem.id}:${chosenVar?.name || ""}:${JSON.stringify(customizations)}:${optionNotes.trim()}`;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === key);
      if (idx >= 0) {
        return prev.map((c, i) =>
          i === idx ? { ...c, quantity: c.quantity + 1 } : c,
        );
      }
      return [
        ...prev,
        {
          key,
          menuItemId: optionItem.id,
          name: optionItem.name,
          variantName: chosenVar?.name || "",
          customizations,
          unitPrice,
          quantity: 1,
          notes: optionNotes.trim(),
        },
      ];
    });
    setOptionItem(null);
    setSubmitError("");
  };

  const updateCartQty = (key, delta) => {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0),
    );
  };

  /** "−" on a dish card: removes one of the most recently added entry for it. */
  const decrementItem = (itemId) => {
    setCart((prev) => {
      let idx = -1;
      for (let i = prev.length - 1; i >= 0; i--) {
        if (prev[i].menuItemId === itemId) {
          idx = i;
          break;
        }
      }
      if (idx < 0) return prev;
      return prev
        .map((c, i) => (i === idx ? { ...c, quantity: c.quantity - 1 } : c))
        .filter((c) => c.quantity > 0);
    });
  };

  const handlePlaceOrder = async () => {
    if (!selectedTable || cart.length === 0) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      await apiClient.post("/api/v1/admin/orders/manual", {
        branchId,
        tableId: selectedTable.id,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerNote: customerNote.trim(),
        ...(canApplyDiscount && Number(discountValue) > 0
          ? { discountType, discountValue: Number(discountValue) }
          : {}),
        items: cart.map((c) => ({
          menuItemId: c.menuItemId,
          variantName: c.variantName,
          customizations: c.customizations,
          quantity: c.quantity,
          notes: c.notes,
        })),
      });
      window.dispatchEvent(new CustomEvent("rms:orders-updated"));
      navigate("/orders");
    } catch (err) {
      setSubmitError(err?.message || "Couldn't place order.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Take Order"
        description={
          selectedTable
            ? `Taking order for Table ${selectedTable.tableNumber}${selectedTable.activeOrder ? ` (adding to ${selectedTable.activeOrder.orderNumber})` : ""}.`
            : "Select an available table below (or an occupied table at the bottom to add more items)."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {branches.length > 1 && !selectedTable && (
              <select
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  loadContext(e.target.value);
                }}
                aria-label="Select branch"
                className="h-9 rounded-full border border-subtle bg-card px-3 text-xs font-medium text-primary outline-none"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} {b.isMainBranch ? "(Main)" : ""}
                  </option>
                ))}
              </select>
            )}
            {selectedTable && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSelectedTable(null);
                  setCart([]);
                  setSubmitError("");
                }}
              >
                Change Table
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => loadContext()}>
              Refresh
            </Button>
          </div>
        }
      />

      {loading && !context ? (
        <DashboardCard className="flex items-center justify-center py-16">
          <Spinner size="md" />
        </DashboardCard>
      ) : error && !context ? (
        <DashboardCard>
          <p className="text-sm font-semibold text-error">{error}</p>
        </DashboardCard>
      ) : !selectedTable ? (
        <div className="flex flex-col gap-6">
          {/* Available Tables */}
          <DashboardCard className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-primary">
                  Available Tables ({availableTables.length})
                </h2>
                <p className="text-xs text-secondary">
                  Tables with no active running order. Tap a table to start taking an order.
                </p>
              </div>
              <StatusBadge variant="success" dot>
                Ready
              </StatusBadge>
            </div>

            {availableTables.length === 0 ? (
              <p className="rounded-xl border border-dashed border-subtle bg-card-2 px-4 py-6 text-center text-xs text-secondary">
                All dine-in tables currently have active orders. You can add items to an occupied table below.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                {availableTables.map((table) => (
                  <button
                    key={table.id}
                    type="button"
                    onClick={() => {
                      setSelectedTable(table);
                      setCustomerName("");
                      setCustomerPhone("");
                    }}
                    className="flex flex-col items-start gap-2 rounded-2xl border border-subtle bg-card-2 p-4 text-left transition-all hover:border-accent hover:bg-elevated"
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="text-base font-bold text-primary">
                        Table {table.tableNumber}
                      </span>
                      <span className="size-2.5 rounded-full bg-success" />
                    </div>
                    <p className="text-xs text-secondary">
                      {table.area} · {table.capacity} seats
                    </p>
                    <span className="mt-1 text-[11px] font-semibold text-accent">
                      Tap to take order →
                    </span>
                  </button>
                ))}
              </div>
            )}
          </DashboardCard>

          {/* Occupied Tables at the Bottom */}
          {occupiedTables.length > 0 && (
            <DashboardCard className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-primary">
                    Occupied Tables ({occupiedTables.length})
                  </h2>
                  <p className="text-xs text-secondary">
                    Tables with an active order running. Select one to add more items to the existing order.
                  </p>
                </div>
                <StatusBadge variant="warning" dot>
                  Active Orders
                </StatusBadge>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                {occupiedTables.map((table) => (
                  <button
                    key={table.id}
                    type="button"
                    onClick={() => {
                      setSelectedTable(table);
                      setCustomerName(table.activeOrder?.customerName || "");
                      setCustomerPhone(table.activeOrder?.customerPhone || "");
                    }}
                    className="flex flex-col items-start gap-1.5 rounded-2xl border border-warning/40 bg-warning/5 p-4 text-left transition-all hover:border-warning hover:bg-warning/10"
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="text-base font-bold text-primary">
                        Table {table.tableNumber}
                      </span>
                      <StatusBadge variant="warning">
                        {table.activeOrder?.status}
                      </StatusBadge>
                    </div>
                    <p className="text-xs font-semibold text-primary">
                      {table.activeOrder?.orderNumber}
                    </p>
                    <p className="text-[11px] text-secondary">
                      {table.activeOrder?.itemCount} items ·{" "}
                      {formatCurrency(table.activeOrder?.totalAmount)}
                    </p>
                    <span className="mt-1 text-[11px] font-semibold text-accent">
                      + Add items →
                    </span>
                  </button>
                ))}
              </div>
            </DashboardCard>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
          {/* Left: Menu (most frequently ordered items at top) */}
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Icon
                  name="search"
                  className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search dishes…"
                  className={cx(inputBase, inputState(false), "h-11 pl-10 pr-4")}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategoryId("all")}
                className={cx(
                  "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  selectedCategoryId === "all"
                    ? "border-accent/50 bg-accent/15 text-accent"
                    : "border-subtle bg-card text-secondary hover:text-primary",
                )}
              >
                Most Frequent &amp; All
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={cx(
                    "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                    selectedCategoryId === cat.id
                      ? "border-accent/50 bg-accent/15 text-accent"
                      : "border-subtle bg-card text-secondary hover:text-primary",
                  )}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredItems.map((item) => {
                const price = getDisplayPrice(item);
                const imgSrc = resolveMediaUrl(item.imageUrl);
                const qty = qtyByItem.get(item.id) ?? 0;
                return (
                  <DashboardCard
                    key={item.id}
                    padding="none"
                    className="flex flex-col overflow-hidden"
                  >
                    {imgSrc && (
                      <div className="relative aspect-[16/9] w-full bg-card-2">
                        <img
                          src={imgSrc}
                          alt={item.name}
                          className="size-full object-cover"
                        />
                        {item.orderCount > 0 && (
                          <span className="absolute left-2.5 top-2.5 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                            Popular · {item.orderCount}×
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex flex-1 flex-col gap-2 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-primary">
                            {item.name}
                          </p>
                          {!imgSrc && item.orderCount > 0 && (
                            <p className="text-[10px] font-semibold text-accent">
                              Popular · Ordered {item.orderCount}×
                            </p>
                          )}
                          {item.category && (
                            <p className="text-[11px] text-secondary">{item.category}</p>
                          )}
                        </div>
                        <span className="shrink-0 text-sm font-bold text-primary">
                          {formatCurrency(price)}
                        </span>
                      </div>

                      <div className="mt-auto pt-2">
                        {qty === 0 ? (
                          <Button
                            size="sm"
                            className="w-full"
                            onClick={() => openItemPicker(item)}
                          >
                            + Add
                          </Button>
                        ) : (
                          <div className="flex h-9 w-full items-center justify-between overflow-hidden rounded-full border border-accent/50 bg-accent/10">
                            <button
                              type="button"
                              aria-label={`Remove one ${item.name}`}
                              onClick={() => decrementItem(item.id)}
                              className="m-1 flex h-7 w-10 items-center justify-center rounded-full bg-accent text-base font-bold leading-none text-white transition-transform hover:brightness-110 active:scale-95"
                            >
                              −
                            </button>
                            <span
                              aria-live="polite"
                              className="text-sm font-bold text-primary"
                            >
                              {qty} added
                            </span>
                            <button
                              type="button"
                              aria-label={`Add one more ${item.name}`}
                              onClick={() => openItemPicker(item)}
                              className="m-1 flex h-7 w-10 items-center justify-center rounded-full bg-accent text-base font-bold leading-none text-white transition-transform hover:brightness-110 active:scale-95"
                            >
                              +
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </DashboardCard>
                );
              })}
            </div>
          </div>

          {/* Right: Order Cart + Optional Customer Info */}
          <DashboardCard
            ref={cartRef}
            className="flex h-fit scroll-mt-20 flex-col gap-4 lg:sticky lg:top-20"
          >
            <div className="flex items-center justify-between border-b border-subtle pb-3">
              <div>
                <h2 className="text-base font-bold text-primary">
                  Table {selectedTable.tableNumber} Order
                </h2>
                <p className="text-xs text-secondary">
                  {selectedTable.activeOrder
                    ? `Adding to ${selectedTable.activeOrder.orderNumber}`
                    : "New dine-in order"}
                </p>
              </div>
              <StatusBadge variant={selectedTable.activeOrder ? "warning" : "success"}>
                {selectedTable.activeOrder ? "Active Table" : "Available"}
              </StatusBadge>
            </div>

            {/* Optional Customer Name & Phone */}
            <div className="flex flex-col gap-2.5 rounded-xl border border-subtle bg-card-2 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                Guest Details (Optional)
              </p>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer name (optional)"
                className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
              />
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Mobile number (optional)"
                className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
              />
              <input
                type="text"
                value={customerNote}
                onChange={(e) => setCustomerNote(e.target.value)}
                placeholder="Kitchen note (optional)"
                className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
              />
            </div>

            {/* Cart Items */}
            {cart.length === 0 ? (
              <p className="py-6 text-center text-xs text-secondary">
                Tap dishes from the menu to add them to this order.
              </p>
            ) : (
              <div className="flex max-h-72 flex-col gap-2 overflow-y-auto pr-1">
                {cart.map((c) => (
                  <div
                    key={c.key}
                    className="flex items-center justify-between gap-2 rounded-xl border border-subtle bg-card-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-primary">
                        {c.name}
                        {c.variantName ? ` (${c.variantName})` : ""}
                      </p>
                      <p className="text-[11px] text-secondary">
                        {formatCurrency(c.unitPrice)} each
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateCartQty(c.key, -1)}
                        className="flex size-7 items-center justify-center rounded-lg border border-subtle bg-card text-primary hover:bg-elevated"
                      >
                        -
                      </button>
                      <span className="w-5 text-center font-bold text-primary">
                        {c.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(c.key, 1)}
                        className="flex size-7 items-center justify-center rounded-lg border border-subtle bg-card text-primary hover:bg-elevated"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {canApplyDiscount && cart.length > 0 && (
              <div className="flex flex-col gap-2 rounded-xl border border-subtle bg-card-2 p-3 text-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                  Manual Discount (Optional)
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setDiscountType("percentage")}
                    className={cx(
                      "flex-1 rounded-lg border px-2 py-1.5 font-semibold",
                      discountType === "percentage"
                        ? "border-accent bg-accent/15 text-accent"
                        : "border-subtle bg-card text-secondary",
                    )}
                  >
                    % Percent
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiscountType("flat")}
                    className={cx(
                      "flex-1 rounded-lg border px-2 py-1.5 font-semibold",
                      discountType === "flat"
                        ? "border-accent bg-accent/15 text-accent"
                        : "border-subtle bg-card text-secondary",
                    )}
                  >
                    ₹ Flat
                  </button>
                </div>
                <input
                  type="number"
                  min="0"
                  max={discountType === "percentage" ? "100" : undefined}
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  placeholder={discountType === "percentage" ? "Discount %" : "Discount ₹"}
                  className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                />
              </div>
            )}

            {submitError && <p className="text-xs font-semibold text-error">{submitError}</p>}

            <div className="border-t border-subtle pt-3">
              {manualDiscountAmount > 0 && (
                <div className="mb-1 flex items-center justify-between text-xs font-semibold text-success">
                  <span>Manual Discount</span>
                  <span>-{formatCurrency(manualDiscountAmount)}</span>
                </div>
              )}
              <div className="mb-3 flex items-center justify-between text-sm font-bold text-primary">
                <span>Items Subtotal</span>
                <span>{formatCurrency(Math.max(0, cartSubtotal - manualDiscountAmount))}</span>
              </div>
              <Button
                className="w-full"
                disabled={cart.length === 0}
                loading={submitting}
                onClick={handlePlaceOrder}
              >
                {selectedTable.activeOrder ? "Add Items to Order" : "Place Order"}
              </Button>
            </div>
          </DashboardCard>

          {/* Mobile: floating bar to jump to the cart (cart sits below the menu) */}
          {cartCount > 0 && (
            <>
              <div aria-hidden="true" className="h-20 lg:hidden" />
              <div className="fixed inset-x-3 bottom-3 z-30 lg:hidden">
                <button
                  type="button"
                  onClick={scrollToCart}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl bg-accent px-4 py-3 text-left text-white shadow-lg shadow-black/30 active:scale-[0.99]"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-xl bg-white/20">
                      <Icon name="cart" className="size-5" />
                    </span>
                    <span>
                      <span className="block text-sm font-bold">
                        {cartCount} item{cartCount === 1 ? "" : "s"} ·{" "}
                        {formatCurrency(Math.max(0, cartSubtotal - manualDiscountAmount))}
                      </span>
                      <span className="block text-[11px] opacity-90">
                        Table {selectedTable.tableNumber}
                      </span>
                    </span>
                  </span>
                  <span className="flex items-center gap-1 text-sm font-semibold">
                    View cart
                    <Icon name="arrowRight" className="size-4" />
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Variant & Customization Modal */}
      {optionItem && (
        <Modal open={Boolean(optionItem)} onClose={() => setOptionItem(null)} size="sm">
          <div className="flex items-center justify-between border-b border-subtle px-5 py-3.5">
            <h3 className="text-sm font-bold text-primary">{optionItem.name}</h3>
            <button
              type="button"
              onClick={() => setOptionItem(null)}
              className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2"
            >
              <Icon name="close" className="size-4" />
            </button>
          </div>
          <div className="flex flex-col gap-4 p-5 text-xs">
            {(optionItem.variants ?? []).length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="font-semibold text-primary">Choose Size / Variant</p>
                <div className="flex flex-wrap gap-2">
                  {optionItem.variants
                    .filter((v) => v.isAvailable !== false)
                    .map((v) => (
                      <button
                        key={v.name}
                        type="button"
                        onClick={() => setOptionVariant(v.name)}
                        className={cx(
                          "rounded-xl border px-3 py-2 font-semibold",
                          optionVariant === v.name
                            ? "border-accent bg-accent/15 text-accent"
                            : "border-subtle bg-card-2 text-primary",
                        )}
                      >
                        {v.name} · {formatCurrency(getOfferPrice(v.price, optionItem.discount))}
                      </button>
                    ))}
                </div>
              </div>
            )}

            {(optionItem.customizationGroups ?? []).map((group) => {
              const selected = optionCustomizations[group.name] ?? [];
              return (
                <div key={group.name} className="flex flex-col gap-2">
                  <p className="font-semibold text-primary">
                    {group.name} {group.required ? "*" : ""}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(group.options ?? [])
                      .filter((o) => o.isAvailable !== false)
                      .map((opt) => {
                        const active = selected.includes(opt.name);
                        return (
                          <button
                            key={opt.name}
                            type="button"
                            onClick={() => {
                              setOptionCustomizations((prev) => {
                                const cur = prev[group.name] ?? [];
                                if (group.selectionType === "single") {
                                  return { ...prev, [group.name]: [opt.name] };
                                }
                                return {
                                  ...prev,
                                  [group.name]: cur.includes(opt.name)
                                    ? cur.filter((x) => x !== opt.name)
                                    : [...cur, opt.name],
                                };
                              });
                            }}
                            className={cx(
                              "rounded-xl border px-3 py-1.5 font-medium",
                              active
                                ? "border-accent bg-accent/15 text-accent"
                                : "border-subtle bg-card-2 text-secondary",
                            )}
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

            <input
              type="text"
              value={optionNotes}
              onChange={(e) => setOptionNotes(e.target.value)}
              placeholder="Special dish note (optional)"
              className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
            />

            <Button className="w-full" onClick={confirmOptionItem}>
              Add to Order
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
