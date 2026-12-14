export function isOfferActive(discount, now = new Date()) {
  if (!discount?.enabled || !(Number(discount.value) > 0)) return false;
  if (discount.startsAt && now < new Date(discount.startsAt)) return false;
  if (discount.endsAt && now > new Date(discount.endsAt)) return false;
  return true;
}

export function applyDiscount(price, discount, now = new Date()) {
  const num = Math.max(0, Number(price) || 0);
  if (!isOfferActive(discount, now)) return num;

  if (discount.type === "flat") {
    return Math.max(0, Math.round((num - Number(discount.value)) * 100) / 100);
  }
  const pct = Math.min(100, Math.max(0, Number(discount.value) || 0));
  return Math.max(0, Math.round(num * (1 - pct / 100) * 100) / 100);
}

export function formatDiscountTag(discount) {
  if (!discount?.enabled || !(Number(discount.value) > 0)) return "";
  if (discount.label?.trim()) return discount.label.trim();
  return discount.type === "flat"
    ? `₹${discount.value} OFF`
    : `${discount.value}% OFF`;
}

export function getDisplayPricing(item) {
  const variants = Array.isArray(item?.variants) ? item.variants : [];
  const prices =
    variants.length > 0
      ? variants.map((v) => Number(v.price) || 0)
      : [Number(item?.price) || 0];

  const minBase = Math.min(...prices);
  const maxBase = Math.max(...prices);
  const activeOffer = isOfferActive(item?.discount);

  const minFinal = applyDiscount(minBase, item?.discount);
  const maxFinal = applyDiscount(maxBase, item?.discount);

  return {
    hasRange: variants.length > 1 && minBase !== maxBase,
    minBase,
    maxBase,
    minFinal,
    maxFinal,
    activeOffer,
    offerTag: formatDiscountTag(item?.discount),
  };
}
