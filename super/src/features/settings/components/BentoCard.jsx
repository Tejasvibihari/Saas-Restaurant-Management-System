import DashboardCard from "../../../components/ui/DashboardCard";
import cx from "../../../lib/cx";
import SettingsIcon from "./SettingsIcon";

/**
 * One tile of the bento grid. Built on <DashboardCard /> so it keeps the
 * theme tokens and the click water-wave; clicks on its inputs and switches
 * are ignored by the card wave (those controls make their own).
 *
 * `className` carries the grid placement (col/row spans) from SettingsBento.
 * The body is a CSS container, so fields go two-per-row only when the TILE
 * is wide enough, on any screen size.
 */
export default function BentoCard({
  icon,
  title,
  description,
  changes = 0,
  className = "",
  children,
}) {
  return (
    <DashboardCard
      as="section"
      padding="none"
      aria-label={title}
      className={cx("flex min-w-0 flex-col", className)}
    >
      <header className="flex items-start gap-3 p-4 pb-0 sm:p-6 sm:pb-0">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-subtle bg-card-2 text-accent">
          <SettingsIcon name={icon} className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-primary">{title}</h2>
          <p className="mt-0.5 text-[13px] leading-relaxed text-secondary">{description}</p>
        </div>
        {changes > 0 && (
          <span className="shrink-0 rounded-full border border-accent/30 bg-accent/10 px-2.5 py-1 text-[11px] font-semibold text-accent">
            {changes} {changes === 1 ? "change" : "changes"}
          </span>
        )}
      </header>

      <div className="@container flex flex-1 flex-col gap-5 p-4 pt-5 sm:p-6 sm:pt-5">
        {children}
      </div>
    </DashboardCard>
  );
}
