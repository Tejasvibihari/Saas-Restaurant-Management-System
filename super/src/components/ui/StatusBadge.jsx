import cx from "../../lib/cx";
import Icon from "./Icon";

const VARIANTS = {
  neutral: "border-subtle bg-card-2 text-secondary",
  accent: "border-accent/30 bg-accent/10 text-accent",
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  error: "border-error/30 bg-error/10 text-error",
};

const DOT_COLORS = {
  neutral: "bg-secondary",
  accent: "bg-accent",
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-error",
};

/**
 * Reusable pill badge for statuses, tags, and metadata (DESIGN_SYSTEM.md §2.4).
 */
export default function StatusBadge({
  variant = "neutral",
  icon,
  dot = false,
  title,
  className = "",
  children,
}) {
  return (
    <span
      title={title}
      className={cx(
        "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium leading-none",
        VARIANTS[variant] ?? VARIANTS.neutral,
        className,
      )}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={cx("size-1.5 shrink-0 rounded-full", DOT_COLORS[variant] ?? DOT_COLORS.neutral)}
        />
      )}
      {icon && <Icon name={icon} className="size-3 shrink-0" />}
      <span className="truncate">{children}</span>
    </span>
  );
}
