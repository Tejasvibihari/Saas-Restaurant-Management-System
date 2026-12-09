/**
 * Single source of truth for brand, links and legal details.
 *
 * Rename the product by changing `name` here (or set NEXT_PUBLIC_BRAND_NAME).
 * Read env vars as literal process.env.NEXT_PUBLIC_* so Next.js inlines them in client code.
 * Every page, the metadata, the legal documents and the footer read from this file.
 */

const name = (process.env.NEXT_PUBLIC_BRAND_NAME || "OrderNest");

export const site = {
  name,
  tagline: "Restaurant management, from QR menu to closing report",
  description: `${name} runs your restaurant, café, bakery or cloud kitchen: QR table ordering, billing, kitchen tickets, inventory, staff and reports across every branch.`,
  url: (process.env.NEXT_PUBLIC_SITE_URL || "https://ordernest.in"),

  links: {
    adminLogin: (process.env.NEXT_PUBLIC_ADMIN_URL || "http://localhost:5174") + "/login",
    adminSignup: (process.env.NEXT_PUBLIC_ADMIN_URL || "http://localhost:5174") + "/signup",
    adminApp: (process.env.NEXT_PUBLIC_ADMIN_APP_URL || "#admin-app"),
  },

  contact: {
    email: (process.env.NEXT_PUBLIC_CONTACT_EMAIL || "support@ordernest.in"),
    privacyEmail: (process.env.NEXT_PUBLIC_PRIVACY_EMAIL || "privacy@ordernest.in"),
    phone: (process.env.NEXT_PUBLIC_CONTACT_PHONE || ""),
    address: (process.env.NEXT_PUBLIC_CONTACT_ADDRESS || "India"),
  },

  /** Operator of the service, named in the legal documents. */
  company: {
    legalName: (process.env.NEXT_PUBLIC_LEGAL_NAME || "Root Technology"),
    jurisdiction: "Patna, Bihar, India",
    grievanceOfficer: (process.env.NEXT_PUBLIC_GRIEVANCE_OFFICER || "Grievance Officer"),
  },

  credit: {
    name: "Root Technology",
    url: "https://roottechnology.in",
  },

  legal: {
    effectiveDate: "8 December 2026",
  },
};

/** Plans as seeded in server/src/seeds/plans.json. Keep in sync with the super admin. */
export const plans = [
  {
    name: "Free",
    price: 0,
    yearly: 0,
    trialDays: 0,
    summary: "One outlet taking dine-in and takeaway orders from a QR menu",
    limits: ["1 branch", "50 menu items", "300 orders a month", "3 staff accounts"],
    includes: ["QR code menu", "Dine-in and takeaway", "Tax invoices", "Basic reports"],
  },
  {
    name: "Starter",
    price: 999,
    yearly: 9990,
    trialDays: 14,
    featured: true,
    summary: "Payments, delivery, kitchen display and inventory for a growing restaurant",
    limits: ["3 branches", "300 menu items", "3,000 orders a month", "15 staff accounts"],
    includes: [
      "Everything in Free",
      "Online payments and split bills",
      "Delivery zones and tracking",
      "Kitchen display",
      "Inventory with low stock alerts",
      "Coupons, variants and add-ons",
      "Role-based permissions",
      "Advanced reports and data export",
    ],
  },
  {
    name: "Premium",
    price: 2499,
    yearly: 24990,
    trialDays: 14,
    summary: "Unlimited branches with white-label branding and priority support",
    limits: ["Unlimited branches", "Unlimited menu items", "Unlimited orders", "Unlimited staff"],
    includes: [
      "Everything in Starter",
      "Per-branch menus and prices",
      "Consolidated branch reports",
      "WhatsApp notifications",
      "Loyalty program",
      "Custom domain, no platform branding",
      "API access",
      "Priority support",
    ],
  },
];

export const legalPages = [
  { href: "/terms", label: "Terms and conditions" },
  { href: "/privacy", label: "Privacy policy" },
  { href: "/refund-policy", label: "Cancellation and refunds" },
  { href: "/cookie-policy", label: "Cookie policy" },
  { href: "/acceptable-use", label: "Acceptable use" },
  { href: "/contact", label: "Contact" },
];
