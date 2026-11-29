import BentoCard from "../BentoCard";
import { SwitchField, TextField } from "../FormFields";

export default function OnboardingSection({ form, changes, className }) {
  return (
    <BentoCard
      icon="userPlus"
      title="Onboarding"
      description="How new restaurants join the platform."
      changes={changes}
      className={className}
    >
      <div className="space-y-2.5">
        <SwitchField form={form} path="onboarding.allowSelfSignup" label="Allow self sign-up" />
        <SwitchField form={form} path="onboarding.requireEmailVerification" label="Require email verification" />
        <SwitchField form={form} path="onboarding.requireManualApproval" label="Require manual approval" />
      </div>
      <TextField
        form={form}
        path="onboarding.defaultPlanId"
        label="Default plan ID"
        placeholder="24-character plan ID"
        hint="Plan assigned to new restaurants. Leave empty for none."
      />
    </BentoCard>
  );
}
