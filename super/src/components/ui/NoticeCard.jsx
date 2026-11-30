import Button from "./Button";
import DashboardCard from "./DashboardCard";
import Icon from "./Icon";

/**
 * Reusable empty / error / informational notice card built on DashboardCard.
 */
export default function NoticeCard({
  tone = "info",
  icon = "info",
  title,
  message,
  actionLabel,
  onAction,
  actionIcon,
  actionVariant,
}) {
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
        <Icon name={icon ?? (isError ? "alert" : "info")} className="size-6" />
      </div>
      <h2 className="text-lg font-semibold text-primary">{title}</h2>
      {message && (
        <p role={isError ? "alert" : undefined} className="max-w-md text-sm text-secondary">
          {message}
        </p>
      )}
      {actionLabel && onAction && (
        <Button
          className="mt-2"
          variant={actionVariant ?? (isError ? "secondary" : "primary")}
          leftIcon={actionIcon ? <Icon name={actionIcon} className="size-4" /> : null}
          onClick={onAction}
        >
          {actionLabel}
        </Button>
      )}
    </DashboardCard>
  );
}
