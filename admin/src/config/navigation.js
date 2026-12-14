/**
 * Single source of truth for the admin navigation.
 * The sidebar, top-bar breadcrumb, dashboard quick links, and routes in App.jsx
 * are generated from this list.
 */
export const NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      {
        to: "/",
        label: "Dashboard",
        icon: "dashboard",
        description: "Restaurant overview and quick access to every section.",
      },
      {
        to: "/inventory-dashboard",
        label: "Inventory Dashboard",
        icon: "reports",
        description: "Stock charts by day, week, month or year, and staff cash to deduct from salary.",
      },
    ],
  },
  {
    label: "Operations",
    items: [
      {
        to: "/orders",
        label: "Orders",
        icon: "orders",
        description: "Live dine-in and takeaway orders.",
      },
      {
        to: "/take-order",
        label: "Take Order",
        icon: "plus",
        description: "Create a manual dine-in order for a table.",
      },
      {
        to: "/table-status",
        label: "Table Status",
        icon: "tables",
        description: "Vacant and occupied tables with live running orders.",
      },
      {
        to: "/tables",
        label: "Tables & QR",
        icon: "tables",
        description: "Floor layout, seating capacity, and table QR codes.",
      },
      {
        to: "/menu",
        label: "Menu",
        icon: "menuBook",
        description: "Categories, items, pricing, variants, and add-ons.",
      },
      {
        to: "/inventory",
        label: "Inventory",
        icon: "inventory",
        description: "Ingredients, stock levels, and low-stock alerts.",
      },
    ],
  },
  {
    label: "Manage",
    items: [
      {
        to: "/staff",
        label: "Branches & Staff",
        icon: "users",
        description: "Branches, 1-to-1 managers, team roles, and permissions.",
      },
      {
        to: "/customers",
        label: "Customers",
        icon: "users",
        description: "Customer names, mobile numbers, and order counts.",
      },
      {
        to: "/coupons",
        label: "Coupons",
        icon: "reports",
        description: "Promo codes, discount limits, and redemption tracking.",
      },
      {
        to: "/branch-settings",
        label: "Branch Settings",
        icon: "palette",
        description: "Customize customer QR menu theme and splash screen per branch.",
      },
      {
        to: "/reports",
        label: "Reports",
        icon: "reports",
        description: "Daily sales, popular items, and revenue summaries.",
      },
    ],
  },
  {
    label: "System",
    items: [
      {
        to: "/support",
        label: "Support",
        icon: "mail",
        description: "Contact Super Admin via WhatsApp, phone, email, or live chat.",
      },
      {
        to: "/printer",
        label: "KOT Printer",
        icon: "printer",
        description: "Print kitchen order tickets automatically, on click, or not at all on this device.",
      },
      {
        to: "/settings",
        label: "Settings",
        icon: "settings",
        description: "Branch details, preferences, and account settings.",
      },
    ],
  },
];

export const NAV_ITEMS = NAV_GROUPS.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.label })),
);

/** Find the nav item for a pathname (handles "/" cleanly without matching every path). */
export function findNavItem(pathname) {
  return NAV_ITEMS.find((item) =>
    item.to === "/"
      ? pathname === "/"
      : pathname === item.to || pathname.startsWith(`${item.to}/`),
  );
}
