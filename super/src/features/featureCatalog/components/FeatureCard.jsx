import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import Pressable from "../../../components/ui/Pressable";
import Switch from "../../../components/ui/Switch";
import cx from "../../../lib/cx";
import { categoryLabel } from "../constants";

const MAX_DEPENDENCY_CHIPS = 3;

function Chip({ tone = "neutral", icon, children, title }) {
  return (
    <span
      title={title}
      className={cx(
        "inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium leading-none",
        tone === "accent"
          ? "border-accent/30 bg-accent/10 text-accent"
          : tone === "success"
            ? "border-success/30 bg-success/10 text-success"
            : "border-subtle bg-card-2 text-secondary",
      )}
    >
      {icon && <Icon name={icon} className="size-3 shrink-0" />}
      <span className="truncate">{children}</span>
    </span>
  );
}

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
 * One feature as a card: what it is, how it behaves in a plan, what it
 * needs, and the actions. Clicking the card background makes the gradient
 * wave; the switch and the icon buttons make their own.
 *
 *   feature   the feature object from the API
 *   byKey     Map key -> feature, to show dependency NAMES instead of keys
 *   busy      a request for this card is running (switch shows a spinner)
 *   index     position in its group, only used to stagger the entrance
 */
export default function FeatureCard({
  feature,
  byKey,
  busy = false,
  index = 0,
  onEdit,
  onDelete,
  onToggleActive,
}) {
  const isLimit = feature.valueType === "limit";
  const dependencies = feature.dependsOn ?? [];
  const shown = dependencies.slice(0, MAX_DEPENDENCY_CHIPS);
  const hidden = dependencies.length - shown.length;
  const updated = formatDate(feature.updatedAt);

  return (
    <DashboardCard
      as="article"
      padding="none"
      aria-label={feature.name}
      style={{ animationDelay: `${Math.min(index, 11) * 35}ms` }}
      className="flex h-full animate-rise flex-col"
    >
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <span
            className={cx(
              "flex size-11 shrink-0 items-center justify-center rounded-2xl border",
              feature.isActive
                ? "border-accent/25 bg-accent/10 text-accent"
                : "border-subtle bg-card-2 text-secondary",
            )}
          >
            <Icon name={isLimit ? "gauge" : "features"} className="size-5" />
          </span>

          <div className="min-w-0 flex-1">
            <h3
              title={feature.name}
              className={cx(
                "truncate text-[15px] font-semibold leading-snug",
                feature.isActive ? "text-primary" : "text-secondary",
              )}
            >
              {feature.name}
            </h3>
            <code title={feature.key} className="mt-0.5 block truncate font-mono text-xs text-secondary">
              {feature.key}
            </code>
          </div>

          <Switch
            checked={feature.isActive}
            busy={busy}
            onChange={() => onToggleActive(feature)}
            aria-label={
              feature.isActive ? `Deactivate ${feature.name}` : `Activate ${feature.name}`
            }
            title={feature.isActive ? "Active: can be added to plans" : "Inactive: hidden from new plans"}
          />
        </div>

        <p className="line-clamp-2 min-h-[2.6em] text-[13px] leading-relaxed text-secondary">
          {feature.description || "No description yet."}
        </p>

        <div className="flex flex-wrap gap-1.5">
          <Chip>{categoryLabel(feature.category)}</Chip>
          {isLimit ? (
            <Chip tone="accent" icon="gauge" title="A plan sets a number for this feature">
              Limit{feature.unit ? ` · ${feature.unit}` : ""}
            </Chip>
          ) : (
            <Chip icon="features" title="A plan switches this feature on or off">
              On / off
            </Chip>
          )}
          {!feature.isActive && <Chip>Inactive</Chip>}
        </div>

        {dependencies.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-subtle pt-3.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
              Needs
            </span>
            {shown.map((key) => (
              <Chip key={key} icon="link" title={key}>
                {byKey.get(key)?.name ?? key}
              </Chip>
            ))}
            {hidden > 0 && <Chip>+{hidden} more</Chip>}
          </div>
        )}
      </div>

      <footer className="flex items-center justify-between gap-2 border-t border-subtle px-5 py-2.5">
        <span className="truncate text-xs text-secondary">
          {updated ? `Updated ${updated}` : ""}
        </span>
        <div className="flex items-center gap-0.5">
          <IconButton label={`Edit ${feature.name}`} icon="edit" onClick={() => onEdit(feature)} />
          <IconButton
            label={`Delete ${feature.name}`}
            icon="trash"
            danger
            onClick={() => onDelete(feature)}
          />
        </div>
      </footer>
    </DashboardCard>
  );
}
