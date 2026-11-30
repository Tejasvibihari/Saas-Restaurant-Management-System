/**
 * Mirrors the Feature model on the server
 * (server/src/models/superAdmin/features.model.js). Keep both in sync.
 */
export const ENDPOINT = "/api/v1/super-admin/features";

export const CATEGORIES = [
  { value: "service", label: "Service" },
  { value: "branch", label: "Branches" },
  { value: "menu", label: "Menu" },
  { value: "orders", label: "Orders" },
  { value: "payments", label: "Payments" },
  { value: "staff", label: "Staff" },
  { value: "inventory", label: "Inventory" },
  { value: "customers", label: "Customers" },
  { value: "marketing", label: "Marketing" },
  { value: "reports", label: "Reports" },
  { value: "integrations", label: "Integrations" },
  { value: "branding", label: "Branding" },
  { value: "support", label: "Support" },
  { value: "other", label: "Other" },
];

export const VALUE_TYPES = [
  { value: "boolean", label: "On / off" },
  { value: "limit", label: "Number limit" },
];

export const KEY_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;

export const LIMITS = { name: 100, description: 500, unit: 30, sortOrder: 1_000_000 };

const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label]));
const CATEGORY_ORDER = Object.fromEntries(CATEGORIES.map((c, i) => [c.value, i]));

export const categoryLabel = (value) => CATEGORY_LABELS[value] ?? value;

/** Same order the catalog is shown in: category, then sortOrder, then name. */
export function compareFeatures(a, b) {
  return (
    (CATEGORY_ORDER[a.category] ?? 99) - (CATEGORY_ORDER[b.category] ?? 99) ||
    (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
    a.name.localeCompare(b.name)
  );
}
