import Avatar from "../../../components/ui/Avatar";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import StatusBadge from "../../../components/ui/StatusBadge";
import cx from "../../../lib/cx";

const ROLE_LABELS = {
  kitchen: "Cook / Kitchen",
  waiter: "Waiter",
  cashier: "Cashier",
  delivery: "Delivery",
  host: "Host",
  other: "Other",
};

const STATUS_VARIANTS = {
  active: "success",
  invited: "accent",
  inactive: "neutral",
  suspended: "error",
};

export default function StaffCard({
  member,
  permissionMap,
  busy = false,
  selected = false,
  onToggleSelect,
  onEdit,
  onDelete,
  onResetPin,
}) {
  const perms = Array.isArray(member.permissions) ? member.permissions : [];

  return (
    <DashboardCard
      className={cx(
        "flex flex-col gap-3.5 transition-all",
        selected && "border-accent/60 ring-2 ring-accent",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <input
            type="checkbox"
            checked={selected}
            aria-label={`Select ${member.name}`}
            onChange={() => onToggleSelect?.(member.id)}
            className="size-4 shrink-0 accent-accent"
          />
          <Avatar src={member.avatarUrl} name={member.name} size="md" />
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-primary">
              {member.name}
            </h3>
            <p className="truncate text-xs text-secondary">
              {member.email || member.phone}
            </p>
          </div>
        </div>

        <StatusBadge variant={STATUS_VARIANTS[member.status] ?? "neutral"} dot>
          {member.status}
        </StatusBadge>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <StatusBadge variant="accent">
          {ROLE_LABELS[member.role] ?? member.role}
        </StatusBadge>
        <StatusBadge variant="neutral">
          {member.employmentType?.replace("_", " ")}
        </StatusBadge>
        <StatusBadge variant="neutral">
          {perms.length} {perms.length === 1 ? "permission" : "permissions"}
        </StatusBadge>
      </div>

      {perms.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {perms.slice(0, 4).map((key) => (
            <span
              key={key}
              className="rounded-md border border-subtle bg-card-2 px-2 py-0.5 text-[10px] font-medium text-secondary"
            >
              {permissionMap.get(key) ?? key}
            </span>
          ))}
          {perms.length > 4 && (
            <span className="rounded-md border border-subtle bg-card-2 px-2 py-0.5 text-[10px] font-medium text-accent">
              +{perms.length - 4} more
            </span>
          )}
        </div>
      )}

      <div className="mt-auto flex items-center justify-end gap-2 border-t border-subtle pt-3">
        <Button variant="secondary" size="sm" onClick={() => onEdit(member)}>
          Edit &amp; Permissions
        </Button>
        {onResetPin && (
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => onResetPin(member)}>
            Reset PIN
          </Button>
        )}
        <Button
          variant="danger"
          size="sm"
          loading={busy}
          onClick={() => onDelete(member)}
        >
          Delete
        </Button>
      </div>
    </DashboardCard>
  );
}
