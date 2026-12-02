import BentoCard from "../BentoCard";
import { FieldGrid, SwitchField, TextAreaField, TextField } from "../FormFields";

export default function MaintenanceSection({ form, changes, className }) {
  const enabled = form.get("maintenance.enabled") === true;

  return (
    <BentoCard
      icon="wrench"
      title="Maintenance"
      description="Planned downtime switch for every restaurant."
      changes={changes}
      className={className}
    >
      <SwitchField
        form={form}
        path="maintenance.enabled"
        label="Maintenance mode"
        hint={enabled ? "Restaurants see the message below." : "The platform is running normally."}
      />
      <TextAreaField form={form} path="maintenance.message" label="Message shown to users" />
      <FieldGrid>
        <TextField form={form} path="maintenance.startsAt" label="Starts at" type="datetime-local" />
        <TextField form={form} path="maintenance.endsAt" label="Ends at" type="datetime-local" />
      </FieldGrid>
      <p className="text-xs leading-relaxed text-secondary">
        Times use your browser's time zone. Leave both empty to keep maintenance on until you turn it off.
      </p>
    </BentoCard>
  );
}
