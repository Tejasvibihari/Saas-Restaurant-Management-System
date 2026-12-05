import BentoCard from "../BentoCard";
import { FieldGrid, NumberField, SwitchField, ToggleGrid } from "../FormFields";

export default function OperationsSection({ form, changes, className }) {
  return (
    <BentoCard
      icon="sliders"
      title="Operations"
      description="Default order, tax, and table preferences inherited by new branches."
      changes={changes}
      className={className}
    >
      <FieldGrid>
        <NumberField
          form={form}
          path="operations.defaultTaxRate"
          label="Default tax rate"
          min={0}
          max={100}
          step={0.5}
          suffix="%"
        />
        <NumberField
          form={form}
          path="operations.serviceChargePercent"
          label="Service charge"
          min={0}
          max={50}
          step={0.5}
          suffix="%"
        />
        <NumberField
          form={form}
          path="operations.deliveryCharge"
          label="Delivery charge"
          min={0}
          max={5000}
          step={1}
        />
        <NumberField
          form={form}
          path="operations.freeDeliveryThreshold"
          label="Charge delivery below order"
          min={0}
          max={50000}
          step={10}
          hint="Orders below this subtotal are charged delivery (0 = all delivery orders)."
        />
        <NumberField
          form={form}
          path="operations.defaultPrepTimeMinutes"
          label="Default prep time"
          min={1}
          max={240}
          suffix="mins"
        />
      </FieldGrid>

      <ToggleGrid>
        <SwitchField
          form={form}
          path="operations.autoAcceptOrders"
          label="Auto-accept incoming orders"
          hint="Skip manual confirmation in kitchen queues."
        />
        <SwitchField
          form={form}
          path="operations.taxInclusivePricing"
          label="Tax-inclusive menu prices"
          hint="Menu prices already include tax."
        />
        <SwitchField
          form={form}
          path="operations.allowTableReservations"
          label="Allow table reservations"
        />
      </ToggleGrid>
    </BentoCard>
  );
}
