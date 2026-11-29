import BentoCard from "../BentoCard";
import { NumberField } from "../FormFields";

export default function DataRetentionSection({ form, changes, className }) {
  return (
    <BentoCard
      icon="database"
      title="Data retention"
      description="How long records are kept."
      changes={changes}
      className={className}
    >
      <NumberField
        form={form}
        path="dataRetention.auditLogRetentionDays"
        label="Audit logs"
        min={30}
        suffix="days"
      />
      <NumberField
        form={form}
        path="dataRetention.deletedRestaurantRetentionDays"
        label="Deleted restaurants"
        min={0}
        suffix="days"
        hint="Time before a deleted restaurant's data is removed."
      />
    </BentoCard>
  );
}
