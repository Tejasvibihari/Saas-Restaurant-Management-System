import { useMemo } from "react";
import Icon from "../../../../components/ui/Icon";
import { inputBase, inputState } from "../../../../components/ui/inputStyles";
import cx from "../../../../lib/cx";
import InvoiceReceipt from "../../../orders/components/InvoiceReceipt";
import BentoCard from "../BentoCard";
import {
  FieldGrid,
  SegmentedField,
  SubHeading,
  SwitchField,
  TextAreaField,
  TextField,
  ToggleGrid,
} from "../FormFields";

const RECEIPT_NAME_OPTIONS = [
  { value: "both", label: "Both" },
  { value: "restaurant", label: "Restaurant name" },
  { value: "branch", label: "Branch name" },
];

const INVOICE_TYPE_OPTIONS = [
  { value: true, label: "GST invoice" },
  { value: false, label: "Plain bill (no GST)" },
];

const GST_DISPLAY_OPTIONS = [
  { value: "split", label: "CGST + SGST" },
  { value: "single", label: "One GST line" },
];

const SHOW_TOGGLES = [
  { key: "gstin", label: "GSTIN / tax ID" },
  { key: "fssai", label: "FSSAI licence number" },
  { key: "address", label: "Branch address" },
  { key: "phone", label: "Branch phone" },
  { key: "orderNumber", label: "Order number" },
  { key: "tableNumber", label: "Table / order type" },
  { key: "customerName", label: "Customer name" },
  { key: "customerPhone", label: "Customer phone" },
  { key: "customizations", label: "Add-ons under each dish" },
  { key: "paymentInfo", label: "Payment status & mode" },
  { key: "footer", label: "Footer note" },
];

const MAX_CUSTOM_LINES = 6;

const SAMPLE_ORDER = {
  orderNumber: "ORD-1042",
  orderType: "dine_in",
  tableNumber: "5",
  customerName: "Ravi Kumar",
  customerPhone: "9876500000",
  createdAt: "2026-12-23T13:05:00",
  items: [
    {
      name: "Paneer Butter Masala",
      quantity: 1,
      lineTotal: 260,
      customizations: [{ groupName: "Spice", optionNames: ["Medium"] }],
    },
    { name: "Butter Naan", quantity: 3, lineTotal: 120 },
  ],
  subtotal: 380,
  taxRate: 5,
  taxAmount: 19,
  totalAmount: 399,
  paymentStatus: "paid",
  paymentMode: "upi",
  invoice: {
    restaurantName: "Your Restaurant",
    branchName: "Main Branch",
    branchAddress: "12 MG Road, Bengaluru",
    branchPhone: "080 4000 0000",
  },
};

function CustomLines({ form }) {
  const path = "billing.customFields";
  const lines = form.get(path, []) || [];
  const error = form.errors[path];
  const update = (next) => form.set(path, next);

  return (
    <div className="flex flex-col gap-2">
      {lines.map((line, i) => (
        <div key={i} className="flex gap-2">
          <input
            value={line.label ?? ""}
            onChange={(e) =>
              update(lines.map((l, j) => (j === i ? { ...l, label: e.target.value } : l)))
            }
            placeholder="Label, e.g. PAN"
            maxLength={30}
            aria-label={`Extra line ${i + 1} label`}
            className={cx(inputBase, inputState(false), "h-10 w-32 shrink-0 px-3 text-xs")}
          />
          <input
            value={line.value ?? ""}
            onChange={(e) =>
              update(lines.map((l, j) => (j === i ? { ...l, value: e.target.value } : l)))
            }
            placeholder="Value, e.g. ABCDE1234F"
            maxLength={80}
            aria-label={`Extra line ${i + 1} value`}
            className={cx(inputBase, inputState(false), "h-10 min-w-0 flex-1 px-3 text-xs")}
          />
          <button
            type="button"
            onClick={() => update(lines.filter((_, j) => j !== i))}
            aria-label={`Remove extra line ${i + 1}`}
            className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-subtle text-secondary hover:text-error"
          >
            <Icon name="trash" className="size-4" />
          </button>
        </div>
      ))}
      {lines.length < MAX_CUSTOM_LINES && (
        <button
          type="button"
          onClick={() => update([...lines, { label: "", value: "" }])}
          className="flex items-center gap-1.5 self-start rounded-lg px-1 py-1 text-xs font-semibold text-accent hover:underline"
        >
          <Icon name="plus" className="size-3.5" /> Add a line (PAN, CIN, website…)
        </button>
      )}
      {error && (
        <p role="alert" className="text-xs text-error">
          {error}
        </p>
      )}
    </div>
  );
}

