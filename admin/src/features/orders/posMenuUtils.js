export function getOfferPrice(price, discount) {
  if (!discount?.enabled || !discount.value) return price;
  const now = Date.now();
  if (discount.startsAt && now < new Date(discount.startsAt).getTime()) return price;
  if (discount.endsAt && now > new Date(discount.endsAt).getTime()) return price;
  if (discount.type === "percentage") {
    return Math.max(0, Math.round(price * (1 - discount.value / 100)));
  }
  return Math.max(0, price - discount.value);
}

export function getDisplayPrice(item) {
  const variants = Array.isArray(item.variants) ? item.variants : [];
  const base =
    variants.length > 0
      ? (variants.find((v) => v.isDefault) ?? variants[0]).price
      : item.price ?? 0;
  return getOfferPrice(base, item.discount);
}

export function formatCurrency(val) {
  const n = Number(val) || 0;
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}
