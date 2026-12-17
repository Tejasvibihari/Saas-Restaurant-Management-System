import BentoCard from "../BentoCard";
import { FieldGrid, SegmentedField, TextAreaField, TextField } from "../FormFields";

const RECEIPT_NAME_OPTIONS = [
  { value: "both", label: "Both" },
  { value: "restaurant", label: "Restaurant name" },
  { value: "branch", label: "Branch name" },
];

export default function BillingSection({ form, changes, className }) {
  return (
    <BentoCard
      icon="receipt"
      title="Billing & Receipts"
      description="Tax registration and invoice formatting for customer bills."
      changes={changes}
      className={className}
    >
      <FieldGrid>
        <TextField
          form={form}
          path="billing.businessTaxId"
          label="Business tax ID"
          placeholder="e.g. 22AAAAA0000A1Z5"
          hint="GSTIN, VAT, or local tax number printed on receipts."
        />
        <TextField
          form={form}
          path="billing.invoicePrefix"
          label="Invoice prefix"
          placeholder="INV"
        />
      </FieldGrid>

      <SegmentedField
        form={form}
        path="billing.receiptNameDisplay"
        label="Name on thermal receipt"
        options={RECEIPT_NAME_OPTIONS}
        hint="Printed at the top of every bill. You can still change it for a single receipt before printing."
      />

      <TextAreaField
        form={form}
        path="billing.receiptFooter"
        label="Receipt footer note"
        rows={2}
        placeholder="Thank you for dining with us!"
      />
    </BentoCard>
  );
}
