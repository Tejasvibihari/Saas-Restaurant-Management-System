import BentoCard from "../BentoCard";
import { SubHeading, SwitchField, ToggleGrid } from "../FormFields";

export default function NotificationsSection({ form, changes, className }) {
  return (
    <BentoCard
      icon="bell"
      title="Notifications"
      description="Choose how and when you receive alerts across your branches."
      changes={changes}
      className={className}
    >
      <div>
        <SubHeading className="mb-3">Channels</SubHeading>
        <ToggleGrid>
          <SwitchField form={form} path="notifications.emailEnabled" label="Email alerts" />
          <SwitchField form={form} path="notifications.smsEnabled" label="SMS alerts" />
          <SwitchField form={form} path="notifications.pushEnabled" label="Push notifications" />
          <SwitchField form={form} path="notifications.soundEnabled" label="Alert sound" />
        </ToggleGrid>
      </div>

      <div className="border-t border-subtle pt-4">
        <SubHeading className="mb-3">Events</SubHeading>
        <ToggleGrid>
          <SwitchField form={form} path="notifications.events.newOrder" label="New order received" />
          <SwitchField form={form} path="notifications.events.orderCancelled" label="Order cancelled" />
          <SwitchField form={form} path="notifications.events.lowInventory" label="Low inventory" />
          <SwitchField form={form} path="notifications.events.dailySummary" label="Daily sales summary" />
          <SwitchField form={form} path="notifications.events.staffAlert" label="Staff updates" />
          <SwitchField form={form} path="notifications.events.securityAlert" label="Security alerts" />
        </ToggleGrid>
      </div>
    </BentoCard>
  );
}
