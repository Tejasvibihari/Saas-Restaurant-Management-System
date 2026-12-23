import { forwardRef } from "react";
import { resolveInvoiceOptions } from "../invoiceOptions";

/*
 * The printed bill. Used by the thermal-receipt modal and by the live preview
 * in Settings > Billing & Receipts. Class names such as "row" and "divider"
 * are kept because the print window styles the copied HTML with them.
 */

function money(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function formatDateTime(value) {
  if (!value) return new Date().toLocaleString();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString();
}

function receiptNames(inv, display) {
  const restaurant = inv.restaurantName || "";
  const branch = inv.branchName || "";
  if (display === "branch") return { title: branch || restaurant || "Restaurant", subtitle: "" };
  if (display === "restaurant") return { title: restaurant || branch || "Restaurant", subtitle: "" };
  return { title: restaurant || "Restaurant", subtitle: branch };
}

function Row({ label, value, className = "" }) {
  return (
    <div className={`row flex justify-between gap-2 ${className}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

const Divider = () => <div className="divider my-2 border-t border-dashed border-neutral-400" />;

const InvoiceReceipt = forwardRef(function InvoiceReceipt(
  { order, billing, nameDisplay, invoiceNumber, className = "" },
  ref,
) {
  const inv = order.invoice ?? {};
  const opt = resolveInvoiceOptions(billing, inv);
  const { show } = opt;
  const names = receiptNames(inv, nameDisplay || billing?.receiptNameDisplay || "both");
  const taxAmount = Number(order.taxAmount) || 0;
  const taxRate = Number(order.taxRate) || 0;
  const showTax = opt.gstEnabled && (taxAmount > 0 || taxRate > 0);
  const halfTax = Math.round((taxAmount / 2) * 100) / 100;
  const discount = Number(order.discountAmount) || 0;

  return (
    <div
      ref={ref}
      className={`w-[300px] rounded-lg border border-subtle bg-white p-4 font-mono text-[11px] leading-relaxed text-black shadow-sm ${className}`}
    >
      <div className="center text-center">
        {opt.title && (
          <p className="bold mb-1 text-[10px] font-bold tracking-[0.2em]">{opt.title}</p>
        )}
        <p className="bold text-sm font-bold uppercase">{names.title}</p>
        {names.subtitle && <p className="font-semibold">{names.subtitle}</p>}
        {show.address && inv.branchAddress && (
          <p className="small text-[10px] text-neutral-700">{inv.branchAddress}</p>
        )}
        {show.phone && inv.branchPhone && (
          <p className="small text-[10px] text-neutral-700">Tel: {inv.branchPhone}</p>
        )}
        {show.gstin && opt.taxId && (
          <p className="small mt-0.5 text-[10px] font-semibold">
            {opt.gstEnabled ? "GSTIN" : "Tax ID"}: {opt.taxId}
          </p>
        )}
        {show.fssai && opt.fssaiNumber && (
          <p className="small text-[10px] font-semibold">FSSAI Lic. No: {opt.fssaiNumber}</p>
        )}
        {opt.customFields.map((f, i) => (
          <p key={i} className="small text-[10px]">
            {f.label}: {f.value}
          </p>
        ))}
      </div>

      <Divider />

      <div className="space-y-0.5 text-[10px]">
        <Row label="Bill No:" value={<span className="bold font-bold">{invoiceNumber}</span>} />
        {show.orderNumber && order.orderNumber && <Row label="Order:" value={order.orderNumber} />}
        <Row label="Date:" value={formatDateTime(inv.issuedAt || order.paidAt || order.createdAt)} />
        {show.tableNumber && (
          <Row
            label="Type:"
            value={
              <span className="uppercase">
                {order.orderType === "takeaway"
                  ? "Takeaway"
                  : order.orderType === "delivery"
                    ? "Delivery"
                    : `Table ${order.tableNumber ?? ""}`}
              </span>
            }
          />
        )}
        {show.customerName && order.customerName && (
          <Row label="Customer:" value={order.customerName} />
        )}
        {show.customerPhone && order.customerPhone && (
          <Row label="Phone:" value={order.customerPhone} />
        )}
      </div>

      <Divider />

      <div className="space-y-1.5">
        {(order.items ?? []).map((it, idx) => (
          <div key={it._id || idx}>
            <div className="row flex justify-between gap-2">
              <span>
                {it.quantity}x {it.name}
                {it.variantName ? ` (${it.variantName})` : ""}
              </span>
              <span className="bold font-semibold">{money(it.lineTotal)}</span>
            </div>
            {show.customizations &&
              Array.isArray(it.customizations) &&
              it.customizations.map((c, ci) => (
                <p key={ci} className="small pl-3 text-[10px] text-neutral-600">
                  + {c.groupName}: {(c.optionNames ?? []).join(", ")}
                </p>
              ))}
          </div>
        ))}
      </div>

      <Divider />

      <div className="space-y-0.5">
        <Row label="Subtotal" value={money(order.subtotal)} />
        {discount > 0 && <Row label="Discount" value={`-${money(discount)}`} className="text-[10px]" />}
        {showTax &&
          (opt.gstDisplay === "split" ? (
            <>
              <Row
                label={`CGST @ ${taxRate / 2}%${order.taxInclusive ? " (incl.)" : ""}`}
                value={money(halfTax)}
                className="text-[10px]"
              />
              <Row
                label={`SGST @ ${taxRate / 2}%${order.taxInclusive ? " (incl.)" : ""}`}
                value={money(taxAmount - halfTax)}
                className="text-[10px]"
              />
            </>
          ) : (
            <Row
              label={`GST @ ${taxRate}%${order.taxInclusive ? " (incl.)" : ""}`}
              value={money(taxAmount)}
              className="text-[10px]"
            />
          ))}
        {order.serviceChargeAmount > 0 && (
          <Row
            label={`Service (${order.serviceChargePercent}%)`}
            value={money(order.serviceChargeAmount)}
            className="text-[10px]"
          />
        )}
        {order.deliveryCharge > 0 && (
          <Row label="Delivery Charge" value={money(order.deliveryCharge)} className="text-[10px]" />
        )}
        <div className="divider my-1.5 border-t border-dashed border-neutral-400" />
        <Row
          label="TOTAL"
          value={money(order.totalAmount)}
          className="bold text-xs font-bold"
        />
        {show.paymentInfo && order.paymentStatus && (
          <Row
            label="Payment"
            value={
              <span className="uppercase">
                {order.paymentStatus}
                {order.paymentMode ? ` (${String(order.paymentMode).replace(/_/g, " ")})` : ""}
              </span>
            }
            className="text-[10px]"
          />
        )}
      </div>

      {show.footer && (
        <>
          <Divider />
          <p className="center text-center text-[10px]">
            {inv.receiptFooter || billing?.receiptFooter || "Thank you for dining with us!"}
          </p>
        </>
      )}
    </div>
  );
});

export default InvoiceReceipt;
