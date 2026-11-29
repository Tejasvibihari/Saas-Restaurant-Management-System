import BentoCard from "../BentoCard";
import { SelectField, TextField } from "../FormFields";

const PROVIDERS = [
  { value: "none", label: "None" },
  { value: "stripe", label: "Stripe" },
  { value: "razorpay", label: "Razorpay" },
  { value: "paypal", label: "PayPal" },
];

const MODES = [
  { value: "test", label: "Test" },
  { value: "live", label: "Live" },
];

export default function PaymentsSection({ form, changes, className }) {
  const live = form.get("payments.mode") === "live";

  return (
    <BentoCard
      icon="card"
      title="Payments"
      description="Gateway that collects subscription fees."
      changes={changes}
      className={className}
    >
      <SelectField form={form} path="payments.provider" label="Provider" options={PROVIDERS} />
      <SelectField
        form={form}
        path="payments.mode"
        label="Mode"
        options={MODES}
        hint={live ? "Live mode charges real money." : "Test mode never charges real money."}
      />
      <TextField
        form={form}
        path="payments.publicKey"
        label="Public key"
        hint="Public (publishable) key only. Keep secret keys in server environment variables."
      />
    </BentoCard>
  );
}
