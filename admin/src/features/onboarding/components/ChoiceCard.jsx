import Icon from "../../../components/ui/Icon";
import Pressable from "../../../components/ui/Pressable";
import cx from "../../../lib/cx";

/**
 * Selectable card used as a radio option. Wrap several in
 * <div role="radiogroup" aria-label="...">.
 */
export default function ChoiceCard({
  selected,
  onSelect,
  title,
  description,
  icon,
  badge,
  leading,
  compact = false,
  className,
  children,
}) {
  return (
    <Pressable
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cx(
        "flex w-full items-start gap-3.5 rounded-2xl border text-left transition-[border-color,background-color,box-shadow] duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        compact ? "p-3.5" : "p-4",
        selected
          ? "border-accent/60 bg-accent/[0.07] shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-accent)_35%,transparent)]"
          : "border-subtle bg-card-2 hover:border-hairline hover:bg-elevated",
        className,
      )}
    >
      {leading ??
        (icon && (
          <span
            className={cx(
              "flex size-10 shrink-0 items-center justify-center rounded-xl border border-subtle transition-colors duration-150",
              selected ? "bg-accent/15 text-accent" : "bg-card text-secondary",
            )}
          >
            <Icon name={icon} className="size-5" />
          </span>
        ))}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-primary">
          {title}
          {badge && (
            <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent">
              {badge}
            </span>
          )}
        </span>
        {description && (
          <span className="mt-0.5 block text-[13px] leading-relaxed text-secondary">
            {description}
          </span>
        )}
        {children}
      </span>
      <span
        aria-hidden="true"
        className={cx(
          "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-150",
          selected ? "border-accent bg-accent text-app" : "border-hairline text-transparent",
        )}
      >
        <Icon name="check" className="size-3" strokeWidth={3} />
      </span>
    </Pressable>
  );
}
