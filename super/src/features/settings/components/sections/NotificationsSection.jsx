import BentoCard from "../BentoCard";
import {
  FieldGrid,
  ListField,
  NumberField,
  SubHeading,
  SwitchField,
  TextAreaField,
  TextField,
  ToggleGrid,
} from "../FormFields";

export default function NotificationsSection({ form, changes, className }) {
  // The saved SMTP password is never sent to the browser; only whether one exists (BUG-014).
  const passSet = form.get("notifications.smtp.passSet") === true;
  const clearing = form.get("notifications.smtp.clearPass") === true;
  return (
    <BentoCard
      icon="bell"
      title="Notifications, SMTP & WhatsApp"
      description="Control platform-wide channels, SMTP mail server, universal WhatsApp templates, and admin alerts."
      changes={changes}
      className={className}
    >
      <div className="space-y-3">
        <SubHeading>Platform Channels (Locked in Admin Panel when off)</SubHeading>
        <ToggleGrid>
          <SwitchField
            form={form}
            path="notifications.channels.emailEnabled"
            label="Email alerts"
          />
          <SwitchField
            form={form}
            path="notifications.channels.whatsappEnabled"
            label="WhatsApp alerts"
          />
          <SwitchField
            form={form}
            path="notifications.channels.pushEnabled"
            label="Push notifications"
          />
          <SwitchField
            form={form}
            path="notifications.channels.soundEnabled"
            label="Alert sound"
          />
        </ToggleGrid>
      </div>

      <div className="space-y-3 border-t border-subtle pt-4">
        <SubHeading>SMTP Configuration (Auth, OTP &amp; Verification Only)</SubHeading>
        <p className="text-xs text-secondary">
          Used strictly for Admin email verification, signup OTP, password reset, and staff PIN reset emails.
        </p>
        <FieldGrid>
          <TextField
            form={form}
            path="notifications.smtp.host"
            label="SMTP Host"
            placeholder="smtp.gmail.com"
          />
          <NumberField
            form={form}
            path="notifications.smtp.port"
            label="SMTP Port"
            min={1}
            max={65535}
          />
          <TextField
            form={form}
            path="notifications.smtp.user"
            label="SMTP Username"
            placeholder="noreply@yourdomain.com"
          />
          <TextField
            form={form}
            path="notifications.smtp.pass"
            label="SMTP Password / App Key"
            type="password"
            autoComplete="new-password"
            placeholder={passSet && !clearing ? "Saved: leave blank to keep" : ""}
            hint={
              clearing
                ? "The saved password will be removed when you save."
                : passSet
                  ? "Stored encrypted. Type a new one only to replace it."
                  : "Stored encrypted. It is never shown again after saving."
            }
          />
          {passSet && (
            <SwitchField
              form={form}
              path="notifications.smtp.clearPass"
              label="Remove saved password"
              hint="Emails then use the server's SMTP_PASS, if one is set."
            />
          )}
          <TextField
            form={form}
            path="notifications.fromName"
            label="Sender name"
          />
          <TextField
            form={form}
            path="notifications.fromEmail"
            label="Sender email"
            type="email"
          />
          <TextField
            form={form}
            path="notifications.replyToEmail"
            label="Reply-to email"
            type="email"
          />
        </FieldGrid>
        <SwitchField
          form={form}
          path="notifications.smtp.secure"
          label="Use SSL/TLS (port 465)"
        />
      </div>

      <div className="space-y-3 border-t border-subtle pt-4">
        <SubHeading>Universal WhatsApp API Template</SubHeading>
        <FieldGrid>
          <TextField
            form={form}
            path="notifications.whatsappTemplate.orderAlertTemplateName"
            label="Order Alert Template Name"
            placeholder="order_alert"
          />
          <TextField
            form={form}
            path="notifications.whatsappTemplate.customerAlertTemplateName"
            label="Customer Alert Template Name"
            placeholder="customer_order_update"
          />
          <TextField
            form={form}
            path="notifications.whatsappTemplate.languageCode"
            label="Language Code"
            placeholder="en"
          />
        </FieldGrid>
        <TextAreaField
          form={form}
          path="notifications.whatsappTemplate.bodyTemplate"
          label="Universal Message Template"
          hint="Placeholders: {{customerName}}, {{orderNumber}}, {{restaurantName}}, {{status}}, {{total}}"
          rows={3}
        />
      </div>

      <ListField
        form={form}
        path="notifications.adminAlertEmails"
        label="Admin alert emails"
        placeholder="name@company.com"
      />

      <div className="space-y-3 border-t border-subtle pt-4">
        <SubHeading>Alert me when</SubHeading>
        <ToggleGrid>
          <SwitchField
            form={form}
            path="notifications.events.newRestaurant"
            label="A restaurant joins"
          />
          <SwitchField
            form={form}
            path="notifications.events.paymentFailed"
            label="A payment fails"
          />
          <SwitchField
            form={form}
            path="notifications.events.subscriptionExpiring"
            label="A subscription expires soon"
          />
          <SwitchField
            form={form}
            path="notifications.events.newSupportTicket"
            label="A support ticket arrives"
          />
          <SwitchField
            form={form}
            path="notifications.events.securityAlert"
            label="A security alert fires"
          />
        </ToggleGrid>
      </div>
    </BentoCard>
  );
}
