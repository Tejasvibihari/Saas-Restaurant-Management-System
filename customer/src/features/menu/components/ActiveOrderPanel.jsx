import { useState } from "react";
import Alert from "../../../components/ui/Alert";
import Button from "../../../components/ui/Button";
import Card from "../../../components/ui/Card";
import StatusBadge from "../../../components/ui/StatusBadge";
import useConfirm from "../../../hooks/useConfirm";
import useToast from "../../../hooks/useToast";
import { readImageFile } from "../../../lib/readImageFile";

const STATUS_STEPS = [
  { id: "placed", label: "Placed" },
  { id: "preparing", label: "Preparing" },
  { id: "ready", label: "Ready" },
  { id: "served", label: "Served" },
  { id: "completed", label: "Completed" },
];

const UPI_APPS = [
  { id: "gpay", label: "Google Pay" },
  { id: "phonepe", label: "PhonePe" },
  { id: "paytm", label: "Paytm" },
  { id: "upi", label: "Any UPI App" },
];

function buildUpiUrl({ app, upiId, merchantName, amount, orderNumber }) {
  const params = new URLSearchParams({
    pa: upiId,
    pn: merchantName || "Restaurant",
    am: String(Number(amount || 0).toFixed(2)),
    cu: "INR",
    tn: `Order ${orderNumber}`,
  });
  const qs = params.toString();
  if (app === "gpay") return `tez://upi/pay?${qs}`;
  if (app === "phonepe") return `phonepe://pay?${qs}`;
  if (app === "paytm") return `paytmmp://pay?${qs}`;
  return `upi://pay?${qs}`;
}

