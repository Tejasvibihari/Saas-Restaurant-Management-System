import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import SettingsIcon from "./SettingsIcon";

/**
 * Full-width message card for the non-happy paths:
 *   tone "info"  -> first-time setup (no settings document yet)
 *   tone "error" -> load / create failed
 */
export default function SettingsNotice({ tone = "info", title, message, actionLabel, onAction }) {
  const isError = tone === "error";

  return (
    <DashboardCard padding="lg" className="flex flex-col items-center gap-3 py-14 text-center">
      <div
        className={
          isError
            ? "flex size-14 items-center justify-center rounded-2xl border border-error/30 bg-error/10 text-error"
            : "flex size-14 items-center justify-center rounded-2xl border border-subtle bg-card-2 text-accent"
        }
      >
        <SettingsIcon name={isError ? "alert" : "gauge"} className="size-6" />
      </div>
      <h2 className="text-lg font-semibold text-primary">{title}</h2>
      <p role={isError ? "alert" : undefined} className="max-w-md text-sm text-secondary">
        {message}
      </p>
      {actionLabel && (
        <Button
          className="mt-2"
          variant={isError ? "secondary" : "primary"}
          leftIcon={<SettingsIcon name={isError ? "refresh" : "check"} className="size-4" />}
          onClick={onAction}
        >
          {actionLabel}
        </Button>
      )}
    </DashboardCard>
  );
}
