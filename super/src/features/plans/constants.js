/**
 * Mirrors the Plan model on the server
 * (server/src/models/superAdmin/plans.model.js). Keep both in sync.
 */
export const ENDPOINT = "/api/v1/super-admin/plans";

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const LIMITS = {
  name: 100,
  slug: 100,
  description: 500,
  trialDays: 365,
  sortOrder: 1_000_000,
  maxPrice: 1_000_000_000,
};

export const CURRENCIES = [
  { value: "INR", label: "INR — Indian Rupee" },
  { value: "USD", label: "USD — US Dollar" },
  { value: "EUR", label: "EUR — Euro" },
  { value: "GBP", label: "GBP — British Pound" },
  { value: "AED", label: "AED — UAE Dirham" },
  { value: "SGD", label: "SGD — Singapore Dollar" },
  { value: "AUD", label: "AUD — Australian Dollar" },
  { value: "CAD", label: "CAD — Canadian Dollar" },
];

/** Server order: sortOrder ascending, monthly price ascending, name ascending. */
export function comparePlans(a, b) {
  return (
    (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
    (a.pricing?.monthly ?? 0) - (b.pricing?.monthly ?? 0) ||
    a.name.localeCompare(b.name)
  );
}

export function formatMoney(amount, currency = "INR") {
  const value = Number(amount ?? 0);
  if (!Number.isFinite(value) || value === 0) return "Free";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: value % 1 === 0 ? 0 : 2,
    }).format(value);
  } catch {
    return `${currency || "INR"} ${value}`;
  }
}

export function formatLimit(limit, unit) {
  if (limit === null || limit === undefined) return "Unlimited";
  return unit ? `${limit} ${unit}` : String(limit);
}
