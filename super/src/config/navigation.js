/**
 * Single source of truth for the admin navigation.
 * The sidebar, the top-bar breadcrumb, the dashboard quick links and the
 * routes in App.jsx are all generated from this list.
 *
 * To add a page: add an item here (icon names live in components/ui/Icon.jsx),
 * then (optionally) map its path to a real page component in App.jsx.
 */
export const NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      {
        to: "/dashboard",
        label: "Dashboard",
        icon: "dashboard",
        description: "Platform health and quick access to every section.",
      },
      {
        to: "/qr-analytics",
        label: "QR analytics",
        icon: "qr",
        description: "QR code scans and what customers do on the menu.",
      },
    ],
  },
  {
    label: "Platform",
    items: [
      {
        to: "/restaurants",
        label: "Restaurants",
        icon: "restaurants",
        description: "Every restaurant (tenant) running on the platform.",
      },
      {
        to: "/features",
        label: "Features",
        icon: "features",
        description: "Create and control the features that plans can include.",
      },
      {
        to: "/plans",
        label: "Plans",
        icon: "plans",
        description: "Pricing plans and the features each one unlocks.",
      },
      {
        to: "/app-releases",
        label: "App releases",
        icon: "phone",
        description: "Mobile app versions, and whether installs must update.",
      },
    ],
  },
  {
    label: "Revenue",
    items: [
      {
        to: "/subscriptions",
        label: "Subscriptions",
        icon: "subscriptions",
        description: "Active, trialing and expired restaurant subscriptions.",
      },
      {
        to: "/payments",
        label: "Payments",
        icon: "payments",
        description: "Invoices, payments and refunds.",
      },
    ],
  },
  {
    label: "Manage",
    items: [
      {
        to: "/users",
        label: "Users",
        icon: "users",
        description: "Platform administrators and their roles.",
      },
      {
        to: "/support",
        label: "Support",
        icon: "support",
        description: "Tickets and requests from restaurant owners.",
      },
      {
        to: "/audit-logs",
        label: "Audit logs",
        icon: "audit",
        description: "A record of important actions taken in the admin panel.",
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
        description: "Platform-wide configuration and your account.",
      },
    ],
  },
];

export const NAV_ITEMS = NAV_GROUPS.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.label })),
);

/** Find the nav item for a pathname (supports nested paths like /plans/12). */
export function findNavItem(pathname) {
  return NAV_ITEMS.find(
    (item) => pathname === item.to || pathname.startsWith(`${item.to}/`),
  );
}
