import BentoCard from "../BentoCard";
import {
  FieldGrid,
  ListField,
  NumberField,
  SelectField,
  SubHeading,
  SwitchField,
  ToggleGrid,
} from "../FormFields";

const PIN_LENGTHS = [
  { value: 4, label: "4 digits" },
  { value: 6, label: "6 digits" },
];

export default function SecuritySection({ form, changes, className }) {
  return (
    <BentoCard
      icon="shield"
      title="Security"
      description="Rules for signing in to the admin panel."
      changes={changes}
      className={className}
    >
      <div className="space-y-3">
        <SubHeading>Password policy</SubHeading>
        <FieldGrid>
          <NumberField
            form={form}
            path="security.passwordPolicy.minLength"
            label="Minimum length"
            min={6}
            max={128}
            suffix="chars"
          />
          <SelectField
            form={form}
            path="security.pinLength"
            label="PIN length"
            options={PIN_LENGTHS}
            numeric
            hint="Applies to new or changed PINs."
          />
        </FieldGrid>
        <ToggleGrid>
          <SwitchField form={form} path="security.passwordPolicy.requireUppercase" label="Uppercase letter" />
          <SwitchField form={form} path="security.passwordPolicy.requireLowercase" label="Lowercase letter" />
          <SwitchField form={form} path="security.passwordPolicy.requireNumber" label="Number" />
          <SwitchField form={form} path="security.passwordPolicy.requireSymbol" label="Symbol" />
        </ToggleGrid>
      </div>

      <div className="space-y-3">
        <SubHeading>Sessions and lockout</SubHeading>
        <FieldGrid>
          <NumberField form={form} path="security.maxLoginAttempts" label="Max login attempts" min={1} max={20} />
          <NumberField form={form} path="security.lockoutMinutes" label="Lockout duration" min={1} suffix="min" />
          <NumberField
            form={form}
            path="security.sessionTimeoutMinutes"
            label="Idle session timeout"
            min={5}
            suffix="min"
          />
          <NumberField form={form} path="security.refreshTokenDays" label="Refresh token lifetime" min={1} suffix="days" />
        </FieldGrid>
        <SwitchField
          form={form}
          path="security.requireTwoFactor"
          label="Require two-factor authentication"
          hint="Every admin must verify with a second factor."
        />
      </div>

      <ListField
        form={form}
        path="security.ipAllowlist"
        label="IP allowlist"
        placeholder="203.0.113.7 or 10.0.0.0/24"
        hint="Leave empty to allow any IP. Double-check your own address first, or you can lock yourself out."
      />
    </BentoCard>
  );
}