export default function ActiveOrderPanel({
  order,
  branch,
  onAddMoreItems,
  onSubmitPayment,
  onCancelOrder,
  onStartNewSession,
}) {
  const confirm = useConfirm();
  const { showToast } = useToast();

  const [selectedApp, setSelectedApp] = useState("gpay");
  const [selectedMode, setSelectedMode] = useState("");
  const [paymentRef, setPaymentRef] = useState("");
  const [screenshotDataUrl, setScreenshotDataUrl] = useState("");
  const [submittingPay, setSubmittingPay] = useState(false);
  const [payError, setPayError] = useState("");

  if (!order) return null;

  const orderSettings = branch?.orderSettings ?? {};
  const enabledModes =
    Array.isArray(orderSettings.paymentModes) && orderSettings.paymentModes.length > 0
      ? orderSettings.paymentModes
      : [order.paymentMode || orderSettings.paymentMode || "pay_at_desk"];
  const paymentMode =
    selectedMode && enabledModes.includes(selectedMode)
      ? selectedMode
      : enabledModes.includes(order.paymentMode)
        ? order.paymentMode
        : enabledModes[0];
  const currentStepIndex = Math.max(
    0,
    STATUS_STEPS.findIndex((s) => s.id === order.status),
  );

  const selectedAppLabel =
    UPI_APPS.find((a) => a.id === selectedApp)?.label || "UPI App";

  const upiPayUrl = orderSettings.upiId
    ? buildUpiUrl({
        app: selectedApp,
        upiId: orderSettings.upiId,
        merchantName: orderSettings.upiMerchantName || branch?.name,
        amount: order.totalAmount,
        orderNumber: order.orderNumber,
      })
    : "";

  const handleFileChange = async (e) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setPayError("");
    try {
      setScreenshotDataUrl(await readImageFile(file));
    } catch (err) {
      input.value = "";
      setScreenshotDataUrl("");
      setPayError(err?.message || "That image couldn't be opened.");
    }
  };

  const handleConfirmPaymentSubmit = async (e) => {
    e.preventDefault();
    setPayError("");
    setSubmittingPay(true);
    try {
      await onSubmitPayment(order.id, {
        paymentApp: selectedApp,
        paymentReference: paymentRef.trim(),
        screenshotDataUrl,
      });
      showToast({
        tone: "success",
        title: "Payment confirmation sent",
        message: "The manager or waiter will verify your payment shortly.",
      });
    } catch (err) {
      setPayError(err?.message || "Could not submit payment.");
    } finally {
      setSubmittingPay(false);
    }
  };

  const handleCancelClick = () => {
    confirm({
      tone: "danger",
      title: `Cancel Order ${order.orderNumber}?`,
      message: "Your order has not started preparing yet and can be cancelled.",
      confirmLabel: "Yes, Cancel Order",
      onConfirm: async () => {
        await onCancelOrder(order.id);
        showToast({
          tone: "info",
          title: "Order cancelled",
          message: "You can start a fresh order anytime.",
        });
      },
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider opacity-65">
              Active Table Session
            </p>
            <h2 className="text-xl font-extrabold">{order.orderNumber}</h2>
          </div>
          <StatusBadge tone="primary" className="uppercase">
            {order.status}
          </StatusBadge>
        </div>

        {/* Progress Stepper */}
        <div className="mt-4 grid grid-cols-5 gap-1">
          {STATUS_STEPS.map((step, idx) => {
            const done = idx <= currentStepIndex;
            return (
              <div key={step.id} className="flex flex-col items-center gap-1">
                <div
                  className="h-1.5 w-full rounded-full transition-colors"
                  style={{
                    backgroundColor: done ? "var(--cust-primary)" : "rgba(0,0,0,0.12)",
                  }}
                />
                <span className="text-[10px] font-semibold opacity-75">
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Ordered Items */}
        <div className="mt-5 flex flex-col gap-2 border-t border-black/10 pt-4">
          {order.items.map((it, idx) => (
            <div
              key={`${it._id || it.name}-${idx}`}
              className="flex items-start justify-between gap-3 text-xs"
            >
              <div>
                <p className="font-semibold">
                  {it.quantity}x {it.name}
                  {it.variantName ? ` (${it.variantName})` : ""}
                </p>
                {it.customizations?.length > 0 && (
                  <p className="text-[11px] opacity-65">
                    {it.customizations
                      .map((g) => `${g.groupName}: ${g.optionNames.join(", ")}`)
                      .join(" · ")}
                  </p>
                )}
              </div>
              <span className="font-bold">₹{it.lineTotal}</span>
            </div>
          ))}
        </div>

        {(order.taxAmount > 0 ||
          order.serviceChargeAmount > 0 ||
          order.deliveryCharge > 0) && (
          <div className="mt-3 space-y-1 border-t border-black/10 pt-2 text-xs opacity-80">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>₹{order.subtotal}</span>
            </div>
            {order.taxAmount > 0 && (
              <div className="flex justify-between">
                <span>
                  Tax ({order.taxRate}%{order.taxInclusive ? " Incl." : ""})
                </span>
                <span>₹{order.taxAmount}</span>
              </div>
            )}
            {order.serviceChargeAmount > 0 && (
              <div className="flex justify-between">
                <span>Service ({order.serviceChargePercent}%)</span>
                <span>₹{order.serviceChargeAmount}</span>
              </div>
            )}
            {order.deliveryCharge > 0 && (
              <div className="flex justify-between">
                <span>Delivery</span>
                <span>₹{order.deliveryCharge}</span>
              </div>
            )}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between border-t border-black/10 pt-3">
          <span className="text-sm font-bold">Total Amount</span>
          <span
            className="text-xl font-extrabold"
            style={{ color: "var(--cust-primary)" }}
          >
            ₹{order.totalAmount}
          </span>
        </div>

        {!order.sessionClosed && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={onAddMoreItems}>
              + Add More Items
            </Button>
            {order.status === "placed" && (
              <Button size="sm" variant="outline" onClick={handleCancelClick}>
                Cancel Order
              </Button>
            )}
          </div>
        )}
      </Card>

      {/* Payment Section */}
      {order.paymentStatus === "paid" ? (
        <Alert
          tone="success"
          title={
            order.invoice?.invoiceNumber
              ? `Payment Confirmed · ${order.invoice.invoiceNumber}`
              : "Payment Confirmed"
          }
          message={
            [
              order.invoice?.businessTaxId
                ? `Tax ID: ${order.invoice.businessTaxId}`
                : "",
              order.invoice?.receiptFooter ||
                "Thank you for dining with us! Your session is complete.",
            ]
              .filter(Boolean)
              .join(" · ")
          }
          action={
            <Button size="sm" onClick={onStartNewSession}>
              New Order
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {enabledModes.length > 1 && order.paymentStatus !== "verification_pending" && (
            <Card className="flex flex-col gap-2">
              <p className="text-xs font-bold">Choose Payment Method</p>
              <div className="flex flex-wrap gap-2">
                {enabledModes.map((mode) => {
                  const label =
                    mode === "pay_at_desk"
                      ? "Pay at Counter / Desk"
                      : mode === "manual_upi"
                        ? "Pay via UPI App"
                        : "Online (Razorpay)";
                  const active = paymentMode === mode;
                  return (
                    <Button
                      key={mode}
                      size="sm"
                      variant={active ? "primary" : "outline"}
                      onClick={() => setSelectedMode(mode)}
                    >
                      {label}
                    </Button>
                  );
                })}
              </div>
            </Card>
          )}

          {paymentMode === "pay_at_desk" ? (
            <Card>
              <h3 className="text-sm font-bold">Pay at Counter / Desk</h3>
              <p className="mt-1 text-xs opacity-75">
                Enjoy your meal! Please pay ₹{order.totalAmount} at the manager or cashier
                desk when you finish.
              </p>
            </Card>
          ) : paymentMode === "razorpay" ? (
            <Card>
              <h3 className="text-sm font-bold">Online Payment (Razorpay)</h3>
              <p className="mt-1 text-xs opacity-75">
                Razorpay checkout is coming soon. Please choose another payment option.
              </p>
            </Card>
          ) : (
            <Card className="flex flex-col gap-4">
          <div>
            <h3 className="text-sm font-bold">Pay via UPI App</h3>
            <p className="mt-0.5 text-xs opacity-75">
              Choose your UPI app and tap <strong>Pay Now</strong> to open it with{" "}
              <span className="font-bold">₹{order.totalAmount}</span> prefilled for{" "}
              <span className="font-mono font-semibold">
                {orderSettings.upiId || "Merchant UPI"}
              </span>
              .
            </p>
          </div>

          {order.paymentStatus === "verification_pending" ? (
            <Alert
              tone="info"
              title="Payment Verification Pending"
              message={`Submitted via ${order.paymentApp?.toUpperCase() || "UPI"}. The manager or waiter will confirm shortly.`}
            />
          ) : (
            <>
              {order.paymentStatus === "rejected" && (
                <Alert
                  tone="error"
                  title="Previous payment could not be verified"
                  message="Please verify your transaction and re-submit payment confirmation."
                />
              )}

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {UPI_APPS.map((app) => (
                  <Button
                    key={app.id}
                    size="sm"
                    variant={selectedApp === app.id ? "primary" : "outline"}
                    onClick={() => setSelectedApp(app.id)}
                  >
                    {app.label}
                  </Button>
                ))}
              </div>

              {upiPayUrl ? (
                <a
                  href={upiPayUrl}
                  style={{ backgroundColor: "var(--cust-secondary)", color: "#ffffff" }}
                  className="inline-flex h-11 w-full items-center justify-center rounded-full px-5 text-sm font-bold shadow-sm transition-opacity hover:opacity-95"
                >
                  Pay Now via {selectedAppLabel} · ₹{order.totalAmount}
                </a>
              ) : (
                <p className="text-xs font-medium text-red-600">
                  Merchant UPI ID is not configured yet for this branch.
                </p>
              )}

              <form
                onSubmit={handleConfirmPaymentSubmit}
                className="flex flex-col gap-3 border-t border-black/10 pt-3"
              >
                <label className="flex flex-col gap-1.5 text-xs font-semibold">
                  <span>Payment Screenshot (optional)</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="text-xs file:mr-3 file:rounded-full file:border-0 file:bg-black/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
                  />
                </label>

                {screenshotDataUrl && (
                  <img
                    src={screenshotDataUrl}
                    alt="Payment screenshot preview"
                    className="h-36 w-auto self-start rounded-2xl border border-black/10 object-contain"
                  />
                )}

                <input
                  type="text"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="UTR / Transaction ID (optional)"
                  className="h-10 rounded-2xl border border-black/15 bg-transparent px-3.5 text-xs outline-none"
                />

                {payError && <p className="text-xs font-medium text-red-600">{payError}</p>}

                <Button type="submit" size="md" loading={submittingPay}>
                  I&apos;ve Paid · Confirm Payment
                </Button>
              </form>
            </>
          )}
        </Card>
          )}
        </div>
      )}
    </div>
  );
}
