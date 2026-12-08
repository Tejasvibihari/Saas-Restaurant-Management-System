/**
 * Plain-language labels, defaults and templates for the inventory screens.
 * Everything a non-technical user reads lives here, so wording stays consistent.
 */

export const UNIT_OPTIONS = [
  { id: "pkt", label: "Packets / Bottles", short: "pkt", hint: "Water, cold drink, chips" },
  { id: "pcs", label: "Pieces", short: "pcs", hint: "Eggs, buns, cups" },
  { id: "kg", label: "Kilograms", short: "kg", hint: "Rice, paneer, onion" },
  { id: "g", label: "Grams", short: "g", hint: "Spices, small amounts" },
  { id: "l", label: "Litres", short: "L", hint: "Milk, oil" },
  { id: "ml", label: "Millilitres", short: "ml", hint: "Sauces, syrups" },
  { id: "box", label: "Boxes / Cartons", short: "box", hint: "Bulk cartons" },
];

export function unitLabel(unit) {
  return UNIT_OPTIONS.find((u) => u.id === unit)?.short ?? unit ?? "";
}

export const ITEM_TYPES = [
  {
    id: "ingredient",
    title: "Kitchen ingredient",
    description: "Used to cook dishes — rice, paneer, oil, onion.",
    icon: "utensils",
  },
  {
    id: "packaged",
    title: "Packed item sold as-is",
    description: "Sold directly from the packet — water bottle, cold drink, chips.",
    icon: "box",
  },
  {
    id: "supply",
    title: "Supplies",
    description: "Not food — parcel boxes, napkins, gas, cleaning items.",
    icon: "clipboard",
  },
];

/** One small emoji per category so items are recognisable at a glance. */
const CATEGORY_EMOJI = [
  [/veg|sabzi/i, "🥬"],
  [/dairy|milk/i, "🥛"],
  [/meat|poultry|chicken|fish/i, "🍗"],
  [/spice|condiment|masala/i, "🌶️"],
  [/grain|flour|rice|atta/i, "🌾"],
  [/beverage|drink/i, "🥤"],
  [/snack|packaged/i, "🍿"],
  [/packag|parcel/i, "📦"],
  [/clean|supply|supplies/i, "🧴"],
];

export function categoryEmoji(category = "") {
  for (const [rx, emoji] of CATEGORY_EMOJI) if (rx.test(category)) return emoji;
  return "🧺";
}

export const ACTIVITY_LABELS = {
  restock: { label: "Bought", variant: "success", sign: "+" },
  order_restore: { label: "Returned (order cancelled)", variant: "success", sign: "+" },
  usage: { label: "Used in kitchen", variant: "accent", sign: "−" },
  order_deduction: { label: "Sold (auto)", variant: "accent", sign: "−" },
  wastage: { label: "Wasted", variant: "error", sign: "−" },
  adjustment: { label: "Count corrected", variant: "warning", sign: "" },
  stock_count: { label: "Daily count", variant: "warning", sign: "" },
};

export const MOVE_TYPES = {
  restock: { title: "Add stock", verb: "How much did you buy?", button: "Add to stock" },
  usage: { title: "Used in kitchen", verb: "How much was used?", button: "Remove from stock" },
  wastage: { title: "Wasted / spoiled", verb: "How much was wasted?", button: "Remove from stock" },
  adjustment: { title: "Correct the count", verb: "How much is there right now?", button: "Save count" },
};

