import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Modal from "../../../components/ui/Modal";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import useConfirm from "../../../hooks/useConfirm";
import apiClient from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import useAuth from "../../auth/hooks/useAuth";
import useTables from "../../tables/hooks/useTables";
import ThermalInvoiceModal from "../components/ThermalInvoiceModal";
import { markOrderPrinted, printKot, readLedger } from "../../printing/kotPrint";
import { KOT_MODES, useKotSettings } from "../../printing/kotSettings";
import useVisiblePolling from "../../../hooks/useVisiblePolling";

const STATUS_TABS = [
  { id: "active", label: "Active Orders" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
  { id: "all", label: "All" },
];

const NEXT_STATUS = {
  placed: { next: "preparing", label: "Start Preparing" },
  preparing: { next: "ready", label: "Mark Ready" },
  ready: { next: "served", label: "Mark Served" },
  served: { next: "completed", label: "Complete & Close" },
};

export default function OrdersPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const confirm = useConfirm();
  const { branches, branch, selectBranch } = useTables();

  const canApplyDiscount =
    user?.userType === "admin" ||
    user?.userType === "branch_manager" ||
    (!user?.userType && user?.role === "admin") ||
    user?.role === "cashier" ||
    (Array.isArray(user?.permissions) &&
      (user.permissions.includes("*") || user.permissions.includes("billing.collect")));

  // Owner, manager, or staff with billing.collect: the only users the server lets mark a bill paid.
  const canCollectPayment =
    user?.userType === "admin" ||
    user?.userType === "branch_manager" ||
    (!user?.userType && user?.role === "admin") ||
    (Array.isArray(user?.permissions) &&
      (user.permissions.includes("*") || user.permissions.includes("billing.collect")));

  const [statusFilter, setStatusFilter] = useState("active");
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [previewScreenshot, setPreviewScreenshot] = useState(null);
  const [invoiceOrder, setInvoiceOrder] = useState(null);
  const kot = useKotSettings();
  const [kotPrintingId, setKotPrintingId] = useState(null);

  const handlePrintKot = async (order) => {
    setKotPrintingId(order.id);
    try {
      const printedBefore = Boolean(readLedger()[String(order.id)]);
      await printKot(order, order.items, { kind: printedBefore ? "reprint" : "new" });
      markOrderPrinted(order);
    } finally {
      setKotPrintingId(null);
    }
  };
  const [discountOrder, setDiscountOrder] = useState(null);
  const [discountType, setDiscountType] = useState("percentage");
  const [discountValue, setDiscountValue] = useState("");
  const [discountError, setDiscountError] = useState("");
  const [deliveryEnabled, setDeliveryEnabled] = useState(false);

  useEffect(() => {
    apiClient
      .get("/api/v1/public/menu/platform-features")
      .then((res) => setDeliveryEnabled(Boolean(res?.deliveryEnabled)))
      .catch(() => {});
  }, []);

  const loadOrders = useCallback(async () => {
    setError("");
    try {
      const qs = new URLSearchParams({ status: statusFilter });
      if (branch?._id) qs.set("branchId", branch._id);
      const data = await apiClient.get(`/api/v1/admin/orders?${qs.toString()}`);
      setOrders(Array.isArray(data?.orders) ? data.orders : []);
    } catch (err) {
      setError(err?.message || "Couldn't load orders.");
    } finally {
      setLoading(false);
    }
  }, [branch?._id, statusFilter]);

  useEffect(() => {
    setLoading(true);
    loadOrders();
    const onOrdersUpdated = () => loadOrders();
    window.addEventListener("rms:orders-updated", onOrdersUpdated);
    return () => {
      window.removeEventListener("rms:orders-updated", onOrdersUpdated);
    };
  }, [loadOrders]);
  // New orders also arrive through the notification poll ("rms:orders-updated").
  useVisiblePolling(loadOrders, 5000);

  const handleStatusChange = async (order, nextStatus) => {
    setActionError("");
    setBusyId(order.id);
    try {
      const data = await apiClient.patch(`/api/v1/admin/orders/${order.id}/status`, {
        status: nextStatus,
        markPaid:
          canCollectPayment && nextStatus === "completed" && order.paymentMode === "pay_at_desk",
      });
      if (data?.order) {
        setOrders((prev) =>
          prev.map((o) => (o.id === order.id ? data.order : o)),
        );
      }
      loadOrders();
    } catch (err) {
      setActionError(err?.message || "Couldn't update the order.");
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyPayment = async (order, action) => {
    setBusyId(order.id);
    try {
      const data = await apiClient.patch(
        `/api/v1/admin/orders/${order.id}/verify-payment`,
        { action },
      );
      if (data?.order) {
        setOrders((prev) =>
          prev.map((o) => (o.id === order.id ? data.order : o)),
        );
      }
      loadOrders();
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelOrder = (order) => {
    confirm({
      tone: "danger",
      title: `Cancel ${order.orderNumber}?`,
      message:
        order.paymentStatus === "paid" || order.paymentStatus === "verification_pending"
          ? "A payment has been made for this order. Cancelling cannot be undone, and any refund must be handled separately. Staff are notified and the table session closes."
          : "Cancelling cannot be undone. Staff are notified and the customer's table session closes.",
      confirmLabel: "Cancel Order",
      onConfirm: () => handleStatusChange(order, "cancelled"),
    });
  };

  const openDiscountModal = (order) => {
    setDiscountOrder(order);
    setDiscountType(order.manualDiscountType || "percentage");
    setDiscountValue(
      order.manualDiscountValue > 0 ? String(order.manualDiscountValue) : "",
    );
    setDiscountError("");
  };

  const handleApplyDiscount = async (e) => {
    e.preventDefault();
    if (!discountOrder) return;
    setBusyId(discountOrder.id);
    setDiscountError("");
    try {
      const data = await apiClient.patch(
        `/api/v1/admin/orders/${discountOrder.id}/discount`,
        {
          discountType,
          discountValue: Number(discountValue) || 0,
        },
      );
      if (data?.order) {
        setOrders((prev) =>
          prev.map((o) => (o.id === discountOrder.id ? data.order : o)),
        );
      }
      setDiscountOrder(null);
      loadOrders();
    } catch (err) {
      setDiscountError(err?.message || "Couldn't apply discount.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Orders"
        description={
          deliveryEnabled
            ? "Track live dine-in, takeaway, and delivery orders, kitchen status, and verify UPI payments."
            : "Track live dine-in and takeaway orders, kitchen status, and verify UPI payments."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {branches.length > 1 && (
              <select
                value={branch?._id ?? ""}
                onChange={(e) => selectBranch(e.target.value)}
                aria-label="Select branch"
                className="h-9 rounded-full border border-subtle bg-card px-3 text-xs font-medium text-primary outline-none"
              >
                {branches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name} {b.isMainBranch ? "(Main)" : ""}
                  </option>
                ))}
              </select>
            )}
            <Button variant="secondary" size="sm" onClick={loadOrders}>
              Refresh
            </Button>
            <Button size="sm" onClick={() => navigate("/take-order")}>
              + Take Order
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={cx(
              "rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors",
              statusFilter === tab.id
                ? "border-accent/60 bg-accent/15 text-accent"
                : "border-subtle bg-card text-secondary hover:text-primary",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {actionError && (
        <div
          role="alert"
          className="mb-3 flex items-start justify-between gap-3 rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-error"
        >
          <span>{actionError}</span>
          <button type="button" className="text-xs font-semibold" onClick={() => setActionError("")}>
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <DashboardCard className="flex items-center justify-center py-16">
          <Spinner size="md" />
        </DashboardCard>
      ) : error ? (
        <DashboardCard>
          <p className="text-sm font-semibold text-error">{error}</p>
        </DashboardCard>
      ) : orders.length === 0 ? (
        <DashboardCard className="py-12 text-center">
          <p className="text-sm font-semibold text-primary">No orders found</p>
          <p className="mt-1 text-xs text-secondary">
            Orders placed via table or takeaway QR codes will appear here live.
          </p>
        </DashboardCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {orders.map((order) => {
            const nextAction = NEXT_STATUS[order.status];
            const isPendingVerify = order.paymentStatus === "verification_pending";
            return (
              <DashboardCard key={order.id} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-primary">
                        {order.orderNumber}
                      </h3>
                      <StatusBadge tone="neutral">
                        {order.orderType === "takeaway"
                          ? "Takeaway"
                          : `Table ${order.tableNumber}`}
                      </StatusBadge>
                    </div>
                    <p className="mt-0.5 text-xs text-secondary">
                      {order.customerName ? `${order.customerName}` : "Guest"}
                      {order.customerPhone ? ` · ${order.customerPhone}` : ""}
                      {" · "}
                      {new Date(order.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge
                      tone={
                        order.status === "cancelled"
                          ? "danger"
                          : order.status === "completed"
                            ? "success"
                            : "warning"
                      }
                    >
                      {order.status}
                    </StatusBadge>
                    <StatusBadge
                      tone={order.paymentStatus === "paid" ? "success" : "neutral"}
                    >
                      {order.paymentStatus.replace("_", " ")}
                    </StatusBadge>
                  </div>
                </div>

                {/* Items */}
                <div className="flex flex-col gap-1.5 rounded-2xl border border-subtle bg-card-2/50 p-3 text-xs">
                  {order.items.map((it, idx) => (
                    <div key={idx} className="flex justify-between gap-2">
                      <div>
                        <span className="font-semibold text-primary">
                          {it.quantity}x {it.name}
                        </span>
                        {it.variantName && (
                          <span className="text-secondary"> ({it.variantName})</span>
                        )}
                        {it.customizations?.length > 0 && (
                          <p className="text-[11px] text-secondary">
                            {it.customizations
                              .map((g) => `${g.groupName}: ${g.optionNames.join(", ")}`)
                              .join(" · ")}
                          </p>
                        )}
                        {it.notes && (
                          <p className="text-[11px] italic text-secondary">
                            Note: {it.notes}
                          </p>
                        )}
                      </div>
                      <span className="font-bold text-primary">₹{it.lineTotal}</span>
                    </div>
                  ))}
                  {(order.discountAmount > 0 ||
                    order.taxAmount > 0 ||
                    order.serviceChargeAmount > 0 ||
                    order.deliveryCharge > 0) && (
                    <div className="mt-1 space-y-0.5 border-t border-subtle pt-1.5 text-[11px] text-secondary">
                      <div className="flex justify-between">
                        <span>Subtotal</span>
                        <span>₹{order.subtotal}</span>
                      </div>
                      {order.discountAmount > 0 && (
                        <div className="flex justify-between font-semibold text-success">
                          <span>
                            Discount
                            {order.couponCode
                              ? ` (${order.couponCode})`
                              : order.manualDiscountType === "percentage"
                                ? ` (${order.manualDiscountValue}%)`
                                : ""}
                          </span>
                          <span>-₹{order.discountAmount}</span>
                        </div>
                      )}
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
                  <div className="mt-1 flex justify-between border-t border-subtle pt-2 font-bold text-primary">
                    <span>Total</span>
                    <span>₹{order.totalAmount}</span>
                  </div>
                </div>

                {/* Payment Verification Block */}
                {isPendingVerify && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-accent/40 bg-accent/10 p-3 text-xs">
                    <div>
                      <p className="font-bold text-accent">
                        UPI Payment Verification Requested
                      </p>
                      <p className="text-secondary">
                        App: {order.paymentApp?.toUpperCase() || "UPI"}
                        {order.paymentReference ? ` · Ref: ${order.paymentReference}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {order.paymentScreenshotUrl && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setPreviewScreenshot(order)}
                        >
                          View Screenshot
                        </Button>
                      )}
                      <Button
                        size="sm"
                        loading={busyId === order.id}
                        onClick={() => handleVerifyPayment(order, "confirm")}
                      >
                        Confirm Paid
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        loading={busyId === order.id}
                        onClick={() => handleVerifyPayment(order, "reject")}
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                )}

                {/* Order Actions & Thermal Invoice */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {!order.sessionClosed && (
                    <div className="flex flex-wrap items-center gap-2">
                      {nextAction &&
                        (nextAction.next === "completed" &&
                        order.paymentMode === "pay_at_desk" &&
                        order.paymentStatus !== "paid" &&
                        !canCollectPayment ? (
                          <span className="text-xs text-secondary">
                            Unpaid: a cashier or manager collects payment and closes this order.
                          </span>
                        ) : (
                          <Button
                            size="sm"
                            loading={busyId === order.id}
                            onClick={() => handleStatusChange(order, nextAction.next)}
                          >
                            {nextAction.label}
                          </Button>
                        ))}
                      {canApplyDiscount &&
                        order.status !== "cancelled" &&
                        order.status !== "completed" && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openDiscountModal(order)}
                          >
                            {order.discountAmount > 0 ? "Edit Discount" : "Discount"}
                          </Button>
                        )}
                      {order.status !== "cancelled" && order.status !== "completed" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleCancelOrder(order)}
                        >
                          Cancel
                        </Button>
                      )}
                    </div>
                  )}

                  {kot.mode !== KOT_MODES.off && order.status !== "cancelled" && (order.items?.length ?? 0) > 0 && (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={kotPrintingId === order.id}
                      onClick={() => handlePrintKot(order)}
                    >
                      {kot.mode === KOT_MODES.auto ? "Reprint KOT" : "Print KOT"}
                    </Button>
                  )}

                  {(order.paymentStatus === "paid" || order.invoice?.invoiceNumber) && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setInvoiceOrder(order)}
                    >
                      Thermal Receipt ({order.invoice?.invoiceNumber || "INV"})
                    </Button>
                  )}
                </div>
              </DashboardCard>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(previewScreenshot)}
        onClose={() => setPreviewScreenshot(null)}
        size="md"
      >
        <div className="flex flex-col gap-3 p-5">
          <h3 className="text-base font-bold text-primary">
            Payment Screenshot — {previewScreenshot?.orderNumber}
          </h3>
          {previewScreenshot?.paymentScreenshotUrl && (
            <img
              src={previewScreenshot.paymentScreenshotUrl}
              alt="Customer payment proof"
              className="max-h-[65vh] w-full rounded-2xl object-contain"
            />
          )}
        </div>
      </Modal>

      <ThermalInvoiceModal
        order={invoiceOrder}
        onClose={() => setInvoiceOrder(null)}
      />

      {discountOrder && (
        <Modal
          open={Boolean(discountOrder)}
          onClose={() => setDiscountOrder(null)}
          size="sm"
          title={`Apply Discount — ${discountOrder.orderNumber}`}
        >
          <form onSubmit={handleApplyDiscount} className="flex flex-col gap-3.5 p-5 text-xs">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDiscountType("percentage")}
                className={cx(
                  "flex-1 rounded-xl border px-3 py-2 font-semibold",
                  discountType === "percentage"
                    ? "border-accent bg-accent/15 text-accent"
                    : "border-subtle bg-card-2 text-secondary",
                )}
              >
                Percentage (%)
              </button>
              <button
                type="button"
                onClick={() => setDiscountType("flat")}
                className={cx(
                  "flex-1 rounded-xl border px-3 py-2 font-semibold",
                  discountType === "flat"
                    ? "border-accent bg-accent/15 text-accent"
                    : "border-subtle bg-card-2 text-secondary",
                )}
              >
                Flat Amount (₹)
              </button>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-primary">
                {discountType === "percentage" ? "Percentage (%)" : "Amount (₹)"}
              </label>
              <input
                type="number"
                min="0"
                max={discountType === "percentage" ? "100" : undefined}
                step="any"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                placeholder="0 (leave 0 to remove discount)"
                className="h-10 w-full rounded-xl border border-subtle bg-card-2 px-3 text-xs text-primary outline-none focus:border-accent"
              />
            </div>

            {discountError && <p className="font-semibold text-error">{discountError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" size="sm" onClick={() => setDiscountOrder(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={busyId === discountOrder.id}>
                Apply Discount
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