export default function BillingSection({ form, changes, className }) {
  const gstEnabled = form.get("billing.gstEnabled") !== false;
  const billing = form.get("billing", {});
  const preview = useMemo(
    () =>
      gstEnabled
        ? SAMPLE_ORDER
        : { ...SAMPLE_ORDER, taxRate: 0, taxAmount: 0, totalAmount: SAMPLE_ORDER.subtotal },
    [gstEnabled],
  );

  return (
    <BentoCard
      icon="receipt"
      title="Billing & Receipts"
      description="Choose the type of bill and exactly what is printed on it."
      changes={changes}
      className={className}
    >
      <SegmentedField
        form={form}
        path="billing.gstEnabled"
        label="Type of bill"
        options={INVOICE_TYPE_OPTIONS}
        hint={
          gstEnabled
            ? "GST is charged at the tax rate set in Operations and shown on the bill."
            : "No GST is charged or printed. Use this if your restaurant is not GST-registered."
        }
      />

      <FieldGrid>
        <TextField
          form={form}
          path="billing.businessTaxId"
          label={gstEnabled ? "GSTIN" : "Tax ID (optional)"}
          placeholder="e.g. 22AAAAA0000A1Z5"
        />
        <TextField
          form={form}
          path="billing.fssaiNumber"
          label="FSSAI licence number"
          placeholder="14 digits"
        />
        <TextField
          form={form}
          path="billing.invoicePrefix"
          label="Bill number prefix"
          placeholder="INV"
        />
        <TextField
          form={form}
          path="billing.invoiceTitle"
          label="Heading on the bill"
          placeholder={gstEnabled ? "TAX INVOICE" : "e.g. BILL"}
          hint="Leave empty for the default."
        />
      </FieldGrid>

      {gstEnabled && (
        <SegmentedField
          form={form}
          path="billing.gstDisplay"
          label="GST lines"
          options={GST_DISPLAY_OPTIONS}
          hint="CGST + SGST splits the tax in half, as needed for sales within your state."
        />
      )}

      <SegmentedField
        form={form}
        path="billing.receiptNameDisplay"
        label="Name at the top"
        options={RECEIPT_NAME_OPTIONS}
        hint="You can still change it for a single receipt before printing."
      />

      <SubHeading>Show on the bill</SubHeading>
      <ToggleGrid>
        {SHOW_TOGGLES.map((t) => (
          <SwitchField key={t.key} form={form} path={`billing.show.${t.key}`} label={t.label} />
        ))}
      </ToggleGrid>

      <SubHeading>Extra lines under the header</SubHeading>
      <CustomLines form={form} />

      <TextAreaField
        form={form}
        path="billing.receiptFooter"
        label="Footer note"
        rows={2}
        placeholder="Thank you for dining with us!"
      />

      <SubHeading>Preview</SubHeading>
      <div className="flex justify-center overflow-x-auto rounded-xl border border-subtle bg-card-2 p-4">
        <InvoiceReceipt
          order={preview}
          billing={billing ?? {}}
          invoiceNumber={`${String(billing?.invoicePrefix || "INV").trim() || "INV"}-1042`}
        />
      </div>
    </BentoCard>
  );
}
