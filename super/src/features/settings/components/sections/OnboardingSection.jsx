import { useEffect, useState } from "react";
import axiosClient from "../../../../lib/axiosClient";
import BentoCard from "../BentoCard";
import { NumberField, SelectField, SwitchField } from "../FormFields";

export default function OnboardingSection({ form, changes, className }) {
  const [plans, setPlans] = useState([]);

  useEffect(() => {
    let cancelled = false;
    axiosClient
      .get("/api/v1/super-admin/plans")
      .then((res) => {
        if (cancelled) return;
        setPlans(Array.isArray(res.data?.plans) ? res.data.plans : []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const planOptions = [
    { value: "", label: "Auto (Highest Active Premium/Pro Plan)" },
    ...plans.map((p) => ({
      value: p._id ?? p.id,
      label: `${p.name} (${p.slug})`,
    })),
  ];

  return (
    <BentoCard
      icon="userPlus"
      title="Onboarding & New Signup Plan"
      description="Control how new restaurants sign up and which plan & trial duration they get automatically."
      changes={changes}
      className={className}
    >
      <div className="space-y-2.5">
        <SwitchField form={form} path="onboarding.allowSelfSignup" label="Allow self sign-up" />
        <SwitchField form={form} path="onboarding.requireEmailVerification" label="Require email verification" />
        <SwitchField form={form} path="onboarding.requireManualApproval" label="Require manual approval" />
      </div>
      <SelectField
        form={form}
        path="onboarding.defaultPlanId"
        label="Default plan on signup"
        options={planOptions}
        hint="Plan assigned automatically when a new restaurant signs up."
      />
      <NumberField
        form={form}
        path="subscription.trialDays"
        label="Free trial / promotional period (days)"
        min={0}
        max={3650}
        suffix="days"
        hint="365 = 1 year free, 15 = 15-day free trial. Set 0 for no expiry."
      />
    </BentoCard>
  );
}
