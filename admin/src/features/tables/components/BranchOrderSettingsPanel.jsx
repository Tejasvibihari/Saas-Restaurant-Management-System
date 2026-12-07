import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import cx from "../../../lib/cx";

const PAYMENT_MODES = [
  {
    id: "pay_at_desk",
    title: "Order Booking Only (Pay at Desk)",
    desc: "Customers place orders from QR and pay at the manager or cashier counter after dining.",
  },
  {
    id: "manual_upi",
    title: "Manual UPI App Link (GPay / PhonePe / Paytm)",
    desc: "Generates a direct UPI payment link with order amount. Customer uploads screenshot for staff confirmation.",
  },
  {
    id: "razorpay",
    title: "Razorpay Online Checkout (Coming Soon)",
    desc: "Automated gateway checkout (reserved for upcoming Razorpay integration).",
  },
];

const ROLE_OPTIONS = [
  { id: "owner", label: "Owner" },
  { id: "branch_manager", label: "Branch Manager" },
  { id: "kitchen", label: "Cook / Kitchen" },
  { id: "waiter", label: "Waiter" },
  { id: "cashier", label: "Cashier" },
];

const NOTIFICATION_EVENTS = [
  {
    key: "orderCreatedRoles",
    title: "Order Booking & Add-ons",
    hint: "Who gets notified when a new QR order or extra dish is placed.",
  },
  {
    key: "orderCancelledRoles",
    title: "Order Cancellation",
    hint: "Who gets notified when an order is cancelled.",
  },
  {
    key: "paymentRoles",
    title: "Payment Submitted & Confirmed",
    hint: "Leave Cook / Kitchen unchecked so kitchen staff only see order alerts.",
  },
];

export default function BranchOrderSettingsPanel({
  branch,
  settings,
  onChange,
  onSave,
  saving,
  error,
  notice,
}) {
  const enabledModes =
    Array.isArray(settings.paymentModes) && settings.paymentModes.length > 0
      ? settings.paymentModes
      : [settings.paymentMode || "pay_at_desk"];

  const togglePaymentMode = (modeId) => {
    const isSelected = enabledModes.includes(modeId);
    if (isSelected && enabledModes.length === 1) {
      return; // Keep at least one payment option enabled
    }
    const next = isSelected
      ? enabledModes.filter((m) => m !== modeId)
      : [...enabledModes, modeId];
    onChange({
      paymentModes: next,
      paymentMode: next[0],
    });
  };

  const toggleRole = (eventKey, roleId) => {
    const current = settings.notifications?.[eventKey] ?? [];
    const next = current.includes(roleId)
      ? current.filter((r) => r !== roleId)
      : [...current, roleId];
    onChange({
      notifications: {
        ...settings.notifications,
        [eventKey]: next,
      },
    });
  };

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Left: Ordering & Payment Mode */}
      <DashboardCard className="flex flex-col gap-4 xl:col-span-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
              Ordering &amp; Payment Mode — {branch?.name}
            </p>
            <p className="mt-1 text-xs text-secondary">
              Control whether customers can place orders and how they pay.
            </p>
          </div>
          <Button size="sm" loading={saving} onClick={onSave}>
            Save Order Settings
          </Button>
        </div>

        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-subtle bg-card-2/60 px-3.5 py-2.5 text-xs font-semibold text-primary">
          <input
            type="checkbox"
            checked={settings.orderingEnabled}
            onChange={(e) => onChange({ orderingEnabled: e.target.checked })}
            className="size-4 accent-[var(--color-accent)]"
          />
          Allow Customers to Place Orders from QR Menu
        </label>

        <div className="flex flex-col gap-2">
          <p className="text-[11px] font-medium text-secondary">
            Select one or more payment methods customers can use:
          </p>
          {PAYMENT_MODES.map((mode) => {
            const active = enabledModes.includes(mode.id);
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => togglePaymentMode(mode.id)}
                className={cx(
                  "flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                  active
                    ? "border-accent/60 bg-accent/10"
                    : "border-subtle bg-card-2/50 hover:bg-card-2",
                )}
              >
                <input
                  type="checkbox"
                  readOnly
                  checked={active}
                  tabIndex={-1}
                  className="mt-0.5 size-4 shrink-0 accent-[var(--color-accent)]"
                />
                <div className="min-w-0 flex-1">
                  <p
                    className={cx(
                      "text-xs font-bold",
                      active ? "text-accent" : "text-primary",
                    )}
                  >
                    {mode.title}
                  </p>
                  <p className="mt-1 text-[11px] text-secondary">{mode.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        {enabledModes.includes("manual_upi") && (
          <div className="grid gap-3 rounded-2xl border border-subtle bg-card-2/50 p-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-primary">
                Merchant UPI ID * (used for GPay, PhonePe, Paytm deep links)
              </label>
              <input
                type="text"
                value={settings.upiId}
                onChange={(e) => onChange({ upiId: e.target.value })}
                placeholder="e.g. restaurant@okaxis or 9876543210@ybl"
                className={cx(inputBase, inputState(false), "h-10 px-3.5 text-xs")}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-primary">
                Merchant Display Name
              </label>
              <input
                type="text"
                value={settings.upiMerchantName}
                onChange={(e) => onChange({ upiMerchantName: e.target.value })}
                placeholder={branch?.name || "Restaurant Name"}
                className={cx(inputBase, inputState(false), "h-10 px-3.5 text-xs")}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-primary">
                Merchant Mobile (optional)
              </label>
              <input
                type="text"
                value={settings.merchantPhone}
                onChange={(e) => onChange({ merchantPhone: e.target.value })}
                placeholder="+91 98765 43210"
                className={cx(inputBase, inputState(false), "h-10 px-3.5 text-xs")}
              />
            </div>
          </div>
        )}

        {error && <p className="text-xs text-error">{error}</p>}
        {notice && <p className="text-xs text-accent">{notice}</p>}
      </DashboardCard>

      {/* Right: Role-Based Notification Routing */}
      <DashboardCard className="flex flex-col gap-4 xl:col-span-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
            Role-Based Order &amp; Payment Notifications
          </p>
          <p className="mt-1 text-xs text-secondary">
            Choose which roles receive web push alerts for each event in{" "}
            <span className="font-semibold text-primary">{branch?.name}</span>.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          {NOTIFICATION_EVENTS.map((ev) => {
            const selected = settings.notifications?.[ev.key] ?? [];
            return (
              <div
                key={ev.key}
                className="rounded-2xl border border-subtle bg-card-2/50 p-4"
              >
                <p className="text-xs font-bold text-primary">{ev.title}</p>
                <p className="mt-0.5 text-[11px] text-secondary">{ev.hint}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {ROLE_OPTIONS.map((role) => {
                    const active = selected.includes(role.id);
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => toggleRole(ev.key, role.id)}
                        className={cx(
                          "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                          active
                            ? "border-accent/60 bg-accent/15 text-accent"
                            : "border-subtle bg-card text-secondary hover:text-primary",
                        )}
                      >
                        {role.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </DashboardCard>
    </div>
  );
}
