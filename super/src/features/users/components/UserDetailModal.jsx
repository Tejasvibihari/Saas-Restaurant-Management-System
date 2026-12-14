import { useEffect, useId, useState } from "react";
import { Link } from "react-router-dom";
import Avatar from "../../../components/ui/Avatar";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import StatusBadge from "../../../components/ui/StatusBadge";
import cx from "../../../lib/cx";

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function getDaysLeft(sub) {
  const endDate = sub?.trialEndsAt || sub?.currentPeriodEnd;
  if (!endDate) return null;
  const diff = Math.ceil((new Date(endDate).getTime() - Date.now()) / 86400000);
  return diff;
}

function DetailRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-subtle py-2 last:border-b-0">
      <span className="text-xs font-medium text-secondary">{label}</span>
      <span className="text-right text-xs font-semibold text-primary">
        {value || "—"}
      </span>
    </div>
  );
}

const TABS = [
  { id: "profile", label: "Profile & Restaurant" },
  { id: "branches", label: "Branches" },
  { id: "subscription", label: "Subscription & Features" },
  { id: "settings", label: "Admin Settings" },
];

export default function UserDetailModal({
  user,
  onClose,
  onSaveProfile,
  onSaveBranch,
  onDeleteAccount,
}) {
  const titleId = useId();
  const [activeTab, setActiveTab] = useState("profile");
  const [saving, setSaving] = useState(false);

  const [profileForm, setProfileForm] = useState({
    name: "",
    email: "",
    phone: "",
    status: "active",
    restaurantName: "",
    businessType: "",
    cuisineType: "",
    city: "",
    country: "",
    address: "",
  });

  const [editingBranchId, setEditingBranchId] = useState(null);
  const [branchForm, setBranchForm] = useState({
    name: "",
    contactNumber: "",
    fullAddress: "",
    status: "active",
    orderingEnabled: true,
    paymentMode: "pay_at_desk",
    upiId: "",
  });

  useEffect(() => {
    if (!user) return;
    setActiveTab("profile");
    setEditingBranchId(null);
    setProfileForm({
      name: user.name ?? "",
      email: user.email ?? "",
      phone: user.phone ?? "",
      status: user.status ?? "active",
      restaurantName: user.restaurant?.name ?? "",
      businessType: user.restaurant?.businessType ?? "",
      cuisineType: user.restaurant?.cuisineType ?? "",
      city: user.restaurant?.city ?? "",
      country: user.restaurant?.country ?? "",
      address: user.restaurant?.address ?? "",
    });
  }, [user]);

  const displayName = user?.name || user?.email || user?.phone || "Admin User";
  const features = user?.subscription?.features ?? [];
  const branches = Array.isArray(user?.branches) ? user.branches : [];
  const daysLeft = getDaysLeft(user?.subscription);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!user || !onSaveProfile) return;
    setSaving(true);
    try {
      await onSaveProfile(user.id, {
        name: profileForm.name,
        email: profileForm.email,
        phone: profileForm.phone,
        status: profileForm.status,
        restaurant: {
          name: profileForm.restaurantName,
          businessType: profileForm.businessType,
          cuisineType: profileForm.cuisineType,
          city: profileForm.city,
          country: profileForm.country,
          address: profileForm.address,
        },
      });
    } finally {
      setSaving(false);
    }
  };

  const startEditBranch = (b) => {
    setEditingBranchId(b._id);
    setBranchForm({
      name: b.name ?? "",
      contactNumber: b.contactNumber ?? "",
      fullAddress: b.address?.fullAddress ?? "",
      status: b.status ?? "active",
      orderingEnabled: b.orderSettings?.orderingEnabled !== false,
      paymentMode: b.orderSettings?.paymentMode ?? "pay_at_desk",
      upiId: b.orderSettings?.upiId ?? "",
    });
  };

  const handleSaveBranch = async (e) => {
    e.preventDefault();
    if (!user || !editingBranchId || !onSaveBranch) return;
    setSaving(true);
    try {
      await onSaveBranch(user.id, editingBranchId, branchForm);
      setEditingBranchId(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(user)}
      onClose={onClose}
      labelledBy={titleId}
      size="xl"
    >
      <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
        <div>
          <h2 id={titleId} className="text-base font-bold text-primary">
            Admin &amp; Branches Inspector
          </h2>
          <p className="mt-0.5 text-xs text-secondary">
            Inspect and update restaurant admin profile, branches, subscription days left, and settings.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2 hover:text-primary"
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>

      {user && (
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
          {/* Top Summary Header */}
          <div className="flex flex-wrap items-center gap-3.5 rounded-2xl border border-subtle bg-card-2 p-4">
            <Avatar src={user.avatarUrl} name={displayName} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold text-primary">
                {displayName}
              </p>
              <p className="truncate text-xs text-secondary">
                {user.restaurant?.name ? `${user.restaurant.name} · ` : ""}
                {user.email || user.phone}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {daysLeft !== null && (
                <StatusBadge variant={daysLeft > 7 ? "accent" : "warning"}>
                  {daysLeft > 0 ? `${daysLeft} days left` : "Expired"}
                </StatusBadge>
              )}
              <StatusBadge
                variant={
                  user.status === "active"
                    ? "success"
                    : user.status === "pending"
                      ? "warning"
                      : "error"
                }
                dot
              >
                {user.status}
              </StatusBadge>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-2">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cx(
                  "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  activeTab === tab.id
                    ? "border-accent/60 bg-accent/15 text-accent"
                    : "border-subtle bg-card-2 text-secondary hover:text-primary",
                )}
              >
                {tab.label}
                {tab.id === "branches" ? ` (${branches.length})` : ""}
              </button>
            ))}
          </div>

          {/* Tab 1: Profile & Restaurant Edit */}
          {activeTab === "profile" && (
            <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
              <div className="grid gap-3 rounded-2xl border border-subtle bg-card-2 p-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-primary">
                    Owner Name
                  </label>
                  <input
                    type="text"
                    value={profileForm.name}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, name: e.target.value }))
                    }
                    className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-primary">
                    Account Status
                  </label>
                  <select
                    value={profileForm.status}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, status: e.target.value }))
                    }
                    className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                  >
                    <option value="active">active</option>
                    <option value="pending">pending</option>
                    <option value="suspended">suspended</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-primary">
                    Email
                  </label>
                  <input
                    type="email"
                    value={profileForm.email}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, email: e.target.value }))
                    }
                    className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-primary">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={profileForm.phone}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, phone: e.target.value }))
                    }
                    className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-primary">
                    Restaurant Name
                  </label>
                  <input
                    type="text"
                    value={profileForm.restaurantName}
                    onChange={(e) =>
                      setProfileForm((p) => ({
                        ...p,
                        restaurantName: e.target.value,
                      }))
                    }
                    className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-primary">
                    Business / Cuisine
                  </label>
                  <input
                    type="text"
                    value={profileForm.cuisineType}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, cuisineType: e.target.value }))
                    }
                    placeholder="e.g. North Indian"
                    className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-primary">
                    City
                  </label>
                  <input
                    type="text"
                    value={profileForm.city}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, city: e.target.value }))
                    }
                    className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-primary">
                    Country
                  </label>
                  <input
                    type="text"
                    value={profileForm.country}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, country: e.target.value }))
                    }
                    className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-primary">
                    Address
                  </label>
                  <input
                    type="text"
                    value={profileForm.address}
                    onChange={(e) =>
                      setProfileForm((p) => ({ ...p, address: e.target.value }))
                    }
                    className={cx(inputBase, inputState(false), "h-9 px-3 text-xs")}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-secondary">
                  Joined: {formatDateTime(user.createdAt)} · Last login:{" "}
                  {formatDateTime(user.lastLoginAt)}
                </span>
                <Button type="submit" size="sm" loading={saving}>
                  Save Profile &amp; Restaurant
                </Button>
              </div>
            </form>
          )}

          {/* Tab 2: Branches */}
          {activeTab === "branches" && (
            <div className="flex flex-col gap-3">
              {branches.length === 0 ? (
                <p className="rounded-2xl border border-subtle bg-card-2 p-6 text-center text-xs text-secondary">
                  This admin has not created any branches yet.
                </p>
              ) : (
                branches.map((b) => {
                  const isEditing = editingBranchId === b._id;
                  return (
                    <div
                      key={b._id}
                      className="rounded-2xl border border-subtle bg-card-2 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-primary">{b.name}</p>
                            {b.isMainBranch && (
                              <StatusBadge variant="accent">Main Branch</StatusBadge>
                            )}
                            <StatusBadge
                              variant={b.status === "active" ? "success" : "neutral"}
                            >
                              {b.status}
                            </StatusBadge>
                          </div>
                          <p className="mt-0.5 text-xs text-secondary">
                            {b.contactNumber} ·{" "}
                            {b.address?.fullAddress || b.address?.city || "No address"}
                          </p>
                        </div>
                        {!isEditing && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => startEditBranch(b)}
                          >
                            Edit Branch
                          </Button>
                        )}
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
                        <div className="rounded-xl bg-card px-2.5 py-2">
                          <span className="text-[10px] text-secondary">Staff</span>
                          <p className="font-bold text-primary">{b.staffCount ?? 0}</p>
                        </div>
                        <div className="rounded-xl bg-card px-2.5 py-2">
                          <span className="text-[10px] text-secondary">Tables</span>
                          <p className="font-bold text-primary">{b.tableCount ?? 0}</p>
                        </div>
                        <div className="rounded-xl bg-card px-2.5 py-2">
                          <span className="text-[10px] text-secondary">Menu Items</span>
                          <p className="font-bold text-primary">{b.menuItemCount ?? 0}</p>
                        </div>
                        <div className="rounded-xl bg-card px-2.5 py-2">
                          <span className="text-[10px] text-secondary">Orders</span>
                          <p className="font-bold text-primary">{b.orderCount ?? 0}</p>
                        </div>
                        <div className="rounded-xl bg-card px-2.5 py-2">
                          <span className="text-[10px] text-secondary">Payment</span>
                          <p className="truncate font-bold text-primary">
                            {(b.orderSettings?.paymentMode || "pay_at_desk").replace(
                              /_/g,
                              " ",
                            )}
                          </p>
                        </div>
                      </div>

                      <p className="mt-2.5 text-[11px] text-secondary">
                        Manager:{" "}
                        <strong className="text-primary">
                          {b.managerType === "owner"
                            ? "Owner managed"
                            : b.manager
                              ? `${b.manager.name} (${b.manager.phone || b.manager.email})`
                              : "Unassigned"}
                        </strong>{" "}
                        · Geofence:{" "}
                        <strong className="text-primary">
                          {b.geofence?.enabled
                            ? `${b.geofence.radiusMeters}m`
                            : "Disabled"}
                        </strong>
                      </p>

                      {isEditing && (
                        <form
                          onSubmit={handleSaveBranch}
                          className="mt-3 grid gap-3 border-t border-subtle pt-3 sm:grid-cols-2"
                        >
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-primary">
                              Branch Name
                            </label>
                            <input
                              type="text"
                              value={branchForm.name}
                              onChange={(e) =>
                                setBranchForm((p) => ({ ...p, name: e.target.value }))
                              }
                              className={cx(
                                inputBase,
                                inputState(false),
                                "h-9 px-3 text-xs",
                              )}
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-primary">
                              Contact Number
                            </label>
                            <input
                              type="text"
                              value={branchForm.contactNumber}
                              onChange={(e) =>
                                setBranchForm((p) => ({
                                  ...p,
                                  contactNumber: e.target.value,
                                }))
                              }
                              className={cx(
                                inputBase,
                                inputState(false),
                                "h-9 px-3 text-xs",
                              )}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="mb-1 block text-[11px] font-medium text-primary">
                              Address
                            </label>
                            <input
                              type="text"
                              value={branchForm.fullAddress}
                              onChange={(e) =>
                                setBranchForm((p) => ({
                                  ...p,
                                  fullAddress: e.target.value,
                                }))
                              }
                              className={cx(
                                inputBase,
                                inputState(false),
                                "h-9 px-3 text-xs",
                              )}
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-primary">
                              Status
                            </label>
                            <select
                              value={branchForm.status}
                              onChange={(e) =>
                                setBranchForm((p) => ({ ...p, status: e.target.value }))
                              }
                              className={cx(
                                inputBase,
                                inputState(false),
                                "h-9 px-3 text-xs",
                              )}
                            >
                              <option value="active">active</option>
                              <option value="inactive">inactive</option>
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-primary">
                              Payment Mode
                            </label>
                            <select
                              value={branchForm.paymentMode}
                              onChange={(e) =>
                                setBranchForm((p) => ({
                                  ...p,
                                  paymentMode: e.target.value,
                                }))
                              }
                              className={cx(
                                inputBase,
                                inputState(false),
                                "h-9 px-3 text-xs",
                              )}
                            >
                              <option value="pay_at_desk">Pay at Desk</option>
                              <option value="manual_upi">Manual UPI</option>
                              <option value="razorpay">Razorpay</option>
                            </select>
                          </div>
                          <div className="flex justify-end gap-2 sm:col-span-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditingBranchId(null)}
                            >
                              Cancel
                            </Button>
                            <Button type="submit" size="sm" loading={saving}>
                              Save Branch
                            </Button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Tab 3: Subscription & Features */}
          {activeTab === "subscription" && (
            <div className="flex flex-col gap-3">
              <div className="rounded-2xl border border-subtle bg-card-2 px-4 py-2">
                <DetailRow
                  label="Current Plan"
                  value={user.subscription?.planName || "No plan"}
                />
                <DetailRow
                  label="Status"
                  value={user.subscription?.status || "none"}
                />
                <DetailRow
                  label="Billing Cycle"
                  value={user.subscription?.billingCycle || "free"}
                />
                <DetailRow
                  label="Valid Until"
                  value={formatDateTime(
                    user.subscription?.trialEndsAt ||
                      user.subscription?.currentPeriodEnd,
                  )}
                />
                <DetailRow
                  label="Days Remaining"
                  value={
                    daysLeft === null
                      ? "Unlimited / No expiry"
                      : daysLeft > 0
                        ? `${daysLeft} days left`
                        : "Expired"
                  }
                />
              </div>

              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-secondary">
                  Feature Access ({features.filter((f) => f.enabled).length}/
                  {features.length} enabled)
                </p>
              </div>

              {features.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {features.map((feat) => (
                    <div
                      key={feat.key}
                      className="flex items-center justify-between rounded-xl border border-subtle bg-card-2 px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-primary">
                        {feat.name || feat.key}
                      </span>
                      <StatusBadge variant={feat.enabled ? "success" : "neutral"}>
                        {feat.enabled
                          ? feat.valueType === "limit"
                            ? feat.limit === null
                              ? "Unlimited"
                              : `Max ${feat.limit}`
                            : "Enabled"
                          : "Disabled"}
                      </StatusBadge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 4: Admin Settings */}
          {activeTab === "settings" && (
            <div className="rounded-2xl border border-subtle bg-card-2 px-4 py-2">
              {user.adminSettings ? (
                <>
                  <DetailRow
                    label="Currency"
                    value={user.adminSettings.general?.currency}
                  />
                  <DetailRow
                    label="Timezone"
                    value={user.adminSettings.general?.timezone}
                  />
                  <DetailRow
                    label="Date Format"
                    value={user.adminSettings.general?.dateFormat}
                  />
                  <DetailRow
                    label="Time Format"
                    value={user.adminSettings.general?.timeFormat}
                  />
                  <DetailRow
                    label="Admin Panel Theme"
                    value={`${user.adminSettings.appearance?.theme || "system"} (${user.adminSettings.appearance?.primaryColor || "#165823"})`}
                  />
                </>
              ) : (
                <p className="py-6 text-center text-xs text-secondary">
                  No custom admin settings saved yet.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {onDeleteAccount && (
            <Button
              variant="danger"
              size="sm"
              leftIcon={<Icon name="trash" className="size-4" />}
              onClick={() => onDeleteAccount(user)}
            >
              Delete account
            </Button>
          )}
          <Link
            to={`/restaurants/${user?.id}/setup`}
            className="inline-flex h-9 items-center rounded-full border border-subtle bg-card-2 px-4 text-[13px] font-semibold text-primary hover:bg-elevated"
          >
            Set up menu &amp; tables
          </Link>
        </div>
        <Button variant="secondary" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
