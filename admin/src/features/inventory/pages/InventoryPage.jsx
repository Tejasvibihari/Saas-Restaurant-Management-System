import { useCallback, useEffect, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import useConfirm from "../../../hooks/useConfirm";
import useTheme from "../../../hooks/useTheme";
import apiClient from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import useAuth from "../../auth/hooks/useAuth";

function formatCurrency(val) {
  const n = Number(val) || 0;
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

const TXN_VARIANT = {
  restock: "success",
  order_restore: "success",
  usage: "accent",
  order_deduction: "accent",
  wastage: "error",
  adjustment: "warning",
};

export default function InventoryPage() {
  const { user } = useAuth();
  const { isDark } = useTheme();
  const confirm = useConfirm();

  const isOwner =
    user?.userType === "admin" || (!user?.userType && user?.role === "admin");
  const canUpdate =
    isOwner ||
    user?.userType === "branch_manager" ||
    (Array.isArray(user?.permissions) &&
      user.permissions.includes("inventory.update"));

  const [branchId, setBranchId] = useState("");
  const [tab, setTab] = useState("items"); // items | ledger | report
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [overview, setOverview] = useState(null);
  const [ledger, setLedger] = useState({ transactions: [], usageSummary: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Add / Edit Item Modal
  const [itemModal, setItemModal] = useState({ open: false, item: null });
  const [itemForm, setItemForm] = useState({
    name: "",
    sku: "",
    category: "Other",
    unit: "kg",
    currentStock: 0,
    minStock: 5,
    costPerUnit: 0,
    supplierName: "",
    supplierPhone: "",
  });
  const [savingItem, setSavingItem] = useState(false);
  const [itemError, setItemError] = useState("");

  // Adjust Stock Modal
  const [adjustModal, setAdjustModal] = useState({
    open: false,
    item: null,
    type: "restock",
  });
  const [adjustForm, setAdjustForm] = useState({
    quantity: "",
    unitCost: "",
    note: "",
  });
  const [savingAdjust, setSavingAdjust] = useState(false);
  const [adjustError, setAdjustError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (isOwner && branchId) qs.set("branchId", branchId);
      if (search.trim()) qs.set("search", search.trim());
      if (categoryFilter !== "all") qs.set("category", categoryFilter);
      if (lowStockOnly) qs.set("lowStockOnly", "true");

      const txnQs = new URLSearchParams();
      if (isOwner && branchId) txnQs.set("branchId", branchId);

      const [ov, tx] = await Promise.all([
        apiClient.get(`/api/v1/admin/inventory?${qs.toString()}`),
        apiClient.get(`/api/v1/admin/inventory/transactions?${txnQs.toString()}`),
      ]);
      setOverview(ov);
      setLedger(tx);
    } catch (err) {
      setError(err?.message || "Couldn't load inventory.");
    } finally {
      setLoading(false);
    }
  }, [branchId, categoryFilter, isOwner, lowStockOnly, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setItemError("");
    setItemForm({
      name: "",
      sku: "",
      category: overview?.categories?.[0] || "Vegetables",
      unit: "kg",
      currentStock: 0,
      minStock: 5,
      costPerUnit: 0,
      supplierName: "",
      supplierPhone: "",
    });
    setItemModal({ open: true, item: null });
  };

  const openEditModal = (item) => {
    setItemError("");
    setItemForm({
      name: item.name,
      sku: item.sku || "",
      category: item.category || "Other",
      unit: item.unit || "kg",
      currentStock: item.currentStock,
      minStock: item.minStock,
      costPerUnit: item.costPerUnit,
      supplierName: item.supplierName || "",
      supplierPhone: item.supplierPhone || "",
    });
    setItemModal({ open: true, item });
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    if (!itemForm.name.trim()) {
      setItemError("Item name is required.");
      return;
    }
    setSavingItem(true);
    setItemError("");
    try {
      const payload = {
        ...itemForm,
        ...(isOwner && (branchId || overview?.branch?.id)
          ? { branchId: branchId || overview?.branch?.id }
          : {}),
      };
      if (itemModal.item) {
        await apiClient.patch(`/api/v1/admin/inventory/${itemModal.item.id}`, payload);
      } else {
        await apiClient.post("/api/v1/admin/inventory", payload);
      }
      setItemModal({ open: false, item: null });
      loadData();
    } catch (err) {
      setItemError(err?.message || "Couldn't save item.");
    } finally {
      setSavingItem(false);
    }
  };

  const openAdjustModal = (item, type) => {
    setAdjustError("");
    setAdjustForm({
      quantity: type === "adjustment" ? String(item.currentStock) : "",
      unitCost: String(item.costPerUnit || ""),
      note: "",
    });
    setAdjustModal({ open: true, item, type });
  };

  const handleAdjustStock = async (e) => {
    e.preventDefault();
    const qty = Number(adjustForm.quantity);
    if (Number.isNaN(qty) || qty <= 0) {
      setAdjustError("Enter a valid quantity greater than 0.");
      return;
    }
    setSavingAdjust(true);
    setAdjustError("");
    try {
      await apiClient.post(
        `/api/v1/admin/inventory/${adjustModal.item.id}/adjust`,
        {
          type: adjustModal.type,
          quantity: qty,
          ...(adjustModal.type === "restock" && adjustForm.unitCost !== ""
            ? { unitCost: Number(adjustForm.unitCost) }
            : {}),
          note: adjustForm.note.trim(),
        },
      );
      setAdjustModal({ open: false, item: null, type: "restock" });
      loadData();
    } catch (err) {
      setAdjustError(err?.message || "Couldn't update stock.");
    } finally {
      setSavingAdjust(false);
    }
  };

  const handleDelete = (item) => {
    confirm({
      tone: "danger",
      title: `Delete ${item.name}?`,
      message: "This removes the item and its stock ledger history for this branch.",
      confirmLabel: "Delete",
      onConfirm: async () => {
        await apiClient.delete(`/api/v1/admin/inventory/${item.id}`);
        loadData();
      },
    });
  };

  const exportCsv = () => {
    if (!overview?.items) return;
    const rows = [
      ["Inventory Report", overview.branch?.name || "Branch"],
      [],
      ["Item", "SKU", "Category", "Unit", "Current Stock", "Min Stock", "Cost/Unit", "Stock Value", "Status"],
      ...overview.items.map((i) => [
        `"${String(i.name).replace(/"/g, '""')}"`,
        i.sku,
        i.category,
        i.unit,
        i.currentStock,
        i.minStock,
        i.costPerUnit,
        i.stockValue,
        i.isOutOfStock ? "Out of Stock" : i.isLowStock ? "Low Stock" : "Healthy",
      ]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `inventory-${(overview.branch?.name || "branch").toLowerCase().replace(/\s+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const summary = overview?.summary ?? {};
  const branches = overview?.branches ?? [];
  const items = overview?.items ?? [];
  const categories = overview?.categories ?? [];
  const units = overview?.units ?? ["kg", "g", "l", "ml", "pcs", "pkt", "box"];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory & Stock"
        description="Track ingredients, low-stock alerts, supplier costs, and immutable stock movements per branch."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isOwner && branches.length > 1 && (
              <select
                value={branchId || overview?.branch?.id || ""}
                onChange={(e) => setBranchId(e.target.value)}
                style={{ colorScheme: isDark ? "dark" : "light" }}
                className={cx(
                  inputBase,
                  inputState(false),
                  "h-9 w-auto min-w-[150px] px-3 text-xs",
                )}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
            <Button variant="secondary" size="sm" onClick={exportCsv} disabled={!overview}>
              Export CSV
            </Button>
            {canUpdate && (
              <Button size="sm" onClick={openCreateModal}>
                + Add Item
              </Button>
            )}
          </div>
        }
      />

      {/* KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardCard className="space-y-1 p-5">
          <p className="text-xs font-medium text-secondary">Total Stock Items</p>
          <p className="text-2xl font-bold text-primary">{summary.totalItems ?? 0}</p>
          <p className="text-xs text-secondary">{overview?.branch?.name || "Branch"}</p>
        </DashboardCard>
        <DashboardCard className="space-y-1 p-5">
          <p className="text-xs font-medium text-secondary">Low Stock Alerts</p>
          <p className="text-2xl font-bold text-warning">{summary.lowStockCount ?? 0}</p>
          <p className="text-xs text-secondary">At or below minimum level</p>
        </DashboardCard>
        <DashboardCard className="space-y-1 p-5">
          <p className="text-xs font-medium text-secondary">Out of Stock</p>
          <p className="text-2xl font-bold text-error">{summary.outOfStockCount ?? 0}</p>
          <p className="text-xs text-secondary">Needs immediate restock</p>
        </DashboardCard>
        <DashboardCard className="space-y-1 p-5">
          <p className="text-xs font-medium text-secondary">Inventory Valuation</p>
          <p className="text-2xl font-bold text-accent">
            {formatCurrency(summary.totalStockValue)}
          </p>
          <p className="text-xs text-secondary">Current stock × unit cost</p>
        </DashboardCard>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "items", label: `Stock Items (${items.length})` },
          { id: "ledger", label: `Stock Ledger (${ledger.transactions?.length ?? 0})` },
          { id: "report", label: "Usage & Valuation Report" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cx(
              "rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors",
              tab === t.id
                ? "border-accent bg-accent text-white"
                : "border-subtle bg-card-2 text-secondary hover:text-primary",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && !overview ? (
        <DashboardCard className="flex items-center justify-center py-16">
          <div className="flex items-center gap-3 text-sm text-secondary">
            <Spinner size="md" />
            <span>Loading inventory…</span>
          </div>
        </DashboardCard>
      ) : error && !overview ? (
        <DashboardCard className="flex items-center justify-between gap-4 p-5">
          <p className="text-sm text-error">{error}</p>
          <Button size="sm" variant="secondary" onClick={loadData}>
            Retry
          </Button>
        </DashboardCard>
      ) : (
        <>
          {tab === "items" && (
            <div className="space-y-4">
              {/* Filter bar */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search item, SKU, or supplier…"
                  className={cx(inputBase, inputState(false), "h-10 flex-1 px-3.5 text-xs")}
                />
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  style={{ colorScheme: isDark ? "dark" : "light" }}
                  className={cx(inputBase, inputState(false), "h-10 w-auto px-3 text-xs")}
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setLowStockOnly((v) => !v)}
                  className={cx(
                    "h-10 rounded-xl border px-3.5 text-xs font-semibold transition-colors",
                    lowStockOnly
                      ? "border-warning bg-warning/15 text-warning"
                      : "border-subtle bg-card-2 text-secondary hover:text-primary",
                  )}
                >
                  Low Stock Only
                </button>
              </div>

              <DashboardCard padding="none" className="overflow-hidden">
                {items.length === 0 ? (
                  <p className="py-12 text-center text-xs text-secondary">
                    No inventory items found. Click <strong>+ Add Item</strong> to start tracking stock.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-subtle bg-card-2/60 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                          <th className="px-5 py-3">Item</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3">Stock Level</th>
                          <th className="px-4 py-3">Cost / Value</th>
                          <th className="px-4 py-3">Supplier</th>
                          {canUpdate && <th className="px-5 py-3 text-right">Actions</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-subtle/70">
                        {items.map((item) => (
                          <tr key={item.id} className="hover:bg-card-2/40">
                            <td className="px-5 py-3.5">
                              <p className="font-semibold text-primary">{item.name}</p>
                              {item.sku && (
                                <p className="text-[11px] text-secondary">SKU: {item.sku}</p>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-secondary">{item.category}</td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-primary">
                                  {item.currentStock} {item.unit}
                                </span>
                                <StatusBadge
                                  variant={
                                    item.isOutOfStock
                                      ? "error"
                                      : item.isLowStock
                                        ? "warning"
                                        : "success"
                                  }
                                >
                                  {item.isOutOfStock
                                    ? "Out"
                                    : item.isLowStock
                                      ? "Low"
                                      : "OK"}
                                </StatusBadge>
                              </div>
                              <p className="text-[10px] text-secondary">
                                Min: {item.minStock} {item.unit}
                              </p>
                            </td>
                            <td className="px-4 py-3.5">
                              <p className="font-semibold text-primary">
                                {formatCurrency(item.stockValue)}
                              </p>
                              <p className="text-[10px] text-secondary">
                                {formatCurrency(item.costPerUnit)} / {item.unit}
                              </p>
                            </td>
                            <td className="px-4 py-3.5 text-secondary">
                              {item.supplierName || "—"}
                            </td>
                            {canUpdate && (
                              <td className="px-5 py-3.5 text-right">
                                <div className="inline-flex flex-wrap justify-end gap-1.5">
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => openAdjustModal(item, "restock")}
                                  >
                                    + Restock
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => openAdjustModal(item, "usage")}
                                  >
                                    - Use
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => openAdjustModal(item, "wastage")}
                                  >
                                    Waste
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => openEditModal(item)}
                                  >
                                    Edit
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="danger"
                                    onClick={() => handleDelete(item)}
                                  >
                                    Delete
                                  </Button>
                                </div>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </DashboardCard>
            </div>
          )}

          {tab === "ledger" && (
            <DashboardCard padding="none" className="overflow-hidden">
              <div className="border-b border-subtle px-5 py-3.5">
                <h2 className="text-sm font-semibold text-primary">
                  Immutable Stock Movement Ledger (Latest 100)
                </h2>
              </div>
              {ledger.transactions?.length === 0 ? (
                <p className="py-12 text-center text-xs text-secondary">
                  No stock movements recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-subtle bg-card-2/60 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                        <th className="px-5 py-3">Date &amp; Time</th>
                        <th className="px-4 py-3">Item</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">Change</th>
                        <th className="px-4 py-3">Stock (Before → After)</th>
                        <th className="px-4 py-3">By / Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-subtle/70">
                      {ledger.transactions.map((t) => (
                        <tr key={t.id} className="hover:bg-card-2/40">
                          <td className="px-5 py-3 text-secondary">
                            {new Date(t.createdAt).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 font-semibold text-primary">
                            {t.itemName}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge variant={TXN_VARIANT[t.type] ?? "neutral"}>
                              {t.type.replace("_", " ")}
                            </StatusBadge>
                          </td>
                          <td
                            className={cx(
                              "px-4 py-3 font-bold",
                              t.quantityDelta >= 0 ? "text-success" : "text-error",
                            )}
                          >
                            {t.quantityDelta >= 0 ? `+${t.quantityDelta}` : t.quantityDelta}{" "}
                            {t.unit}
                          </td>
                          <td className="px-4 py-3 text-secondary">
                            {t.previousStock} →{" "}
                            <strong className="text-primary">
                              {t.newStock} {t.unit}
                            </strong>
                          </td>
                          <td className="px-4 py-3 text-secondary">
                            {t.performedByName}
                            {t.note ? ` · ${t.note}` : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </DashboardCard>
          )}

          {tab === "report" && (
            <div className="grid gap-5 lg:grid-cols-2">
              <DashboardCard padding="none" className="overflow-hidden">
                <div className="border-b border-subtle px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-primary">
                    Category Valuation
                  </h2>
                </div>
                <div className="divide-y divide-subtle/70 p-4 text-xs">
                  {(overview?.categoryBreakdown ?? []).length === 0 ? (
                    <p className="py-6 text-center text-secondary">No items yet.</p>
                  ) : (
                    overview.categoryBreakdown.map((c) => (
                      <div
                        key={c.category}
                        className="flex items-center justify-between py-2.5"
                      >
                        <span className="font-medium text-primary">
                          {c.category} ({c.itemCount} items)
                        </span>
                        <span className="font-bold text-accent">
                          {formatCurrency(c.value)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </DashboardCard>

              <DashboardCard padding="none" className="overflow-hidden">
                <div className="border-b border-subtle px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-primary">
                    30-Day Usage &amp; Wastage Summary
                  </h2>
                </div>
                {(ledger.usageSummary ?? []).length === 0 ? (
                  <p className="py-8 text-center text-xs text-secondary">
                    No usage or wastage recorded in the last 30 days.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-subtle bg-card-2/60 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                          <th className="px-4 py-2.5">Item</th>
                          <th className="px-4 py-2.5 text-right">Restocked</th>
                          <th className="px-4 py-2.5 text-right">Used</th>
                          <th className="px-4 py-2.5 text-right">Wasted</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-subtle/70">
                        {ledger.usageSummary.map((u) => (
                          <tr key={u.itemName}>
                            <td className="px-4 py-2.5 font-medium text-primary">
                              {u.itemName}
                            </td>
                            <td className="px-4 py-2.5 text-right text-success">
                              +{u.restocked} {u.unit}
                            </td>
                            <td className="px-4 py-2.5 text-right text-primary">
                              {u.used} {u.unit}
                            </td>
                            <td className="px-4 py-2.5 text-right text-error">
                              {u.wasted} {u.unit}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </DashboardCard>
            </div>
          )}
        </>
      )}

      {/* Add / Edit Item Modal */}
      <Modal
        open={itemModal.open}
        onClose={() => !savingItem && setItemModal({ open: false, item: null })}
        size="md"
      >
        <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
          <h2 className="text-base font-bold text-primary">
            {itemModal.item ? "Edit Inventory Item" : "Add Inventory Item"}
          </h2>
          <button
            type="button"
            onClick={() => setItemModal({ open: false, item: null })}
            className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>
        <form onSubmit={handleSaveItem} className="space-y-3 p-5 text-xs">
          {itemError && <p className="text-error">{itemError}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-primary">Item Name</label>
              <input
                type="text"
                value={itemForm.name}
                onChange={(e) => setItemForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Paneer, Tomatoes, Cooking Oil"
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-primary">SKU (optional)</label>
              <input
                type="text"
                value={itemForm.sku}
                onChange={(e) => setItemForm((p) => ({ ...p, sku: e.target.value }))}
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-primary">Category</label>
              <select
                value={itemForm.category}
                onChange={(e) => setItemForm((p) => ({ ...p, category: e.target.value }))}
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-primary">Unit</label>
              <select
                value={itemForm.unit}
                onChange={(e) => setItemForm((p) => ({ ...p, unit: e.target.value }))}
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              >
                {units.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            {!itemModal.item && (
              <div>
                <label className="mb-1 block font-medium text-primary">Opening Stock</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={itemForm.currentStock}
                  onChange={(e) =>
                    setItemForm((p) => ({ ...p, currentStock: e.target.value }))
                  }
                  className={cx(inputBase, inputState(false), "h-10 px-3")}
                />
              </div>
            )}
            <div>
              <label className="mb-1 block font-medium text-primary">Min Stock Alert</label>
              <input
                type="number"
                min="0"
                step="any"
                value={itemForm.minStock}
                onChange={(e) =>
                  setItemForm((p) => ({ ...p, minStock: e.target.value }))
                }
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-primary">Cost per Unit (₹)</label>
              <input
                type="number"
                min="0"
                step="any"
                value={itemForm.costPerUnit}
                onChange={(e) =>
                  setItemForm((p) => ({ ...p, costPerUnit: e.target.value }))
                }
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-primary">Supplier Name</label>
              <input
                type="text"
                value={itemForm.supplierName}
                onChange={(e) =>
                  setItemForm((p) => ({ ...p, supplierName: e.target.value }))
                }
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-subtle pt-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setItemModal({ open: false, item: null })}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={savingItem}>
              {itemModal.item ? "Save Item" : "Create Item"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Adjust Stock Modal */}
      <Modal
        open={adjustModal.open}
        onClose={() =>
          !savingAdjust &&
          setAdjustModal({ open: false, item: null, type: "restock" })
        }
        size="sm"
      >
        <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
          <h2 className="text-base font-bold capitalize text-primary">
            {adjustModal.type} — {adjustModal.item?.name}
          </h2>
          <button
            type="button"
            onClick={() =>
              setAdjustModal({ open: false, item: null, type: "restock" })
            }
            className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>
        <form onSubmit={handleAdjustStock} className="space-y-3 p-5 text-xs">
          {adjustError && <p className="text-error">{adjustError}</p>}
          <p className="text-secondary">
            Current stock:{" "}
            <strong className="text-primary">
              {adjustModal.item?.currentStock} {adjustModal.item?.unit}
            </strong>
          </p>
          <div>
            <label className="mb-1 block font-medium text-primary">
              {adjustModal.type === "adjustment"
                ? `New Exact Stock (${adjustModal.item?.unit})`
                : `Quantity (${adjustModal.item?.unit})`}
            </label>
            <input
              type="number"
              min="0.001"
              step="any"
              value={adjustForm.quantity}
              onChange={(e) =>
                setAdjustForm((p) => ({ ...p, quantity: e.target.value }))
              }
              className={cx(inputBase, inputState(false), "h-10 px-3")}
            />
          </div>
          {adjustModal.type === "restock" && (
            <div>
              <label className="mb-1 block font-medium text-primary">
                Unit Cost (₹)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={adjustForm.unitCost}
                onChange={(e) =>
                  setAdjustForm((p) => ({ ...p, unitCost: e.target.value }))
                }
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
          )}
          <div>
            <label className="mb-1 block font-medium text-primary">Note</label>
            <input
              type="text"
              value={adjustForm.note}
              onChange={(e) =>
                setAdjustForm((p) => ({ ...p, note: e.target.value }))
              }
              placeholder="e.g. Morning delivery, spoiled batch"
              className={cx(inputBase, inputState(false), "h-10 px-3")}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-subtle pt-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                setAdjustModal({ open: false, item: null, type: "restock" })
              }
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={savingAdjust}>
              Confirm
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
