import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import StatusBadge from "../../../components/ui/StatusBadge";
import { resolveMediaUrl } from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import { getDisplayPricing } from "../menuPricing";

const FOOD_TYPE_META = {
  veg: { label: "Veg", dot: "bg-success" },
  non_veg: { label: "Non-Veg", dot: "bg-error" },
  egg: { label: "Egg", dot: "bg-warning" },
  vegan: { label: "Vegan", dot: "bg-accent" },
};

export default function MenuItemCard({
  item,
  busy = false,
  selectable = false,
  selected = false,
  onToggleSelect,
  onEdit,
  onDelete,
  onToggleAvailable,
}) {
  const pricing = getDisplayPricing(item);
  const foodMeta = FOOD_TYPE_META[item.foodType] ?? FOOD_TYPE_META.veg;
  const variants = Array.isArray(item.variants) ? item.variants : [];
  const groups = Array.isArray(item.customizationGroups)
    ? item.customizationGroups
    : [];

  return (
    <DashboardCard
      padding="none"
      className={cx(
        "flex flex-col overflow-hidden transition-all",
        !item.isAvailable && "opacity-70",
        selected && "ring-2 ring-accent border-accent/60",
      )}
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-card-2">
        {item.imageUrl ? (
          <img
            src={resolveMediaUrl(item.imageUrl)}
            alt={item.name}
            className="size-full object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-xs font-medium text-secondary">
            No dish photo
          </div>
        )}

        {selectable && (
          <label className="absolute right-3 top-3 flex size-7 cursor-pointer items-center justify-center rounded-lg border border-subtle bg-app/85 backdrop-blur-md">
            <input
              type="checkbox"
              checked={selected}
              aria-label={`Select ${item.name}`}
              onChange={() => onToggleSelect?.(item.id)}
              className="size-4 accent-accent"
            />
          </label>
        )}

        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-app/80 px-2.5 py-1 text-[11px] font-semibold text-primary backdrop-blur-md">
            <span className={cx("size-2 rounded-full", foodMeta.dot)} />
            {foodMeta.label}
          </span>
          {item.isCombo && <StatusBadge variant="accent">Combo Deal</StatusBadge>}
          {pricing.activeOffer && (
            <StatusBadge variant="success">{pricing.offerTag}</StatusBadge>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {item.category && (
              <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                {item.category}
              </p>
            )}
            <h3 className="truncate text-base font-semibold text-primary">
              {item.name}
            </h3>
          </div>

          <div className="shrink-0 text-right">
            {pricing.activeOffer ? (
              <div>
                <p className="text-xs text-secondary line-through">
                  ₹{pricing.minBase}
                  {pricing.hasRange ? `–₹${pricing.maxBase}` : ""}
                </p>
                <p className="text-sm font-bold text-accent">
                  ₹{pricing.minFinal}
                  {pricing.hasRange ? `–₹${pricing.maxFinal}` : ""}
                </p>
              </div>
            ) : (
              <p className="text-sm font-bold text-primary">
                ₹{pricing.minBase}
                {pricing.hasRange ? ` – ₹${pricing.maxBase}` : ""}
              </p>
            )}
          </div>
        </div>

        {item.description && (
          <p className="line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-secondary">
            {item.description}
          </p>
        )}

        {(variants.length > 0 || groups.length > 0 || item.isCombo) && (
          <div className="flex flex-wrap gap-1.5">
            {variants.map((v) => (
              <StatusBadge key={v.name} variant="neutral">
                {v.name} · ₹{v.price}
              </StatusBadge>
            ))}
            {groups.length > 0 && (
              <StatusBadge variant="accent">
                {groups.length} custom {groups.length === 1 ? "group" : "groups"}
              </StatusBadge>
            )}
            {item.isCombo && item.comboItems?.length > 0 && (
              <StatusBadge variant="neutral">
                {item.comboItems.length} bundled items
              </StatusBadge>
            )}
          </div>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-3">
          {onToggleAvailable ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onToggleAvailable(item)}
              className={cx(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                item.isAvailable
                  ? "border-success/30 bg-success/10 text-success"
                  : "border-subtle bg-card-2 text-secondary",
              )}
            >
              <span
                className={cx(
                  "size-1.5 rounded-full",
                  item.isAvailable ? "bg-success" : "bg-secondary",
                )}
              />
              {item.isAvailable ? "In stock" : item.autoDisabledByInventory ? "Out of stock (auto)" : "Unavailable"}
            </button>
          ) : (
            <span
              className={cx(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                item.isAvailable
                  ? "border-success/30 bg-success/10 text-success"
                  : "border-subtle bg-card-2 text-secondary",
              )}
            >
              <span
                className={cx(
                  "size-1.5 rounded-full",
                  item.isAvailable ? "bg-success" : "bg-secondary",
                )}
              />
              {item.isAvailable ? "In stock" : item.autoDisabledByInventory ? "Out of stock (auto)" : "Unavailable"}
            </span>
          )}

          {(onEdit || onDelete) && (
            <div className="flex items-center gap-1.5">
              {onEdit && (
                <Button variant="secondary" size="sm" onClick={() => onEdit(item)}>
                  Edit
                </Button>
              )}
              {onDelete && (
                <Button
                  variant="danger"
                  size="sm"
                  loading={busy}
                  onClick={() => onDelete(item)}
                >
                  Delete
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </DashboardCard>
  );
}
