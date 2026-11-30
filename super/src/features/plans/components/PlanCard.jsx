import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import Pressable from "../../../components/ui/Pressable";
import StatusBadge from "../../../components/ui/StatusBadge";
import Switch from "../../../components/ui/Switch";
import cx from "../../../lib/cx";
import { formatLimit, formatMoney } from "../constants";

const MAX_FEATURE_CHIPS = 4;

function IconButton({ label, icon, onClick, danger = false }) {
  return (
    <Pressable
      aria-label={label}
      title={label}
      onClick={onClick}
      burst={{ opacity: 0.55 }}
      className={cx(
        "flex size-9 items-center justify-center rounded-full text-secondary transition-colors duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        danger ? "hover:bg-error/10 hover:text-error" : "hover:bg-card-2 hover:text-primary",
      )}
    >
      <Icon name={icon} className="size-[18px]" />
    </Pressable>
  );
}

function formatDate(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

/**
 * Plan summary card: pricing, badges, included feature preview, quick active
 * switch, and view / edit / delete actions.
 */
export default function PlanCard({
  plan,
  cycle = "monthly",
  busy = false,
  index = 0,
  onView,
  onEdit,
  onDelete,
  onToggleActive,
}) {
  const entries = plan.features ?? [];
  const included = entries.filter((entry) => entry.enabled && entry.feature);
  const excludedCount = entries.filter((entry) => !entry.enabled && entry.feature).length;
  const shown = included.slice(0, MAX_FEATURE_CHIPS);
  const hiddenCount = included.length - shown.length;

  const primaryAmount = cycle === "yearly" ? plan.pricing?.yearly : plan.pricing?.monthly;
  const secondaryAmount = cycle === "yearly" ? plan.pricing?.monthly : plan.pricing?.yearly;
  const primaryPrice = formatMoney(primaryAmount, plan.currency);
  const secondaryPrice = formatMoney(secondaryAmount, plan.currency);
  const isFree = Number(primaryAmount ?? 0) === 0;
  const updated = formatDate(plan.updatedAt);

  return (
    <DashboardCard
      as="article"
      padding="none"
      aria-label={plan.name}
      style={{ animationDelay: `${Math.min(index, 11) * 35}ms` }}
      className={cx(
        "flex h-full animate-rise flex-col",
        plan.isFeatured && plan.isActive && "border-accent/35",
      )}
    >
      <div className="flex flex-1 flex-col gap-4 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span
            className={cx(
              "flex size-11 shrink-0 items-center justify-center rounded-2xl border",
              plan.isActive
                ? plan.isFeatured
                  ? "border-accent/35 bg-accent/15 text-accent"
                  : "border-accent/25 bg-accent/10 text-accent"
                : "border-subtle bg-card-2 text-secondary",
            )}
          >
            <Icon name={plan.isFeatured ? "star" : "plans"} className="size-5" />
          </span>

          <div className="min-w-0 flex-1">
            <h3
              title={plan.name}
              className={cx(
                "truncate text-[16px] font-semibold leading-snug",
                plan.isActive ? "text-primary" : "text-secondary",
              )}
            >
              {plan.name}
            </h3>
            <code title={plan.slug} className="mt-0.5 block truncate font-mono text-xs text-secondary">
              {plan.slug}
            </code>
          </div>

          <Switch
            checked={plan.isActive}
            busy={busy}
            onChange={() => onToggleActive(plan)}
            aria-label={plan.isActive ? `Deactivate ${plan.name}` : `Activate ${plan.name}`}
            title={plan.isActive ? "Active plan" : "Inactive plan"}
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <StatusBadge variant={plan.isActive ? "success" : "neutral"} dot>
            {plan.isActive ? "Active" : "Inactive"}
          </StatusBadge>
          <StatusBadge
            variant={plan.isPublic ? "neutral" : "warning"}
            icon={plan.isPublic ? "globe" : "lock"}
          >
            {plan.isPublic ? "Public" : "Private"}
          </StatusBadge>
          {plan.isFeatured && (
            <StatusBadge variant="accent" icon="star">
              Featured
            </StatusBadge>
          )}
        </div>

        <div className="rounded-2xl border border-subtle bg-card-2 px-4 py-3.5">
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold tabular-nums tracking-tight text-primary sm:text-[28px]">
              {primaryPrice}
            </span>
            {!isFree && (
              <span className="text-xs font-medium text-secondary">
                / {cycle === "yearly" ? "year" : "month"}
              </span>
            )}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-secondary tabular-nums">
            <span>
              {secondaryPrice}
              {Number(secondaryAmount ?? 0) > 0
                ? cycle === "yearly"
                  ? " / mo"
                  : " / yr"
                : ` (${cycle === "yearly" ? "monthly" : "yearly"})`}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {plan.trialDays === null || plan.trialDays === undefined
                ? "Platform default trial"
                : plan.trialDays === 0
                  ? "No free trial"
                  : `${plan.trialDays}-day trial`}
            </span>
          </p>
        </div>

        <p className="line-clamp-2 min-h-[2.6em] text-[13px] leading-relaxed text-secondary">
          {plan.description || "No description provided."}
        </p>

        <div className="mt-auto space-y-2 border-t border-subtle pt-3.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-secondary">
            <span>Included features</span>
            <span className="tabular-nums normal-case tracking-normal">
              {included.length} included{excludedCount > 0 ? ` · ${excludedCount} excluded` : ""}
            </span>
          </div>

          {included.length === 0 ? (
            <p className="text-xs text-secondary">No features enabled on this plan yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {shown.map(({ feature, limit }) => (
                <StatusBadge
                  key={feature._id}
                  variant={feature.valueType === "limit" ? "accent" : "neutral"}
                  icon={feature.valueType === "limit" ? "gauge" : "check"}
                  title={feature.key}
                >
                  {feature.valueType === "limit"
                    ? `${feature.name}: ${formatLimit(limit, feature.unit)}`
                    : feature.name}
                </StatusBadge>
              ))}
              {hiddenCount > 0 && <StatusBadge>+{hiddenCount} more</StatusBadge>}
            </div>
          )}
        </div>
      </div>

      <footer className="flex items-center justify-between gap-2 border-t border-subtle px-5 py-2.5 sm:px-6">
        <span className="truncate text-xs text-secondary">
          {updated ? `Updated ${updated}` : `Order ${plan.sortOrder ?? 0}`}
        </span>
        <div className="flex items-center gap-0.5">
          <IconButton label={`View ${plan.name}`} icon="eye" onClick={() => onView(plan)} />
          <IconButton label={`Edit ${plan.name}`} icon="edit" onClick={() => onEdit(plan)} />
          <IconButton
            label={`Delete ${plan.name}`}
            icon="trash"
            danger
            onClick={() => onDelete(plan)}
          />
        </div>
      </footer>
    </DashboardCard>
  );
}
