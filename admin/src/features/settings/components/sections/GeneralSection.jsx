import BentoCard from "../BentoCard";
import { FieldGrid, SelectField, TextField } from "../FormFields";

const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "hi", label: "Hindi" },
];

const CURRENCIES = [
  { value: "INR", label: "INR (₹)" },
  { value: "USD", label: "USD ($)" },
  { value: "EUR", label: "EUR (€)" },
  { value: "GBP", label: "GBP (£)" },
  { value: "AED", label: "AED" },
];

const DATE_FORMATS = [
  { value: "DD/MM/YYYY", label: "DD/MM/YYYY" },
  { value: "MM/DD/YYYY", label: "MM/DD/YYYY" },
  { value: "YYYY-MM-DD", label: "YYYY-MM-DD" },
];

const TIME_FORMATS = [
  { value: "12h", label: "12-hour (AM/PM)" },
  { value: "24h", label: "24-hour" },
];

export default function GeneralSection({ form, changes, className }) {
  return (
    <BentoCard
      icon="globe"
      title="General & Region"
      description="Default timezone, currency, and date formats across your branches."
      changes={changes}
      className={className}
    >
      <FieldGrid>
        <TextField
          form={form}
          path="general.defaultTimezone"
          label="Default timezone"
          placeholder="Asia/Kolkata"
          hint="IANA timezone name (e.g. Asia/Kolkata, UTC)."
        />
        <SelectField
          form={form}
          path="general.defaultCurrency"
          label="Default currency"
          options={CURRENCIES}
        />
        <SelectField
          form={form}
          path="general.defaultLanguage"
          label="Language"
          options={LANGUAGES}
        />
        <SelectField
          form={form}
          path="general.dateFormat"
          label="Date format"
          options={DATE_FORMATS}
        />
        <SelectField
          form={form}
          path="general.timeFormat"
          label="Time format"
          options={TIME_FORMATS}
        />
      </FieldGrid>
    </BentoCard>
  );
}
