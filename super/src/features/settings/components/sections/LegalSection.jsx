import BentoCard from "../BentoCard";
import { TextField } from "../FormFields";

export default function LegalSection({ form, changes, className }) {
  return (
    <BentoCard
      icon="scale"
      title="Legal"
      description="Links shown at sign-up and in the footer."
      changes={changes}
      className={className}
    >
      <TextField form={form} path="legal.termsUrl" label="Terms of service" type="url" placeholder="https://" />
      <TextField form={form} path="legal.privacyUrl" label="Privacy policy" type="url" placeholder="https://" />
      <TextField form={form} path="legal.cookiePolicyUrl" label="Cookie policy" type="url" placeholder="https://" />
    </BentoCard>
  );
}
