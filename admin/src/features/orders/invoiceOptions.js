/** Everything a printed bill can show, all on by default except the guest's phone. */
export const DEFAULT_INVOICE_SHOW = {
  gstin: true,
  fssai: true,
  address: true,
  phone: true,
  customerName: true,
  customerPhone: false,
  orderNumber: true,
  tableNumber: true,
  customizations: true,
  paymentInfo: true,
  footer: true,
};

/**
 * What a bill prints. `billing` is Settings > Billing & Receipts; `invoice` is
 * the snapshot saved on an order when it was paid. Registration numbers and
 * the GST choice come from the snapshot when there is one (a paid bill must
 * not change later); the show / hide choices always follow current settings.
 */
export function resolveInvoiceOptions(billing = {}, invoice = {}) {
  const issued = Boolean(invoice?.invoiceNumber);
  const gstEnabled = issued
    ? invoice.gstEnabled !== false
    : billing?.gstEnabled !== false;
  const taxId = (issued ? invoice.businessTaxId : billing?.businessTaxId) || "";
  const fssaiNumber = (issued ? invoice.fssaiNumber : billing?.fssaiNumber) || "";
  const customFields = (
    (issued && invoice.customFields?.length ? invoice.customFields : billing?.customFields) ?? []
  ).filter((f) => f?.label?.trim() && f?.value?.trim());
  const customTitle = ((issued ? invoice.invoiceTitle : billing?.invoiceTitle) || "").trim();
  const title = customTitle || (gstEnabled && taxId ? "TAX INVOICE" : "");

  return {
    gstEnabled,
    gstDisplay: billing?.gstDisplay === "single" ? "single" : "split",
    taxId,
    fssaiNumber,
    customFields,
    title,
    show: { ...DEFAULT_INVOICE_SHOW, ...(billing?.show ?? {}) },
  };
}
