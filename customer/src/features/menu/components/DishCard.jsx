import Button from "../../../components/ui/Button";
import Card from "../../../components/ui/Card";
import Icon from "../../../components/ui/Icon";
import StatusBadge from "../../../components/ui/StatusBadge";
import { resolveMediaUrl } from "../../../lib/apiClient";
import { getDishPricing } from "../menuPricing";

const FOOD_DOT = {
  veg: { border: "border-emerald-600", dot: "bg-emerald-600" },
  non_veg: { border: "border-red-600", dot: "bg-red-600" },
  egg: { border: "border-amber-500", dot: "bg-amber-500" },
};

export default function DishCard({
  item,
  orderingEnabled = true,
  cartQty = 0,
  onReadMore,
  onQuickAdd,
  onIncrement,
  onDecrement,
}) {
  const pricing = getDishPricing(item);
  const food = FOOD_DOT[item.foodType] ?? FOOD_DOT.veg;
  const unavailable = item.isAvailable === false;
  const needsCustomization =
    (item.variants?.length ?? 0) > 1 ||
    (item.customizationGroups?.length ?? 0) > 0;

  return (
    <Card
      className={`flex gap-4 p-4 transition-opacity ${
        unavailable ? "opacity-65" : ""
      }`}
    >
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`flex size-4 shrink-0 items-center justify-center rounded-sm border ${food.border}`}
            >
              <span className={`size-2 rounded-full ${food.dot}`} />
            </span>

            {item.isCombo && (
              <StatusBadge tone="secondary" className="px-2 py-0.5 text-[10px]">
                Combo
              </StatusBadge>
            )}

            {pricing.offerBadge && (
              <StatusBadge tone="primary" className="px-2 py-0.5 text-[10px]">
                {pricing.offerBadge}
              </StatusBadge>
            )}

            {unavailable && (
              <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-semibold text-red-600">
                Out of Stock
              </span>
            )}
          </div>

          <h3 className="mt-1.5 text-base font-bold leading-snug">
            {item.name}
          </h3>

          <div className="mt-1 flex items-baseline gap-2">
            <span
              className="text-sm font-extrabold"
              style={{ color: "var(--cust-primary)" }}
            >
              ₹{pricing.finalPrice}
            </span>
            {pricing.activeOffer && pricing.basePrice > pricing.finalPrice && (
              <span className="text-xs line-through opacity-55">
                ₹{pricing.basePrice}
              </span>
            )}
            {pricing.hasVariants && (
              <span className="text-[11px] opacity-65">onwards</span>
            )}
          </div>

          {item.description && (
            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed opacity-75">
              {item.description}
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => onReadMore(item)}
            className="text-xs font-bold underline-offset-4 hover:underline"
            style={{ color: "var(--cust-primary)" }}
          >
            Read more
          </button>
          <span className="inline-flex items-center gap-1 text-[11px] opacity-60">
            <Icon name="clock" className="size-3" />
            {item.prepTimeMinutes || 15}m
          </span>
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-center gap-2">
        {item.imageUrl ? (
          <img
            src={resolveMediaUrl(item.imageUrl)}
            alt={item.name}
            loading="lazy"
            className="size-24 rounded-2xl object-cover sm:size-26"
          />
        ) : (
          <div className="flex size-24 items-center justify-center rounded-2xl border border-black/10 bg-black/[0.03] opacity-40 sm:size-26">
            <Icon name="utensils" className="size-7" />
          </div>
        )}

        {orderingEnabled && !unavailable && (
          cartQty > 0 ? (
            <div
              style={{ backgroundColor: "var(--cust-primary)", color: "#ffffff" }}
              className="flex h-8 w-full items-center justify-between rounded-full px-1.5 text-xs font-bold shadow-sm"
            >
              <button
                type="button"
                aria-label={`Decrease quantity of ${item.name}`}
                onClick={() => onDecrement?.(item)}
                className="flex size-6 items-center justify-center rounded-full hover:bg-white/15"
              >
                −
              </button>
              <span className="px-1 text-center">{cartQty}</span>
              <button
                type="button"
                aria-label={`Increase quantity of ${item.name}`}
                onClick={() =>
                  needsCustomization ? onReadMore(item) : onIncrement?.(item)
                }
                className="flex size-6 items-center justify-center rounded-full hover:bg-white/15"
              >
                +
              </button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="primary"
              className="h-8 w-full px-3 text-xs"
              onClick={() =>
                needsCustomization ? onReadMore(item) : onQuickAdd?.(item)
              }
            >
              {needsCustomization ? "Customize" : "+ Add"}
            </Button>
          )
        )}
      </div>
    </Card>
  );
}
