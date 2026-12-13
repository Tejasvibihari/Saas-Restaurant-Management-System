/**
 * Single source of truth for brand, links and legal details.
 *
 * Rename the product by changing `name` here (or set NEXT_PUBLIC_BRAND_NAME).
 * Read env vars as literal process.env.NEXT_PUBLIC_* so Next.js inlines them in client code.
 * Every page, the metadata, the legal documents and the footer read from this file.
 */

const name = (process.env.NEXT_PUBLIC_BRAND_NAME || "Bill Settle");

export const site = {
  name,
  tagline: "Restaurant management and billing software",
  description: `${name} is restaurant management and billing software for restaurants, cafés, bakeries and cloud kitchens: QR table ordering, GST billing and invoicing, bill settlement, kitchen tickets, inventory, staff and reports across every branch. Start free.`,
  /**
   * Canonical address. Search engines index this one URL. When billsettle.in is added later,
   * point it at the same deployment: next.config.mjs 301-redirects it here.
   */
  url: (process.env.NEXT_PUBLIC_SITE_URL || "https://billsettle.tech").replace(/\/+$/, ""),

  /** Search phrases this site targets. Used for the keywords meta tag and structured data. */
  keywords: [
    "Bill Settle",
    "BillSettle",
    "bill settle app",
    "bill settlement software",
    "restaurant management system",
    "restaurant management software",
    "restaurant management",
    "restaurant billing software",
    "billing software",
    "invoice management software",
    "invoicing software",
    "GST billing software",
    "restaurant POS",
    "cafe billing software",
    "cafe management system",
    "QR code menu ordering",
    "restaurant inventory management",
    "cloud kitchen software",
    "bill settle admin",
  ],

  /** Public admin dashboard. Ranked for "Bill Settle admin" searches. */
  adminUrl: (process.env.NEXT_PUBLIC_ADMIN_URL || "https://admin.billsettle.tech").replace(/\/+$/, ""),

  links: {
    adminLogin: (process.env.NEXT_PUBLIC_ADMIN_URL || "https://admin.billsettle.tech") + "/login",
    adminSignup: (process.env.NEXT_PUBLIC_ADMIN_URL || "https://admin.billsettle.tech") + "/signup",
    adminApp: (process.env.NEXT_PUBLIC_ADMIN_APP_URL || "#admin-app"),
  },

  contact: {
    email: (process.env.NEXT_PUBLIC_CONTACT_EMAIL || "billsettle0@gmail.com"),
    privacyEmail: (process.env.NEXT_PUBLIC_PRIVACY_EMAIL || "billsettle0@gmail.com"),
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
