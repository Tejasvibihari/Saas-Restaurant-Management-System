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
    ],
  },
  {
    label: "Operations",
    items: [
      {
        to: "/orders",
        label: "Orders",
        icon: "orders",
        description: "Live dine-in, takeaway, and delivery orders.",
      },
      {
        to: "/tables",
        label: "Tables",
        icon: "tables",
        description: "Floor layout, seating capacity, and table status.",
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
        to: "/branch-theme",
        label: "Branch Theme",
        icon: "palette",
        description: "Customize customer QR menu color palettes per branch or with AI.",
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
