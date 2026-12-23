import { memo } from "react";
import Icon from "../../../components/ui/Icon";
import { resolveMediaUrl } from "../../../lib/apiClient";
import { getDishPricing } from "../menuPricing";
import FoodMark from "./FoodMark";

/**
 * One dish in the menu list: photo on the left, name and price in the middle,
 * an outlined ADD button on the right ("customisable" under it when the dish
 * has sizes or add-ons). Tapping the photo or name opens the dish details.
 * Memoised: adding one dish to the cart only redraws that dish.
 */
function DishCard({
  item,
  orderingEnabled = true,
  cartQty = 0,
  onReadMore,
  onQuickAdd,
  onIncrement,
  onDecrement,
}) {
  const pricing = getDishPricing(item);
  const unavailable = item.isAvailable === false;
  const needsCustomization =
    (item.variants?.length ?? 0) > 1 ||
    (item.customizationGroups?.length ?? 0) > 0;
  const add = () => (needsCustomization ? onReadMore(item) : onQuickAdd?.(item));

  return (
    <article
      className={`flex items-start gap-3.5 border-b border-black/[0.07] py-4 last:border-b-0 ${
        unavailable ? "opacity-60" : ""
      }`}
    >
      <button
        type="button"
        onClick={() => onReadMore(item)}
        aria-label={`View ${item.name}`}
        className="relative size-[88px] shrink-0 overflow-hidden rounded-2xl bg-black/[0.04]"
      >
        {item.imageUrl ? (
          <img
            src={resolveMediaUrl(item.imageUrl)}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        ) : (
          <span className="flex size-full items-center justify-center opacity-35">
            <Icon name="utensils" className="size-7" />
          </span>
        )}
        <span className="absolute left-1.5 top-1.5">
          <FoodMark type={item.foodType} />
        </span>
      </button>

      <div className="min-w-0 flex-1">
        <button type="button" onClick={() => onReadMore(item)} className="block text-left">
          <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug">{item.name}</h3>
        </button>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-sm font-semibold">₹{pricing.finalPrice}</span>
          {pricing.activeOffer && pricing.basePrice > pricing.finalPrice && (
            <span className="text-xs line-through opacity-50">₹{pricing.basePrice}</span>
          )}
          {pricing.hasVariants && <span className="text-[11px] opacity-60">onwards</span>}
        </div>
        {(pricing.offerBadge || item.isCombo) && (
          <p className="mt-1 text-[11px] font-semibold" style={{ color: "var(--cust-primary)" }}>
            {[item.isCombo ? "Combo" : "", pricing.offerBadge || ""].filter(Boolean).join(" · ")}
          </p>
        )}
        {item.description && (
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed opacity-60">
            {item.description}
          </p>
        )}
        {unavailable && (
          <p className="mt-1 text-[11px] font-semibold text-red-600">Out of stock</p>
        )}
      </div>

      {orderingEnabled && !unavailable && (
        <div className="flex w-[96px] shrink-0 flex-col items-center gap-1 pt-0.5">
          {cartQty > 0 ? (
            <div
              className="flex h-9 w-full items-center justify-between rounded-lg text-sm font-bold text-white shadow-sm"
              style={{ backgroundColor: "var(--cust-primary)" }}
            >
              <button
                type="button"
                aria-label={`Remove one ${item.name}`}
                onClick={() => onDecrement?.(item)}
                className="flex h-full w-8 items-center justify-center rounded-l-lg text-lg active:bg-black/10"
              >
                −
              </button>
              <span aria-live="polite">{cartQty}</span>
              <button
                type="button"
                aria-label={`Add one more ${item.name}`}
                onClick={() => (needsCustomization ? onReadMore(item) : onIncrement?.(item))}
                className="flex h-full w-8 items-center justify-center rounded-r-lg text-lg active:bg-black/10"
              >
                +
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={add}
              aria-label={`Add ${item.name}`}
              className="relative h-9 w-full rounded-lg border text-sm font-bold uppercase tracking-wide shadow-sm transition-transform active:scale-[0.96]"
              style={{
                borderColor: "var(--cust-primary)",
                color: "var(--cust-primary)",
                backgroundColor: "var(--cust-surface)",
              }}
            >
              Add
              <span className="absolute right-1.5 top-0.5 text-xs leading-none">+</span>
            </button>
          )}
          {needsCustomization && (
            <span className="text-[10px] opacity-55">customisable</span>
          )}
        </div>
      )}
    </article>
  );
}

export default memo(DishCard);
