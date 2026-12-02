import BentoCard from "../BentoCard";
import { FieldGrid, ListField, NumberField, SwitchField } from "../FormFields";

export default function SubscriptionSection({ form, changes, className }) {
  return (
    <BentoCard
      icon="repeat"
      title="Subscription"
      description="Trial, expiry and renewal behaviour."
      changes={changes}
      className={className}
    >
      <FieldGrid>
        <NumberField form={form} path="subscription.trialDays" label="Free trial" min={0} suffix="days" />
        <NumberField form={form} path="subscription.gracePeriodDays" label="Grace period" min={0} suffix="days" />
      </FieldGrid>
      <ListField
        form={form}
        path="subscription.renewalReminderDays"
        kind="number"
        label="Renewal reminders"
        placeholder="Days before expiry, e.g. 7"
        hint="Reminders are sent this many days before a plan expires."
      />
      <div className="space-y-2.5">
        <SwitchField
          form={form}
          path="subscription.autoSuspendAfterGrace"
          label="Auto-suspend after grace period"
        />
        <SwitchField form={form} path="subscription.allowPlanDowngrade" label="Allow plan downgrades" />
        <SwitchField form={form} path="subscription.prorateUpgrades" label="Prorate upgrades" />
      </div>
    </BentoCard>
  );
}
