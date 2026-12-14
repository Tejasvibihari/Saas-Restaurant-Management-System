import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import StatusBadge from "../../../components/ui/StatusBadge";
import cx from "../../../lib/cx";
import { getDisplayPricing } from "../menuPricing";

export default function OffersCombosBentoTile({
  items,
  onCreateCombo,
  onEditItem,
  onFilterDeals,
  canManage = true,
  className = "",
}) {
  const comboCount = items.filter((i) => i.isCombo).length;
  const offerItems = items.filter((i) => getDisplayPricing(i).activeOffer);

  return (
    <DashboardCard className={cx("flex flex-col justify-between gap-4", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
            Combos &amp; Timed Offers
          </p>
          <h2 className="mt-0.5 text-lg font-semibold text-primary">
            {comboCount} combos · {offerItems.length} active deals
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onFilterDeals}>
            View deals
          </Button>
          {canManage && (
            <Button size="sm" onClick={onCreateCombo}>
              + Combo
            </Button>
          )}
        </div>
      </div>

      {offerItems.length === 0 ? (
        <p className="rounded-xl border border-dashed border-subtle bg-card-2 px-3.5 py-3 text-xs text-secondary">
          No timed offers active right now. Edit any dish to add a limited-time
          percentage or flat discount (e.g. ₹100 → 30% OFF → Grab at ₹70).
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {offerItems.slice(0, 3).map((item) => {
            const p = getDisplayPricing(item);
            return (
              <button
                key={item.id}
                type="button"
                disabled={!canManage}
                onClick={() => canManage && onEditItem?.(item)}
                className={cx(
                  "flex items-center justify-between gap-3 rounded-xl border border-subtle bg-card-2 px-3 py-2 text-left transition-colors",
                  canManage ? "hover:bg-elevated" : "cursor-default",
                )}
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-primary">
                    {item.name}
                  </p>
                  <p className="text-[11px] text-secondary">
                    <span className="line-through">₹{p.minBase}</span>{" "}
                    <span className="font-semibold text-accent">
                      Grab at ₹{p.minFinal}
                    </span>
                  </p>
                </div>
                <StatusBadge variant="success">{p.offerTag}</StatusBadge>
              </button>
            );
          })}
        </div>
      )}
    </DashboardCard>
  );
}
