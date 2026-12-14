import { useCallback, useEffect, useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import useConfirm from "../../../hooks/useConfirm";
import useAuth from "../../auth/hooks/useAuth";
import apiClient from "../../../lib/apiClient";
import cx from "../../../lib/cx";

function formatCurrency(val) {
  const n = Number(val) || 0;
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function toDateInput(val) {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const EMPTY_FORM = {
  code: "",
  title: "",
  description: "",
  branchId: "",
  discountType: "percentage",
  discountValue: "",
  maxDiscount: "",
  minOrderAmount: "0",
  validFrom: "",
  validUntil: "",
  usageLimit: "",
  perUserLimit: "",
  isActive: true,
};

export default function CouponsPage() {
  const confirm = useConfirm();
  const { user } = useAuth();
  // Restaurant-wide coupons belong to the owner; a branch manager can only view them (BUG-013).
  const isBranchManager = user?.userType === "branch_manager";
  const [coupons, setCoupons] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [historyCoupon, setHistoryCoupon] = useState(null);

  const loadCoupons = useCallback(async () => {
    setError("");
    try {
      const res = await apiClient.get("/api/v1/admin/coupons");
      setCoupons(Array.isArray(res?.coupons) ? res.coupons : []);
      setBranches(Array.isArray(res?.branches) ? res.branches : []);
    } catch (err) {
      setError(err?.message || "Couldn't load coupons.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  const stats = useMemo(() => {
    const activeCount = coupons.filter((c) => c.isActive).length;
    const totalUsed = coupons.reduce((s, c) => s + (c.usedCount || 0), 0);
    const totalDiscount = coupons.reduce((s, c) => s + (c.totalDiscountGiven || 0), 0);
    return { activeCount, totalUsed, totalDiscount };
  }, [coupons]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setForm({
      code: c.code || "",
      title: c.title || "",
      description: c.description || "",
      branchId: c.branchId || "",
      discountType: c.discountType || "percentage",
      discountValue: String(c.discountValue ?? ""),
      maxDiscount: c.maxDiscount != null ? String(c.maxDiscount) : "",
      minOrderAmount: String(c.minOrderAmount ?? 0),
      validFrom: toDateInput(c.validFrom),
      validUntil: toDateInput(c.validUntil),
      usageLimit: c.usageLimit != null ? String(c.usageLimit) : "",
      perUserLimit: c.perUserLimit != null ? String(c.perUserLimit) : "",
      isActive: c.isActive !== false,
    });
    setFormError("");
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      const payload = {
        ...form,
        code: form.code.trim().toUpperCase(),
        branchId: form.branchId || null,
        discountValue: Number(form.discountValue),
        maxDiscount: form.maxDiscount ? Number(form.maxDiscount) : null,
        minOrderAmount: form.minOrderAmount ? Number(form.minOrderAmount) : 0,
        usageLimit: form.usageLimit ? Number(form.usageLimit) : null,
        perUserLimit: form.perUserLimit ? Number(form.perUserLimit) : null,
        validFrom: form.validFrom || null,
        validUntil: form.validUntil || null,
      };
      if (editing) {
        await apiClient.patch(`/api/v1/admin/coupons/${editing.id}`, payload);
      } else {
        await apiClient.post("/api/v1/admin/coupons", payload);
      }
      setModalOpen(false);
      await loadCoupons();
    } catch (err) {
      setFormError(err?.message || "Couldn't save coupon.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (c) => {
    setBusyId(c.id);
    try {
      await apiClient.patch(`/api/v1/admin/coupons/${c.id}`, {
        isActive: !c.isActive,
      });
      await loadCoupons();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = (c) => {
    confirm({
      tone: "danger",
      title: `Delete coupon ${c.code}?`,
      message: "Customers will no longer be able to apply this coupon.",
      confirmLabel: "Delete Coupon",
      onConfirm: async () => {
        setBusyId(c.id);
        try {
          await apiClient.delete(`/api/v1/admin/coupons/${c.id}`);
          await loadCoupons();
        } finally {
          setBusyId(null);
        }
      },
    });
  };

  return (
    <>
      <PageHeader
        title="Coupons & Promo Codes"
        description="Create discount codes with minimum order, max discount caps, validity dates, and track every redemption."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={loadCoupons}>
              Refresh
            </Button>
            <Button size="sm" onClick={openCreate}>
              + Create Coupon
            </Button>
          </div>
        }
      />

      {/* Summary KPIs */}
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <DashboardCard className="p-5">
          <p className="text-xs font-medium text-secondary">Active Coupons</p>
          <p className="mt-1 text-2xl font-bold text-primary">{stats.activeCount}</p>
          <p className="mt-1 text-xs text-secondary">{coupons.length} total created</p>
        </DashboardCard>
        <DashboardCard className="p-5">
          <p className="text-xs font-medium text-secondary">Total Redemptions</p>
          <p className="mt-1 text-2xl font-bold text-primary">{stats.totalUsed}</p>
          <p className="mt-1 text-xs text-secondary">Orders with coupon applied</p>
        </DashboardCard>
        <DashboardCard className="p-5">
          <p className="text-xs font-medium text-secondary">Total Discount Given</p>
          <p className="mt-1 text-2xl font-bold text-primary">
            {formatCurrency(stats.totalDiscount)}
          </p>
          <p className="mt-1 text-xs text-secondary">Cumulative customer savings</p>
        </DashboardCard>
      </div>

      {loading ? (
        <DashboardCard className="flex items-center justify-center py-16">
          <Spinner size="md" />
        </DashboardCard>
      ) : error ? (
        <DashboardCard>
          <p className="text-sm font-semibold text-error">{error}</p>
        </DashboardCard>
      ) : coupons.length === 0 ? (
        <DashboardCard className="flex flex-col items-center gap-3 py-14 text-center">
          <p className="text-base font-semibold text-primary">No coupons yet</p>
          <p className="max-w-md text-xs text-secondary">
            Create your first promo code (e.g. SAVE20) with minimum order amount, max discount, and expiry dates.
          </p>
          <Button size="sm" onClick={openCreate}>
            + Create Coupon
          </Button>
        </DashboardCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {coupons.map((c) => {
            const discountText =
              c.discountType === "percentage"
                ? `${c.discountValue}% OFF${c.maxDiscount ? ` (up to ₹${c.maxDiscount})` : ""}`
                : `₹${c.discountValue} OFF`;
            return (
              <DashboardCard key={c.id} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg border border-accent/40 bg-accent/15 px-2.5 py-1 font-mono text-sm font-extrabold text-accent">
                        {c.code}
                      </span>
                      <StatusBadge variant={c.isActive ? "success" : "neutral"} dot>
                        {c.isActive ? "Active" : "Paused"}
                      </StatusBadge>
                    </div>
                    {c.title && (
                      <p className="mt-1.5 text-sm font-bold text-primary">{c.title}</p>
                    )}
                    {c.description && (
                      <p className="text-xs text-secondary">{c.description}</p>
                    )}
                  </div>
                  <StatusBadge variant="accent">{discountText}</StatusBadge>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-2xl border border-subtle bg-card-2/60 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <p className="text-[11px] text-secondary">Min Order</p>
                    <p className="font-bold text-primary">
                      {c.minOrderAmount > 0 ? formatCurrency(c.minOrderAmount) : "None"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-secondary">Used</p>
                    <p className="font-bold text-primary">
                      {c.usedCount}
                      {c.usageLimit ? ` / ${c.usageLimit}` : " (Unlimited)"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-secondary">Total Saved</p>
                    <p className="font-bold text-primary">
                      {formatCurrency(c.totalDiscountGiven)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-secondary">Scope</p>
                    <p className="truncate font-bold text-primary">{c.branchName}</p>
                  </div>
                </div>

                {(c.validFrom || c.validUntil || c.perUserLimit) && (
                  <p className="text-[11px] text-secondary">
                    {c.validFrom ? `From ${new Date(c.validFrom).toLocaleString()} ` : ""}
                    {c.validUntil ? `Until ${new Date(c.validUntil).toLocaleString()} ` : ""}
                    {c.perUserLimit ? `· Max ${c.perUserLimit}x per customer` : ""}
                  </p>
                )}

                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setHistoryCoupon(c)}
                  >
                    Usage History ({c.recentRedemptions?.length ?? 0})
                  </Button>
                  {isBranchManager && !c.branchId ? (
                    <span className="text-[11px] text-secondary">
                      All-branch coupon · managed by the owner
                    </span>
                  ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={busyId === c.id}
                      onClick={() => handleToggleActive(c)}
                    >
                      {c.isActive ? "Pause" : "Activate"}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
                      Edit
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => handleDelete(c)}>
                      Delete
                    </Button>
                  </div>
                  )}
                </div>
              </DashboardCard>
            );
          })}
        </div>
      )}

      {/* Create / Edit Coupon Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="md"
        title={editing ? `Edit Coupon ${editing.code}` : "Create Coupon"}
      >
        <form onSubmit={handleSave} className="flex flex-col gap-3.5 p-5 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-primary">Coupon Code *</label>
              <input
                type="text"
                required
                value={form.code}
                onChange={(e) =>
                  setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
                }
                placeholder="e.g. WELCOME20"
                className={cx(inputBase, inputState(false), "h-10 px-3 font-mono uppercase")}
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-primary">Branch</label>
              <select
                value={form.branchId}
                onChange={(e) => setForm((f) => ({ ...f, branchId: e.target.value }))}
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              >
                <option value="">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-primary">Title</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g. Weekend 20% Off"
              className={cx(inputBase, inputState(false), "h-10 px-3")}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold text-primary">Discount Type *</label>
              <select
                value={form.discountType}
                onChange={(e) => setForm((f) => ({ ...f, discountType: e.target.value }))}
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              >
                <option value="percentage">Percentage (%)</option>
                <option value="flat">Flat Amount (₹)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-primary">
                {form.discountType === "percentage" ? "Discount % *" : "Discount ₹ *"}
              </label>
              <input
                type="number"
                required
                min="1"
                max={form.discountType === "percentage" ? "100" : undefined}
                value={form.discountValue}
                onChange={(e) => setForm((f) => ({ ...f, discountValue: e.target.value }))}
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-primary">
                Max Discount (₹)
              </label>
              <input
                type="number"
                min="1"
                disabled={form.discountType !== "percentage"}
                value={form.maxDiscount}
                onChange={(e) => setForm((f) => ({ ...f, maxDiscount: e.target.value }))}
                placeholder={form.discountType === "percentage" ? "No cap" : "N/A"}
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold text-primary">Min Order (₹)</label>
              <input
                type="number"
                min="0"
                value={form.minOrderAmount}
                onChange={(e) => setForm((f) => ({ ...f, minOrderAmount: e.target.value }))}
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-primary">Total Usage Limit</label>
              <input
                type="number"
                min="1"
                value={form.usageLimit}
                onChange={(e) => setForm((f) => ({ ...f, usageLimit: e.target.value }))}
                placeholder="Unlimited"
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-primary">Per Customer Limit</label>
              <input
                type="number"
                min="1"
                value={form.perUserLimit}
                onChange={(e) => setForm((f) => ({ ...f, perUserLimit: e.target.value }))}
                placeholder="Unlimited"
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-primary">Valid From</label>
              <input
                type="datetime-local"
                value={form.validFrom}
                onChange={(e) => setForm((f) => ({ ...f, validFrom: e.target.value }))}
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-primary">Valid Until</label>
              <input
                type="datetime-local"
                value={form.validUntil}
                onChange={(e) => setForm((f) => ({ ...f, validUntil: e.target.value }))}
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 font-semibold text-primary">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
              className="size-4 accent-[var(--color-accent)]"
            />
            Coupon is active
          </label>

          {formError && <p className="font-semibold text-error">{formError}</p>}

          <div className="flex justify-end gap-2 border-t border-subtle pt-3">
            <Button variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {editing ? "Save Changes" : "Create Coupon"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Usage History Modal */}
      {historyCoupon && (
        <Modal
          open={Boolean(historyCoupon)}
          onClose={() => setHistoryCoupon(null)}
          size="md"
        >
          <div className="flex items-center justify-between border-b border-subtle px-5 py-3.5">
            <div>
              <h3 className="text-sm font-bold text-primary">
                Usage History — {historyCoupon.code}
              </h3>
              <p className="text-[11px] text-secondary">
                Used {historyCoupon.usedCount} time(s) · Total saved{" "}
                {formatCurrency(historyCoupon.totalDiscountGiven)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHistoryCoupon(null)}
              className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2"
            >
              <Icon name="close" className="size-4" />
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto p-5">
            {(historyCoupon.recentRedemptions ?? []).length === 0 ? (
              <p className="py-8 text-center text-xs text-secondary">
                No orders have used this coupon yet.
              </p>
            ) : (
              <div className="divide-y divide-subtle/70 text-xs">
                {historyCoupon.recentRedemptions.map((r, i) => (
                  <div key={i} className="flex items-center justify-between gap-3 py-2.5">
                    <div>
                      <p className="font-semibold text-primary">
                        {r.orderNumber || "Order"} · {r.customerName || "Guest"}
                      </p>
                      <p className="text-[11px] text-secondary">
                        {r.customerPhone ? `${r.customerPhone} · ` : ""}
                        {r.usedAt ? new Date(r.usedAt).toLocaleString() : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-success">
                        -{formatCurrency(r.discountAmount)}
                      </p>
                      <p className="text-[11px] text-secondary">
                        Total: {formatCurrency(r.orderTotal)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
