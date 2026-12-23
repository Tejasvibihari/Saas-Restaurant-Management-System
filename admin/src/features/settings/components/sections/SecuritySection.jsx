import BentoCard from "../BentoCard";
import { SwitchField, ToggleGrid } from "../FormFields";

export default function SecuritySection({ form, changes, className }) {
  return (
    <BentoCard
      icon="shield"
      title="Security"
      description="Protect your owner account and active dashboard sessions."
      changes={changes}
      className={className}
    >
      <ToggleGrid>
        <SwitchField
          form={form}
          path="security.twoFactorEnabled"
          label="Two-factor authentication"
          hint="Require an extra verification step at sign-in."
        />
        <SwitchField
          form={form}
          path="security.loginAlerts"
          label="New login alerts"
          hint="Notify you when your account signs in from a new device."
        />
      </ToggleGrid>

      {/* No idle timeout: you stay signed in on each device until you log out. */}
    </BentoCard>
  );
}
