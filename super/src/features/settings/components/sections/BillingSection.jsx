import BentoCard from "../BentoCard";
import { FieldGrid, NumberField, SwitchField, TextAreaField, TextField } from "../FormFields";

export default function BillingSection({ form, changes, className }) {
  return (
    <BentoCard
      icon="receipt"
      title="Billing"
      description="Tax and how invoices look."
      changes={changes}
      className={className}
    >
      <FieldGrid>
        <TextField form={form} path="billing.taxName" label="Tax name" placeholder="GST, VAT…" />
        <NumberField form={form} path="billing.defaultTaxRate" label="Default tax rate" min={0} max={100} step={0.01} suffix="%" />
        <TextField form={form} path="billing.companyTaxId" label="Company tax ID" placeholder="GSTIN, VAT number…" />
        <TextField form={form} path="billing.invoicePrefix" label="Invoice prefix" placeholder="INV" />
      </FieldGrid>
      <SwitchField
        form={form}
        path="billing.taxInclusivePricing"
        label="Tax-inclusive pricing"
        hint="Plan prices already include tax."
      />
      <TextAreaField form={form} path="billing.invoiceFooter" label="Invoice footer" hint="Printed at the bottom of every invoice." />
    </BentoCard>
  );
}
