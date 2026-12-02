import BentoCard from "../BentoCard";
import { FieldGrid, ListField, SubHeading, SwitchField, TextField, ToggleGrid } from "../FormFields";

export default function NotificationsSection({ form, changes, className }) {
  return (
    <BentoCard
      icon="bell"
      title="Notifications"
      description="Outgoing email identity and which events alert admins."
      changes={changes}
      className={className}
    >
      <FieldGrid>
        <TextField form={form} path="notifications.fromName" label="Sender name" />
        <TextField form={form} path="notifications.fromEmail" label="Sender email" type="email" />
        <TextField form={form} path="notifications.replyToEmail" label="Reply-to email" type="email" />
      </FieldGrid>
      <ListField
        form={form}
        path="notifications.adminAlertEmails"
        label="Admin alert emails"
        placeholder="name@company.com"
      />
      <div className="space-y-3">
        <SubHeading>Alert me when</SubHeading>
        <ToggleGrid>
          <SwitchField form={form} path="notifications.events.newRestaurant" label="A restaurant joins" />
          <SwitchField form={form} path="notifications.events.paymentFailed" label="A payment fails" />
          <SwitchField form={form} path="notifications.events.subscriptionExpiring" label="A subscription expires soon" />
          <SwitchField form={form} path="notifications.events.newSupportTicket" label="A support ticket arrives" />
          <SwitchField form={form} path="notifications.events.securityAlert" label="A security alert fires" />
        </ToggleGrid>
      </div>
    </BentoCard>
  );
}
