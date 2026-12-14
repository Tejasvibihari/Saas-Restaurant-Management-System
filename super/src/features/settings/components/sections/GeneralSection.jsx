import BentoCard from "../BentoCard";
import {
  FieldGrid,
  SelectField,
  SubHeading,
  SwitchField,
  TextField,
} from "../FormFields";

const TIMEZONES = (() => {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return ["UTC"];
  }
})();

const CURRENCIES = (() => {
  try {
    return Intl.supportedValuesOf("currency");
  } catch {
    return ["USD", "EUR", "GBP", "INR"];
  }
})();

const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "hi", label: "Hindi" },
  { value: "es", label: "Spanish" },
  { value: "fr", label: "French" },
  { value: "de", label: "German" },
  { value: "pt", label: "Portuguese" },
  { value: "ar", label: "Arabic" },
  { value: "bn", label: "Bengali" },
  { value: "ta", label: "Tamil" },
  { value: "zh", label: "Chinese" },
  { value: "ja", label: "Japanese" },
];

const DATE_FORMATS = [
  { value: "DD/MM/YYYY", label: "DD/MM/YYYY" },
  { value: "MM/DD/YYYY", label: "MM/DD/YYYY" },
  { value: "YYYY-MM-DD", label: "YYYY-MM-DD" },
];

const TIME_FORMATS = [
  { value: "12h", label: "12-hour" },
  { value: "24h", label: "24-hour" },
];

export default function GeneralSection({ form, changes, className }) {
  return (
    <BentoCard
      icon="globe"
      title="General"
      description="Platform identity and the regional defaults every restaurant starts with."
      changes={changes}
      className={className}
    >
      <FieldGrid>
        <TextField form={form} path="general.platformName" label="Platform name" />
        <TextField form={form} path="general.legalCompanyName" label="Legal company name" />
        <TextField form={form} path="general.websiteUrl" label="Website" type="url" placeholder="https://" />
        <TextField form={form} path="general.supportEmail" label="Support email" type="email" />
        <TextField form={form} path="general.supportPhone" label="Support phone" type="tel" />
        <TextField
          form={form}
          path="general.supportWhatsapp"
          label="Support WhatsApp number"
          type="tel"
          placeholder="+91 98765 00000"
          hint="Used for instant WhatsApp support chat from restaurant admin panels."
        />
        <TextField form={form} path="general.logoUrl" label="Logo URL" type="url" placeholder="https://" />
        <TextField form={form} path="general.faviconUrl" label="Favicon URL" type="url" placeholder="https://" />
      </FieldGrid>

      <div className="grid gap-3 sm:grid-cols-2">
        <SwitchField
          form={form}
          path="general.supportAvailable"
          label="Super Admin Online for Support"
          hint="When off, the AI assistant responds immediately on your behalf."
        />
        <SwitchField
          form={form}
          path="general.supportAiAutoReply"
          label="AI Support Assistant"
          hint="Automatically replies and collects query details when you are unavailable."
        />
      </div>

      <SwitchField
        form={form}
        path="general.deliveryEnabled"
        label="Enable Delivery Feature (All Restaurants)"
        hint="When off, only Dine-In and Takeaway are enabled across Admin and Customer apps. Turn on to unlock Delivery in the next update."
      />

      <div className="space-y-3">
        <SubHeading>QR code credit</SubHeading>
        <SwitchField
          form={form}
          path="general.qrCreditEnabled"
          label="Show credit on restaurant QR codes"
          hint="Printed small at the bottom of every QR card restaurants design, print or download."
        />
        {form.get("general.qrCreditEnabled") !== false && (
          <TextField
            form={form}
            path="general.qrCreditText"
            label="Credit text"
            hint="Up to 60 characters, e.g. by Root Technology."
            placeholder="by Root Technology"
          />
        )}
      </div>

      <div className="space-y-3">
        <SubHeading>Regional defaults</SubHeading>
        <FieldGrid>
          <TextField
            form={form}
            path="general.defaultTimezone"
            label="Time zone"
            suggestions={TIMEZONES}
            hint="IANA name, e.g. Asia/Kolkata."
          />
          <SelectField form={form} path="general.defaultLanguage" label="Language" options={LANGUAGES} />
          <TextField
            form={form}
            path="general.defaultCurrency"
            label="Currency"
            suggestions={CURRENCIES}
            hint="3-letter ISO 4217 code, e.g. INR."
          />
          <div className="grid grid-cols-2 gap-4">
            <SelectField form={form} path="general.dateFormat" label="Date" options={DATE_FORMATS} />
            <SelectField form={form} path="general.timeFormat" label="Time" options={TIME_FORMATS} />
          </div>
        </FieldGrid>
      </div>

      <div className="space-y-3">
        <SubHeading>Company address</SubHeading>
        <FieldGrid>
          <TextField form={form} path="general.address.line1" label="Address line 1" autoComplete="address-line1" />
          <TextField form={form} path="general.address.line2" label="Address line 2" autoComplete="address-line2" />
          <TextField form={form} path="general.address.city" label="City" autoComplete="address-level2" />
          <TextField form={form} path="general.address.state" label="State / region" autoComplete="address-level1" />
          <TextField form={form} path="general.address.country" label="Country" autoComplete="country-name" />
          <TextField form={form} path="general.address.postalCode" label="Postal code" autoComplete="postal-code" />
        </FieldGrid>
      </div>
    </BentoCard>
  );
}