export function formatCurrency(val) {
  const n = Number(val) || 0;
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function formatQty(n) {
  const v = Number(n) || 0;
  return v.toLocaleString("en-IN", { maximumFractionDigits: 3 });
}

export function stockStatus(item) {
  if (item.isOutOfStock) return { label: "Finished", variant: "error" };
  if (item.isLowStock) return { label: "Running low", variant: "warning" };
  if (item.daysLeft !== null && item.daysLeft !== undefined && item.daysLeft <= 3) {
    return { label: "Ends soon", variant: "warning" };
  }
  return { label: "In stock", variant: "success" };
}

/** Guess unit / pack size / type from the item name so users rarely touch those fields. */
export function inferStockDefaults(name = "", category = "") {
  const n = String(name).toLowerCase();
  const c = String(category).toLowerCase();
  const size = n.match(/(\d+(?:\.\d+)?)\s*(ml|l|ltr|litre|liter)\b/);

  if (/\b(water|bisleri|coke|pepsi|sprite|fanta|thums|limca|soda|juice|cold ?drink|frooti|maaza|red ?bull|beer|lassi pack)\b/.test(n)) {
    let packSize = "500";
    let packUnit = "ml";
    if (size) {
      const unit = size[2] === "ml" ? "ml" : "l";
      packSize = size[1];
      packUnit = unit;
    }
    return { itemType: "packaged", category: "Beverages", unit: "pkt", hasPackSize: true, packSize, packUnit };
  }
  if (/\b(chips|lays|kurkure|biscuit|namkeen|chocolate|candy|ice ?cream|kulfi)\b/.test(n)) {
    return { itemType: "packaged", category: "Packaged Food & Snacks", unit: "pkt", hasPackSize: false, packSize: "1", packUnit: "" };
  }
  if (/\b(parcel|container|foil|tissue|napkin|straw|carry ?bag|spoon|plate|cup|glass)\b/.test(n)) {
    return { itemType: "supply", category: "Packaging", unit: "pcs", hasPackSize: false, packSize: "1", packUnit: "" };
  }
  if (/\b(gas|cylinder|soap|phenyl|detergent|vim|harpic|sanitizer)\b/.test(n)) {
    return { itemType: "supply", category: "Cleaning & Supplies", unit: "pcs", hasPackSize: false, packSize: "1", packUnit: "" };
  }
  if (/\b(milk|oil|vinegar|syrup|sauce|ghee)\b/.test(n)) {
    return { itemType: "ingredient", category: /milk|ghee/.test(n) ? "Dairy" : "Spices & Condiments", unit: "l", hasPackSize: false, packSize: "1", packUnit: "" };
  }
  if (/\b(paneer|cheese|butter|curd|dahi|cream)\b/.test(n)) {
    return { itemType: "ingredient", category: "Dairy", unit: "kg", hasPackSize: false, packSize: "1", packUnit: "" };
  }
  if (/\b(chicken|mutton|fish|prawn|keema)\b/.test(n)) {
    return { itemType: "ingredient", category: "Meat & Poultry", unit: "kg", hasPackSize: false, packSize: "1", packUnit: "" };
  }
  if (/\b(rice|flour|atta|maida|besan|sooji|dal|sugar|salt|poha)\b/.test(n)) {
    return { itemType: "ingredient", category: "Grains & Flour", unit: "kg", hasPackSize: false, packSize: "1", packUnit: "" };
  }
  if (/\b(tomato|potato|onion|aloo|pyaz|garlic|ginger|capsicum|cabbage|carrot|peas|chilli|coriander|lemon)\b/.test(n)) {
    return { itemType: "ingredient", category: "Vegetables", unit: "kg", hasPackSize: false, packSize: "1", packUnit: "" };
  }
  if (/\b(masala|haldi|turmeric|jeera|cumin|garam|pepper|mirch)\b/.test(n)) {
    return { itemType: "ingredient", category: "Spices & Condiments", unit: "g", hasPackSize: false, packSize: "1", packUnit: "" };
  }
  if (/\b(egg|bun|bread|pav|roti|momos sheet)\b/.test(n)) {
    return { itemType: "ingredient", category: "Other", unit: "pcs", hasPackSize: false, packSize: "1", packUnit: "" };
  }

  if (c.includes("beverage") || c.includes("drink")) {
    return { itemType: "packaged", unit: "pkt", hasPackSize: true, packSize: "500", packUnit: "ml" };
  }
  if (c.includes("packag") || c.includes("clean")) {
    return { itemType: "supply", unit: "pcs", hasPackSize: false, packSize: "1", packUnit: "" };
  }
  if (c.includes("dairy")) return { itemType: "ingredient", unit: "l", hasPackSize: false, packSize: "1", packUnit: "" };
  if (c.includes("vegetable") || c.includes("meat") || c.includes("grain")) {
    return { itemType: "ingredient", unit: "kg", hasPackSize: false, packSize: "1", packUnit: "" };
  }
  return null;
}

/** Ready-made items for "Quick add" so a new restaurant can start in one tap. */
export const QUICK_ADD_TEMPLATES = [
  {
    group: "Drinks (packed)",
    items: [
      { name: "Water Bottle 500ml", itemType: "packaged", category: "Beverages", unit: "pkt", packSize: 500, packUnit: "ml", minStock: 24 },
      { name: "Water Bottle 1L", itemType: "packaged", category: "Beverages", unit: "pkt", packSize: 1, packUnit: "l", minStock: 24 },
      { name: "Cold Drink 250ml", itemType: "packaged", category: "Beverages", unit: "pkt", packSize: 250, packUnit: "ml", minStock: 24 },
      { name: "Cold Drink 750ml", itemType: "packaged", category: "Beverages", unit: "pkt", packSize: 750, packUnit: "ml", minStock: 12 },
      { name: "Juice Pack 200ml", itemType: "packaged", category: "Beverages", unit: "pkt", packSize: 200, packUnit: "ml", minStock: 12 },
    ],
  },
  {
    group: "Dairy",
    items: [
      { name: "Milk", itemType: "ingredient", category: "Dairy", unit: "l", minStock: 5 },
      { name: "Paneer", itemType: "ingredient", category: "Dairy", unit: "kg", minStock: 2 },
      { name: "Butter", itemType: "ingredient", category: "Dairy", unit: "kg", minStock: 1 },
      { name: "Curd", itemType: "ingredient", category: "Dairy", unit: "kg", minStock: 2 },
      { name: "Cheese", itemType: "ingredient", category: "Dairy", unit: "kg", minStock: 1 },
    ],
  },
  {
    group: "Grains & flour",
    items: [
      { name: "Basmati Rice", itemType: "ingredient", category: "Grains & Flour", unit: "kg", minStock: 10 },
      { name: "Atta", itemType: "ingredient", category: "Grains & Flour", unit: "kg", minStock: 10 },
      { name: "Maida", itemType: "ingredient", category: "Grains & Flour", unit: "kg", minStock: 5 },
      { name: "Sugar", itemType: "ingredient", category: "Grains & Flour", unit: "kg", minStock: 5 },
      { name: "Toor Dal", itemType: "ingredient", category: "Grains & Flour", unit: "kg", minStock: 5 },
    ],
  },
  {
    group: "Vegetables",
    items: [
      { name: "Onion", itemType: "ingredient", category: "Vegetables", unit: "kg", minStock: 10 },
      { name: "Tomato", itemType: "ingredient", category: "Vegetables", unit: "kg", minStock: 5 },
      { name: "Potato", itemType: "ingredient", category: "Vegetables", unit: "kg", minStock: 10 },
      { name: "Green Chilli", itemType: "ingredient", category: "Vegetables", unit: "kg", minStock: 1 },
      { name: "Ginger Garlic Paste", itemType: "ingredient", category: "Vegetables", unit: "kg", minStock: 1 },
    ],
  },
  {
    group: "Meat & eggs",
    items: [
      { name: "Chicken", itemType: "ingredient", category: "Meat & Poultry", unit: "kg", minStock: 5 },
      { name: "Mutton", itemType: "ingredient", category: "Meat & Poultry", unit: "kg", minStock: 2 },
      { name: "Eggs", itemType: "ingredient", category: "Meat & Poultry", unit: "pcs", minStock: 30 },
    ],
  },
  {
    group: "Oil & spices",
    items: [
      { name: "Cooking Oil", itemType: "ingredient", category: "Spices & Condiments", unit: "l", minStock: 5 },
      { name: "Salt", itemType: "ingredient", category: "Spices & Condiments", unit: "kg", minStock: 2 },
      { name: "Red Chilli Powder", itemType: "ingredient", category: "Spices & Condiments", unit: "kg", minStock: 1 },
      { name: "Turmeric Powder", itemType: "ingredient", category: "Spices & Condiments", unit: "kg", minStock: 1 },
      { name: "Garam Masala", itemType: "ingredient", category: "Spices & Condiments", unit: "kg", minStock: 0.5 },
    ],
  },
  {
    group: "Parcel & supplies",
    items: [
      { name: "Parcel Container", itemType: "supply", category: "Packaging", unit: "pcs", minStock: 50 },
      { name: "Carry Bag", itemType: "supply", category: "Packaging", unit: "pcs", minStock: 50 },
      { name: "Tissue Paper", itemType: "supply", category: "Packaging", unit: "pkt", minStock: 5 },
      { name: "LPG Cylinder", itemType: "supply", category: "Cleaning & Supplies", unit: "pcs", minStock: 1 },
    ],
  },
];
