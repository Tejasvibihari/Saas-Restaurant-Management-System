import BentoCard from "../BentoCard";
import { FieldGrid, TextAreaField, TextField } from "../FormFields";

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
