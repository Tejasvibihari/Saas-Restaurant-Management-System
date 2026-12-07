import { useEffect, useState } from "react";
import Button from "../../../components/ui/Button";
import Modal from "../../../components/ui/Modal";
import apiClient from "../../../lib/apiClient";

export default function CartModal({
  open,
  qrToken,
  cart,
  activeOrder,
  savedProfile,
  requiresLocation = false,
  locationState,
  onRequestLocation,
  onUpdateQty,
  onClear,
  onPlaceOrder,
  onClose,
}) {
  const [customerName, setCustomerName] = useState(savedProfile?.name || "");
  const [customerPhone, setCustomerPhone] = useState(savedProfile?.phone || "");
  const [customerNote, setCustomerNote] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    if (savedProfile?.name) setCustomerName(savedProfile.name);
    if (savedProfile?.phone) {
      const digits = String(savedProfile.phone).replace(/\D/g, "");
      setCustomerPhone(digits.length > 10 ? digits.slice(-10) : digits);
    }
    setError("");
    if (requiresLocation && locationState?.status === "idle") {
      onRequestLocation?.().catch(() => {});
    }
  }, [
    open,
    savedProfile?.name,
    savedProfile?.phone,
    requiresLocation,
    locationState?.status,
    onRequestLocation,
  ]);

  const total = cart.reduce((sum, it) => sum + it.unitPrice * it.quantity, 0);
  const finalEstimate = Math.max(0, total - couponDiscount);

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError("Enter a coupon code.");
      return;
    }
    setCouponError("");
    setCouponBusy(true);
    try {
      const res = await apiClient.post("/api/v1/public/orders/validate-coupon", {
        qrToken,
        code,
        subtotal: total,
        customerPhone: customerPhone.replace(/\D/g, ""),
      });
      setAppliedCoupon(res?.coupon ?? { code });
      setCouponDiscount(Number(res?.discountAmount) || 0);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponDiscount(0);
      setCouponError(err?.message || "Invalid coupon code.");
    } finally {
      setCouponBusy(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponDiscount(0);
    setCouponInput("");
    setCouponError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (cart.length === 0) return;

    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.replace(/\D/g, "");

    if (!activeOrder) {
      if (!cleanName) {
        setError("Please enter your name.");
        return;
      }
      if (!cleanPhone || cleanPhone.length < 10) {
        setError("Please enter a valid 10-digit mobile number.");
        return;
      }
    }

    setError("");
    setSubmitting(true);
    try {
      await onPlaceOrder({
        items: cart.map((c) => ({
          menuItemId: c.menuItemId,
          variantName: c.variantName,
          customizations: c.customizations,
          quantity: c.quantity,
          notes: c.notes,
        })),
        customerName: cleanName,
        customerPhone: cleanPhone,
        customerNote: customerNote.trim(),
        ...(appliedCoupon?.code ? { couponCode: appliedCoupon.code } : {}),
      });
      onClose?.();
    } catch (err) {
      setError(err?.message || "Could not place order.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!submitting}
      title={activeOrder ? `Add to Order ${activeOrder.orderNumber}` : "Your Cart"}
      description={
        activeOrder
          ? "These items will be added to your current table session."
          : "Enter your name & mobile number to place your order."
      }
      size="md"
    >
      {cart.length === 0 ? (
        <p className="py-6 text-center text-sm opacity-75">
          Your cart is empty. Add dishes from the menu!
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2.5">
            {cart.map((item) => (
              <div
                key={item.cartKey}
                className="flex items-start justify-between gap-3 rounded-2xl border border-black/10 p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">{item.name}</p>
                  {item.variantName && (
                    <p className="text-[11px] opacity-75">Size: {item.variantName}</p>
                  )}
                  {item.customizations?.length > 0 && (
                    <p className="text-[11px] opacity-75">
                      {item.customizations
                        .map((g) => `${g.groupName}: ${g.optionNames.join(", ")}`)
                        .join(" · ")}
                    </p>
                  )}
                  {item.notes && (
                    <p className="text-[11px] italic opacity-65">Note: {item.notes}</p>
                  )}
                  <p
                    className="mt-1 text-xs font-bold"
                    style={{ color: "var(--cust-primary)" }}
                  >
                    ₹{item.unitPrice * item.quantity}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 rounded-full border border-black/15 px-1.5 py-0.5">
                  <button
                    type="button"
                    onClick={() => onUpdateQty(item.cartKey, item.quantity - 1)}
                    className="flex size-6 items-center justify-center rounded-full text-xs font-bold hover:bg-black/5"
                  >
                    −
                  </button>
                  <span className="w-5 text-center text-xs font-bold">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateQty(item.cartKey, item.quantity + 1)}
                    className="flex size-6 items-center justify-center rounded-full text-xs font-bold hover:bg-black/5"
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>

          {!activeOrder && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold opacity-75">
                  Your Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Rahul Kumar"
                  className="h-10 w-full rounded-2xl border border-black/15 bg-transparent px-3.5 text-xs outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold opacity-75">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  inputMode="numeric"
                  maxLength={10}
                  value={customerPhone}
                  onChange={(e) =>
                    setCustomerPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                  }
                  placeholder="9876543210"
                  className="h-10 w-full rounded-2xl border border-black/15 bg-transparent px-3.5 text-xs outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-[11px] font-semibold opacity-75">
              Order Note (optional)
            </label>
            <input
              type="text"
              value={customerNote}
              onChange={(e) => setCustomerNote(e.target.value)}
              placeholder="Any special request for the kitchen?"
              className="h-10 w-full rounded-2xl border border-black/15 bg-transparent px-3.5 text-xs outline-none"
            />
          </div>

          <div className="flex flex-col gap-2 rounded-2xl border border-black/10 p-3">
            <p className="text-[11px] font-semibold opacity-80">Have a Coupon?</p>
            {appliedCoupon ? (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700">
                <span className="font-bold">
                  {appliedCoupon.code} applied · You save ₹{couponDiscount}
                </span>
                <button
                  type="button"
                  onClick={handleRemoveCoupon}
                  className="font-semibold underline"
                >
                  Remove
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => {
                    setCouponInput(e.target.value.toUpperCase());
                    setCouponError("");
                  }}
                  placeholder="Enter code (e.g. SAVE20)"
                  className="h-9 flex-1 rounded-xl border border-black/15 bg-transparent px-3 font-mono text-xs uppercase outline-none"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={couponBusy}
                  onClick={handleApplyCoupon}
                >
                  Apply
                </Button>
              </div>
            )}
            {couponError && (
              <p className="text-[11px] font-medium text-red-600">{couponError}</p>
            )}
          </div>

          {requiresLocation && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/10 bg-black/[0.03] px-3.5 py-2.5 text-xs">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {locationState?.status === "granted"
                    ? "Table location verified"
                    : locationState?.status === "requesting"
                      ? "Checking your table location…"
                      : "Table location required"}
                </p>
                {locationState?.error && (
                  <p className="mt-0.5 text-[11px] text-red-600">
                    {locationState.error}{" "}
                    {typeof window !== "undefined" && !window.isSecureContext
                      ? "(Open via HTTPS or localhost for GPS access.)"
                      : "(Enable Location in browser site settings and tap Allow.)"}
                  </p>
                )}
              </div>
              {locationState?.status !== "granted" && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={locationState?.status === "requesting"}
                  onClick={() => onRequestLocation?.().catch(() => {})}
                >
                  Allow Location
                </Button>
              )}
            </div>
          )}

          {error && <p className="text-xs font-medium text-red-600">{error}</p>}

          <div className="flex items-center justify-between border-t border-black/10 pt-3">
            <div>
              <p className="text-[11px] opacity-70">
                {couponDiscount > 0 ? `Subtotal ₹${total} · Discount -₹${couponDiscount}` : "Cart Total"}
              </p>
              <p
                className="text-lg font-extrabold"
                style={{ color: "var(--cust-primary)" }}
              >
                ₹{finalEstimate}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={onClear} disabled={submitting}>
                Clear
              </Button>
              <Button type="submit" size="md" loading={submitting}>
                {activeOrder ? "Add to Order" : "Place Order"}
              </Button>
            </div>
          </div>
        </form>
      )}
    </Modal>
  );
}
