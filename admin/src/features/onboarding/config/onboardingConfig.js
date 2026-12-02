/**
 * Static configuration for the onboarding flow: steps, business types,
 * cuisines, theme presets and menu setup options.
 * Keep step keys in sync with ONBOARDING_STEPS in server/src/models/admin/admin.model.js.
 */

/** Steps shown in the progress rail, in order. */
export const STEPS = [
  { key: "account", label: "Account", hint: "Owner login" },
  { key: "restaurant", label: "Identity", hint: "Name & cuisine" },
  { key: "branch", label: "Branch", hint: "First location" },
  { key: "manager", label: "Manager", hint: "Who runs it" },
  { key: "menu", label: "Menu", hint: "Quick start" },
  { key: "theme", label: "Theme", hint: "Look & feel" },
  { key: "completed", label: "Finish", hint: "All set" },
];

export const STEP_KEYS = STEPS.map((s) => s.key);

export const BUSINESS_TYPES = [
  {
    value: "restaurant",
    label: "Restaurant",
    icon: "utensils",
    noun: "restaurant",
    example: "Bihari Dhaba",
    description: "Dine-in, takeaway or delivery",
  },
  {
    value: "cafe",
    label: "Café",
    icon: "coffee",
    noun: "café",
    example: "Chai & Chill",
    description: "Coffee, tea, snacks & bakes",
  },
  {
    value: "bakery",
    label: "Bakery",
    icon: "cake",
    noun: "bakery",
    example: "Golden Crumb",
    description: "Breads, cakes & pastries",
  },
  {
    value: "cloud_kitchen",
    label: "Cloud kitchen",
    icon: "orders",
    noun: "kitchen",
    example: "Spice Box Kitchen",
    description: "Delivery-only, no dining area",
  },
];

export const getBusinessType = (value) =>
  BUSINESS_TYPES.find((t) => t.value === value) ?? BUSINESS_TYPES[0];

const RESTAURANT_CUISINES = [
  "North Indian",
  "South Indian",
  "Chinese",
  "Italian",
  "Multi-cuisine",
  "Mughlai",
  "Bihari / Regional",
  "Street food",
  "Fast food",
  "Continental",
  "Other",
];

const CAFE_CUISINES = [
  "Coffee & Tea",
  "Breakfast & Brunch",
  "Snacks & Sandwiches",
  "Desserts & Bakes",
  "Multi-cuisine",
  "Other",
];

const BAKERY_CUISINES = [
  "Breads & Pastries",
  "Cakes & Desserts",
  "Eggless bakes",
  "Multi-cuisine",
  "Other",
];

export const CUISINES_BY_TYPE = {
  restaurant: RESTAURANT_CUISINES,
  cafe: CAFE_CUISINES,
  bakery: BAKERY_CUISINES,
  cloud_kitchen: RESTAURANT_CUISINES,
};

export const COUNTRIES = [
  "India",
  "Nepal",
  "Bangladesh",
  "Sri Lanka",
  "United Arab Emirates",
  "Singapore",
  "United Kingdom",
  "United States",
  "Canada",
  "Australia",
];

/** Matches `appearance.cuisineTheme` enum in adminSetting.model.js. */
export const THEME_PRESETS = [
  { value: "north_indian", label: "North Indian", note: "Warm saffron & spice", accent: "#f0a43a" },
  { value: "south_indian", label: "South Indian", note: "Banana-leaf teal", accent: "#2fb8a7" },
  { value: "chinese", label: "Chinese", note: "Lantern red", accent: "#ef4f5a" },
  { value: "italian", label: "Italian", note: "Fresh basil green", accent: "#9acd4f" },
  { value: "multi_cuisine", label: "Multi-cuisine", note: "Balanced sky blue", accent: "#8ab4ff" },
  { value: "custom", label: "Custom", note: "Pick your own color", accent: "#a78bfa" },
];

export const CUSTOM_COLOR_PRESETS = [
  "#8ab4ff",
  "#39d98a",
  "#f5b942",
  "#ff5d65",
  "#a78bfa",
  "#f472b6",
];

/** Cuisine text (step 2) -> suggested theme (step 7). Anything else -> custom. */
export function suggestTheme(cuisine) {
  const c = String(cuisine ?? "").toLowerCase();
  if (c.includes("south indian")) return "south_indian";
  if (c.includes("north indian") || c.includes("mughlai") || c.includes("bihari"))
    return "north_indian";
  if (c.includes("chinese")) return "chinese";
  if (c.includes("italian")) return "italian";
  if (c.includes("multi")) return "multi_cuisine";
  return "custom";
}

/** Values match `onboarding.menuSetupChoice` enum on the server. */
export const MENU_CHOICES = [
  {
    value: "manual_items",
    label: "Add menu items manually",
    description: "Jump straight in with a few dishes or drinks.",
    icon: "plus",
  },
  {
    value: "categories_and_items",
    label: "Create categories and add items",
    description: "Group your menu first — Starters, Mains, Beverages…",
    icon: "menuBook",
  },
  {
    value: "skipped",
    label: "Skip for now",
    description: "You can build the full menu later from the dashboard.",
    icon: "arrowRight",
  },
];
