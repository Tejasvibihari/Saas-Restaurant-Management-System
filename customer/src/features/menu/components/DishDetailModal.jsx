import Icon from "../../../components/ui/Icon";
import Modal from "../../../components/ui/Modal";
import StatusBadge from "../../../components/ui/StatusBadge";
import { getDishPricing } from "../menuPricing";

const FOOD_DOT = {
  veg: { border: "border-emerald-600", dot: "bg-emerald-600", label: "Veg" },
  non_veg: { border: "border-red-600", dot: "bg-red-600", label: "Non-Veg" },
  egg: { border: "border-amber-500", dot: "bg-amber-500", label: "Egg" },
};

export default function DishDetailModal({ item, onClose }) {
  if (!item) return null;

  const pricing = getDishPricing(item);
  const food = FOOD_DOT[item.foodType] ?? FOOD_DOT.veg;

  return (
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      title={item.name}
      description={item.category || "Dish details"}
      size="md"
    >
      <div className="flex flex-col gap-4">
        {item.imageUrl && (
          <img
            src={item.imageUrl}
            alt={item.name}
            className="h-52 w-full rounded-2xl object-cover"
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`flex size-4 items-center justify-center rounded-sm border ${food.border}`}
            >
              <span className={`size-2 rounded-full ${food.dot}`} />
            </span>
            <span className="text-xs font-semibold">{food.label}</span>
            {item.isCombo && <StatusBadge tone="secondary">Combo Deal</StatusBadge>}
            {pricing.offerBadge && (
              <StatusBadge tone="primary">{pricing.offerBadge}</StatusBadge>
            )}
          </div>

          <span className="inline-flex items-center gap-1 text-xs opacity-75">
            <Icon name="clock" className="size-3.5" />
            {item.prepTimeMinutes || 15} mins
          </span>
        </div>

        <div className="flex items-baseline gap-2">
          <span
            className="text-2xl font-extrabold"
            style={{ color: "var(--cust-primary)" }}
          >
            ₹{pricing.finalPrice}
          </span>
          {pricing.activeOffer && pricing.basePrice > pricing.finalPrice && (
            <span className="text-sm line-through opacity-55">
              ₹{pricing.basePrice}
            </span>
          )}
          {!item.isAvailable && (
            <span className="ml-auto rounded-full bg-red-500/15 px-3 py-1 text-xs font-semibold text-red-600">
              Currently Out of Stock
            </span>
          )}
        </div>

        {item.description && (
          <p className="whitespace-pre-line text-sm leading-relaxed opacity-85">
            {item.description}
          </p>
        )}

        {Array.isArray(item.variants) && item.variants.length > 0 && (
          <div className="rounded-2xl border border-black/10 p-3.5">
            <p className="text-xs font-bold uppercase tracking-wider opacity-70">
              Available Sizes / Variants
            </p>
            <div className="mt-2 flex flex-col gap-1.5">
              {item.variants.map((v) => (
                <div
                  key={v.name}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="font-medium">
                    {v.name}
                    {v.isAvailable === false ? " (Unavailable)" : ""}
                  </span>
                  <span className="font-bold">₹{v.price}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {item.isCombo &&
          Array.isArray(item.comboItems) &&
          item.comboItems.length > 0 && (
            <div className="rounded-2xl border border-black/10 p-3.5">
              <p className="text-xs font-bold uppercase tracking-wider opacity-70">
                Includes in this Combo
              </p>
              <ul className="mt-2 space-y-1 text-xs">
                {item.comboItems.map((c, idx) => (
                  <li key={`${c.name}-${idx}`}>
                    • {c.quantity || 1}x {c.name}
                    {c.variantName ? ` (${c.variantName})` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}

        {Array.isArray(item.customizationGroups) &&
          item.customizationGroups.length > 0 && (
            <div className="rounded-2xl border border-black/10 p-3.5">
              <p className="text-xs font-bold uppercase tracking-wider opacity-70">
                Customizations
              </p>
              <div className="mt-2 space-y-2">
                {item.customizationGroups.map((group) => (
                  <div key={group.name} className="text-xs">
                    <p className="font-semibold">
                      {group.name}{" "}
                      <span className="font-normal opacity-65">
                        ({group.required ? "Required" : "Optional"})
                      </span>
                    </p>
                    <p className="opacity-75">
                      {(group.options ?? [])
                        .map((o) =>
                          o.price > 0 ? `${o.name} (+₹${o.price})` : o.name,
                        )
                        .join(", ")}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
      </div>
    </Modal>
  );
}
