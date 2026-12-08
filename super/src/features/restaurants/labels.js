/* Human labels and badge colours for restaurant data. */

export const STAFF_ROLE_LABELS = {
  cashier: "Cashier",
  waiter: "Waiter",
  kitchen: "Kitchen",
  delivery: "Delivery",
  host: "Host",
  other: "Other",
};

export const ORDER_TYPE_LABELS = {
  dine_in: "Dine-in",
  takeaway: "Takeaway",
  delivery: "Delivery",
};

export const PAYMENT_MODE_LABELS = {
  pay_at_desk: "Pay at desk",
  manual_upi: "UPI (manual)",
  razorpay: "Razorpay",
};

export const ORDER_STATUS = {
  placed: { label: "Placed", variant: "accent" },
  preparing: { label: "Preparing", variant: "warning" },
  ready: { label: "Ready", variant: "accent" },
  served: { label: "Served", variant: "success" },
  completed: { label: "Completed", variant: "success" },
  cancelled: { label: "Cancelled", variant: "error" },
};

export const PAYMENT_STATUS = {
  unpaid: { label: "Unpaid", variant: "warning" },
  verification_pending: { label: "Verifying", variant: "warning" },
  paid: { label: "Paid", variant: "success" },
  rejected: { label: "Rejected", variant: "error" },
};

export const TABLE_STATUS = {
  available: { label: "Available", bar: "bg-success" },
  occupied: { label: "Occupied", bar: "bg-warning" },
  reserved: { label: "Reserved", bar: "bg-accent" },
  inactive: { label: "Inactive", bar: "bg-secondary/40" },
};

export const ACCOUNT_STATUS_VARIANT = {
  active: "success",
  pending: "warning",
  suspended: "error",
  invited: "accent",
  inactive: "neutral",
};

export const SUBSCRIPTION_STATUS = {
  active: { label: "Active", variant: "success" },
  trial: { label: "Trial", variant: "accent" },
  past_due: { label: "Past due", variant: "warning" },
  cancelled: { label: "Cancelled", variant: "error" },
  none: { label: "No plan", variant: "neutral" },
};

export function titleCase(value = "") {
  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
