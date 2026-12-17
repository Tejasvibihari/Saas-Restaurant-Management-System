import Icon from "../../../../components/ui/Icon";
import BentoCard from "../BentoCard";
import {
  FieldGrid,
  SubHeading,
  SwitchField,
  TextField,
  ToggleGrid,
} from "../FormFields";

export default function NotificationsSection({
  form,
  changes,
  className,
  platformChannels,
  whatsappTemplate,
}) {
  const emailLocked = platformChannels?.emailEnabled === false;
  const whatsappLocked = platformChannels?.whatsappEnabled === false;
  const pushLocked = platformChannels?.pushEnabled === false;
  const soundLocked = platformChannels?.soundEnabled === false;

  return (
    <BentoCard
      icon="bell"
      title="Notifications & WhatsApp"
      description="Control channels, upload your WhatsApp Business API credentials, and choose order & customer alerts."
      changes={changes}
      className={className}
    >
      <div>
        <SubHeading className="mb-3">Channels</SubHeading>
        <ToggleGrid>
          <SwitchField
            form={form}
            path="notifications.emailEnabled"
            label="Email alerts"
            locked={emailLocked}
          />
          <SwitchField
            form={form}
            path="notifications.whatsappEnabled"
            label="WhatsApp alerts"
            locked={whatsappLocked}
          />
          <SwitchField
            form={form}
            path="notifications.pushEnabled"
            label="Push notifications"
            locked={pushLocked}
          />
          <SwitchField
            form={form}
            path="notifications.soundEnabled"
            label="Alert sound"
            locked={soundLocked}
          />
        </ToggleGrid>
      </div>

      <div className="border-t border-subtle pt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <SubHeading>WhatsApp Business API Credentials</SubHeading>
          {whatsappLocked && (
            <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-0.5 text-[11px] font-medium text-warning">
              <Icon name="lock" className="size-3" />
              Locked by Super Admin
            </span>
          )}
        </div>

        {whatsappLocked ? (
          <p className="rounded-xl border border-subtle bg-card-2 px-3.5 py-3 text-xs text-secondary">
            WhatsApp notifications are currently disabled by the platform Super Admin.
          </p>
        ) : (
          <div className="space-y-3">
            <FieldGrid>
              <TextField
                form={form}
                path="notifications.whatsapp.phoneNumberId"
                label="Phone Number ID"
                placeholder="e.g. 123456789012345"
              />
              <TextField
                form={form}
                path="notifications.whatsapp.businessAccountId"
                label="Business Account ID"
                placeholder="e.g. 987654321098765"
              />
              <TextField
                form={form}
                path="notifications.whatsapp.accessToken"
                label="WhatsApp Access Token"
                type="password"
                placeholder="EAAG..."
              />
              <TextField
                form={form}
                path="notifications.whatsapp.recipientPhone"
                label="Admin Alert Phone"
                placeholder="919876543210"
                hint="Include country code without +"
              />
            </FieldGrid>
            {whatsappTemplate && (
              <p className="text-[11px] text-secondary">
                Using platform universal templates:{" "}
                <span className="font-mono text-primary">
                  {whatsappTemplate.orderAlertTemplateName}
                </span>{" "}
                &amp;{" "}
                <span className="font-mono text-primary">
                  {whatsappTemplate.customerAlertTemplateName}
                </span>{" "}
                ({whatsappTemplate.languageCode})
              </p>
            )}
          </div>
        )}
      </div>

      <div className="border-t border-subtle pt-4">
        <SubHeading className="mb-3">Customer &amp; Event Alerts</SubHeading>
        <div className="mb-3">
          <SwitchField
            form={form}
            path="notifications.customerAlertsEnabled"
            label="Send alerts to customer on order updates"
            hint="Uses WhatsApp when enabled and customer phone is provided."
          />
        </div>
        <ToggleGrid>
          <SwitchField
            form={form}
            path="notifications.events.newOrder"
            label="New order received"
          />
          <SwitchField
            form={form}
            path="notifications.events.orderCancelled"
            label="Order cancelled"
          />
          <SwitchField
            form={form}
            path="notifications.events.lowInventory"
            label="Low inventory"
          />
          <SwitchField
            form={form}
            path="notifications.events.dailySummary"
            label="Daily sales summary"
          />
          <SwitchField
            form={form}
            path="notifications.events.staffAlert"
            label="Staff updates"
          />
          <SwitchField
            form={form}
            path="notifications.events.securityAlert"
            label="Security alerts"
          />
        </ToggleGrid>
      </div>
    </BentoCard>
  );
}
