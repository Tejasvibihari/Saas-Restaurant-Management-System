import { useEffect, useRef, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import Modal from "../../../components/ui/Modal";
import apiClient from "../../../lib/apiClient";
import cx from "../../../lib/cx";

const NAME_OPTIONS = [
  { value: "both", label: "Both" },
  { value: "restaurant", label: "Restaurant" },
  { value: "branch", label: "Branch" },
];

/** Heading lines for the receipt; falls back to whichever name exists. */
function receiptNames(inv, display) {
  const restaurant = inv.restaurantName || "";
  const branch = inv.branchName || "";
  if (display === "branch") return { title: branch || restaurant || "Restaurant", subtitle: "" };
  if (display === "restaurant") return { title: restaurant || branch || "Restaurant", subtitle: "" };
  return { title: restaurant || "Restaurant", subtitle: branch };
}

function formatDateTime(value) {
  if (!value) return new Date().toLocaleString();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString();
}

export default function ThermalInvoiceModal({ order, onClose }) {
  const receiptRef = useRef(null);
  const orderId = order ? String(order.id || order._id || "") : "";
  const [savedDisplay, setSavedDisplay] = useState(null); // null while loading
  const [override, setOverride] = useState({ orderId: "", value: "" });

  // The saved choice lives in Settings > Billing & Receipts.
  useEffect(() => {
    if (!orderId) return undefined;
    let active = true;
    apiClient
      .get("/api/v1/admin/settings")
      .then((data) => data?.settings?.billing?.receiptNameDisplay)
      .catch(() => null)
      .then((value) => {
        if (active) setSavedDisplay((prev) => value || prev || "both");
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  if (!order) return null;
  const inv = order.invoice ?? {};
  // A choice made here applies to this receipt only.
  const picked = override.orderId === orderId ? override.value : "";
  const nameDisplay = picked || savedDisplay || "both";
  const names = receiptNames(inv, nameDisplay);
  const invoiceNumber =
    inv.invoiceNumber || `INV-${String(order.orderNumber || "").replace(/^ORD-/, "")}`;

  const handlePrint = () => {
    const content = receiptRef.current?.innerHTML;
    if (!content) return;
    const win = window.open("", "_blank", "width=360,height=640");
    if (!win) {
      window.print();
      return;
    }
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Receipt ${invoiceNumber}</title>
          <style>
            @page { size: 80mm auto; margin: 4mm; }
            body {
              font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
              width: 72mm;
              margin: 0 auto;
              color: #000;
              font-size: 11px;
              line-height: 1.4;
            }
            .center { text-align: center; }
            .bold { font-weight: 700; }
            .divider { border-top: 1px dashed #000; margin: 6px 0; }
            .row { display: flex; justify-content: space-between; gap: 8px; }
            .small { font-size: 10px; color: #333; }
          </style>
        </head>
        <body>${content}</body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 150);
  };

  return (
    <Modal open={Boolean(order)} onClose={onClose} size="sm">
      <div className="flex items-center justify-between border-b border-subtle px-5 py-3.5">
        <h3 className="text-sm font-bold text-primary">
          Thermal Receipt — {invoiceNumber}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2 hover:text-primary"
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle px-5 py-3">
        <span className="text-xs font-medium text-secondary">Name on receipt</span>
        <div
          role="radiogroup"
          aria-label="Name on receipt"
          className="inline-flex rounded-xl border border-subtle bg-card-2 p-1"
        >
          {NAME_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={nameDisplay === opt.value}
              onClick={() => setOverride({ orderId, value: opt.value })}
              className={cx(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                nameDisplay === opt.value
                  ? "bg-elevated text-primary shadow-sm"
                  : "text-secondary hover:text-primary",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex max-h-[70vh] justify-center overflow-y-auto bg-card-2 p-5">
        <div
          ref={receiptRef}
          className="w-[300px] rounded-lg border border-subtle bg-white p-4 font-mono text-[11px] leading-relaxed text-black shadow-sm"
        >
          <div className="center text-center">
            <p className="bold text-sm font-bold uppercase">
              {names.title}
            </p>
            {names.subtitle && <p className="font-semibold">{names.subtitle}</p>}
            {inv.branchAddress && (
              <p className="small text-[10px] text-neutral-700">{inv.branchAddress}</p>
            )}
            {inv.branchPhone && (
              <p className="small text-[10px] text-neutral-700">Tel: {inv.branchPhone}</p>
            )}
            {inv.businessTaxId && (
              <p className="small mt-0.5 text-[10px] font-semibold">
                TAX ID: {inv.businessTaxId}
              </p>
            )}
          </div>

          <div className="divider my-2 border-t border-dashed border-neutral-400" />

          <div className="space-y-0.5 text-[10px]">
            <div className="row flex justify-between">
              <span>Invoice:</span>
              <span className="bold font-bold">{invoiceNumber}</span>
            </div>
            <div className="row flex justify-between">
              <span>Order:</span>
              <span>{order.orderNumber}</span>
            </div>
            <div className="row flex justify-between">
              <span>Date:</span>
              <span>{formatDateTime(inv.issuedAt || order.paidAt || order.createdAt)}</span>
            </div>
            <div className="row flex justify-between">
              <span>Type:</span>
              <span className="uppercase">
                {order.orderType === "takeaway"
                  ? "Takeaway"
                  : order.orderType === "delivery"
                    ? "Delivery"
                    : `Table ${order.tableNumber}`}
              </span>
            </div>
            {order.customerName && (
              <div className="row flex justify-between">
                <span>Customer:</span>
                <span>{order.customerName}</span>
              </div>
            )}
          </div>

          <div className="divider my-2 border-t border-dashed border-neutral-400" />

          <div className="space-y-1.5">
            {(order.items ?? []).map((it, idx) => (
              <div key={it._id || idx}>
                <div className="row flex justify-between gap-2">
                  <span>
                    {it.quantity}x {it.name}
                    {it.variantName ? ` (${it.variantName})` : ""}
                  </span>
                  <span className="bold font-semibold">₹{it.lineTotal}</span>
                </div>
                {Array.isArray(it.customizations) &&
                  it.customizations.map((c, ci) => (
                    <p key={ci} className="small pl-3 text-[10px] text-neutral-600">
                      + {c.groupName}: {(c.optionNames ?? []).join(", ")}
                    </p>
                  ))}
              </div>
            ))}
          </div>

          <div className="divider my-2 border-t border-dashed border-neutral-400" />

          <div className="space-y-0.5">
            <div className="row flex justify-between">
              <span>Subtotal</span>
              <span>₹{order.subtotal}</span>
            </div>
            {(order.taxAmount > 0 || order.taxRate > 0) && (
              <div className="row flex justify-between text-[10px]">
                <span>
                  Tax ({order.taxRate}%{order.taxInclusive ? " Incl." : ""})
                </span>
                <span>₹{order.taxAmount}</span>
              </div>
            )}
            {order.serviceChargeAmount > 0 && (
              <div className="row flex justify-between text-[10px]">
                <span>Service ({order.serviceChargePercent}%)</span>
                <span>₹{order.serviceChargeAmount}</span>
              </div>
            )}
            {order.deliveryCharge > 0 && (
              <div className="row flex justify-between text-[10px]">
                <span>Delivery Charge</span>
                <span>₹{order.deliveryCharge}</span>
              </div>
            )}
            <div className="divider my-1.5 border-t border-dashed border-neutral-400" />
            <div className="row bold flex justify-between text-xs font-bold">
              <span>TOTAL</span>
              <span>₹{order.totalAmount}</span>
            </div>
            <div className="row flex justify-between text-[10px]">
              <span>Payment</span>
              <span className="uppercase">
                {order.paymentStatus} ({(order.paymentMode || "").replace(/_/g, " ")})
              </span>
            </div>
          </div>

          <div className="divider my-2 border-t border-dashed border-neutral-400" />

          <p className="center text-center text-[10px]">
            {inv.receiptFooter || "Thank you for dining with us!"}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-subtle px-5 py-3">
        <Button variant="secondary" size="sm" onClick={onClose}>
          Close
        </Button>
        <Button size="sm" onClick={handlePrint} disabled={!picked && !savedDisplay}>
          Print Thermal Receipt
        </Button>
      </div>
    </Modal>
  );
}
