export function isOfferActive(discount, now = new Date()) {
  if (!discount?.enabled || !(Number(discount.value) > 0)) return false;
  if (discount.startsAt && new Date(discount.startsAt) > now) return false;
  if (discount.endsAt && new Date(discount.endsAt) < now) return false;
  return true;
}

export function applyOfferPrice(basePrice, discount) {
  const price = Number(basePrice) || 0;
  if (!isOfferActive(discount)) return price;
  if (discount.type === "percentage") {
    return Math.max(0, Math.round(price * (1 - Number(discount.value) / 100)));
  }
  return Math.max(0, Math.round(price - Number(discount.value)));
}

export function getDishPricing(item) {
  const variants = Array.isArray(item?.variants) ? item.variants : [];
  const defaultVariant =
    variants.find((v) => v.isDefault) ?? variants[0] ?? null;

  const basePrice = defaultVariant
    ? Number(defaultVariant.price) || 0
    : Number(item?.price) || 0;

  const activeOffer = isOfferActive(item?.discount);
  const finalPrice = applyOfferPrice(basePrice, item?.discount);

  const offerBadge = activeOffer
    ? item.discount.label ||
      (item.discount.type === "percentage"
        ? `${item.discount.value}% OFF`
        : `₹${item.discount.value} OFF`)
    : null;

  return {
    basePrice,
    finalPrice,
    activeOffer,
    offerBadge,
    hasVariants: variants.length > 0,
  };
}
