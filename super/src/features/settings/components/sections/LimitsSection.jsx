import BentoCard from "../BentoCard";
import { FieldGrid, ListField, NumberField, SubHeading } from "../FormFields";

export default function LimitsSection({ form, changes, className }) {
  return (
    <BentoCard
      icon="gauge"
      title="Limits"
      description="Protect the platform from abuse."
      changes={changes}
      className={className}
    >
      <div className="space-y-3">
        <SubHeading>API rate limit</SubHeading>
        <FieldGrid>
          <NumberField form={form} path="limits.apiRateLimit.maxRequests" label="Max requests" min={1} />
          <NumberField form={form} path="limits.apiRateLimit.windowSeconds" label="Per window" min={1} suffix="sec" />
        </FieldGrid>
      </div>
      <div className="space-y-3">
        <SubHeading>Uploads</SubHeading>
        <NumberField form={form} path="limits.upload.maxFileSizeMB" label="Max file size" min={0.1} step={0.1} suffix="MB" />
        <ListField
          form={form}
          path="limits.upload.allowedMimeTypes"
          label="Allowed file types"
          placeholder="image/png"
        />
      </div>
    </BentoCard>
  );
}
