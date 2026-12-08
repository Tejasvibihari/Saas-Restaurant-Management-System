import cx from "../../lib/cx";
import Icon from "./Icon";

/**
 * Horizontal pill tabs. Scrolls sideways on small phones instead of wrapping,
 * so every tab stays one tap away.
 *
 * tabs: [{ id, label, icon?, count?, tone? }]
 */
export default function SegmentedTabs({ tabs, value, onChange, className = "" }) {
  return (
    <div
      role="tablist"
      className={cx(
        "-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0",
        className,
      )}
    >
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={cx(
              "inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              active
                ? "border-accent bg-accent text-white"
                : "border-subtle bg-card-2 text-secondary hover:text-primary",
            )}
          >
            {t.icon && <Icon name={t.icon} className="size-4" />}
            <span>{t.label}</span>
            {t.count !== undefined && t.count !== null && (
              <span
                className={cx(
                  "min-w-5 rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums",
                  active
                    ? "bg-white/20 text-white"
                    : t.tone === "warning" && t.count > 0
                      ? "bg-warning/15 text-warning"
                      : "bg-card text-secondary",
                )}
              >
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
