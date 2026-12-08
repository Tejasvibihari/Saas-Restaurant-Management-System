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

const FRIENDLY_UNITS = [
  { id: "pkt", label: "Bottles / Packets (pkt)" },
  { id: "pcs", label: "Pieces (pcs)" },
  { id: "kg", label: "Kilograms (kg)" },
  { id: "g", label: "Grams (g)" },
  { id: "l", label: "Liters (l)" },
  { id: "ml", label: "Milliliters (ml)" },
  { id: "box", label: "Boxes / Cartons (box)" },
];

function inferStockDefaults(name = "", category = "") {
  const n = String(name).toLowerCase();
  const c = String(category).toLowerCase();

  // Item-name specific overrides first (most accurate)
  if (/\b(water|bottle|coke|pepsi|sprite|fanta|soda|juice|drink|cold drink|beer)\b/.test(n)) {
    const is2L = /\b2\s*l\b/.test(n);
    const is1L = /\b1\s*l\b/.test(n);
    return {
      unit: "pkt",
      hasPackSize: true,
      packSize: is2L ? "2" : is1L ? "1" : "500",
      packUnit: is2L || is1L ? "l" : "ml",
    };
  }
  if (/\b(milk|oil|petrol|diesel|vinegar|syrup|sauce)\b/.test(n)) {
    return { unit: "l", hasPackSize: false, packSize: "1", packUnit: "" };
  }
  if (/\b(paneer|cheese|butter|ghee|curd|dahi|rice|flour|atta|maida|sugar|salt|dal|chicken|mutton|fish|tomato|potato|onion|aloo)\b/.test(n)) {
    return { unit: "kg", hasPackSize: false, packSize: "1", packUnit: "" };
  }
  if (/\b(egg|bun|bread|pav|cup|glass|plate|spoon|napkin)\b/.test(n)) {
    return { unit: "pcs", hasPackSize: false, packSize: "1", packUnit: "" };
  }

  // Category defaults
  if (c.includes("beverage") || c.includes("drink")) {
    return { unit: "pkt", hasPackSize: true, packSize: "500", packUnit: "ml" };
  }
  if (c.includes("dairy")) {
    return { unit: "l", hasPackSize: false, packSize: "1", packUnit: "" };
  }
  if (
    c.includes("vegetable") ||
    c.includes("meat") ||
    c.includes("grain") ||
    c.includes("spice")
  ) {
    return { unit: "kg", hasPackSize: false, packSize: "1", packUnit: "" };
  }
  if (c.includes("packaging")) {
    return { unit: "pcs", hasPackSize: false, packSize: "1", packUnit: "" };
  }

  return null;
}

const ACTIVITY_LABELS = {
  restock: { label: "Bought / Added", variant: "success" },
  order_restore: { label: "Returned (Cancelled Order)", variant: "success" },
  usage: { label: "Used in Kitchen", variant: "accent" },
  order_deduction: { label: "Auto-Used by Order", variant: "accent" },
  wastage: { label: "Spoiled / Wasted", variant: "error" },
  adjustment: { label: "Count Corrected", variant: "warning" },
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
  const [tab, setTab] = useState("items"); // items | expenses | history
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [overview, setOverview] = useState(null);
  const [ledger, setLedger] = useState({ transactions: [], usageSummary: [] });
  const [expensesData, setExpensesData] = useState({
    categories: ["Personal Expense", "Salary Advance", "Emergency", "Transport", "Other"],
    summary: { pendingTotal: 0, settledTotal: 0, allTotal: 0 },
    staff: [],
    expenses: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Simple 3-Step Add / Edit Item Wizard
  const [itemModal, setItemModal] = useState({ open: false, item: null });
  const [itemStep, setItemStep] = useState(1);
  const [hasPackSize, setHasPackSize] = useState(false);
  const [unitManuallyPicked, setUnitManuallyPicked] = useState(false);
  const [itemForm, setItemForm] = useState({
    name: "",
    category: "Beverages",
    unit: "pkt",
    packSize: "1",
    packUnit: "",
    currentStock: "0",
    minStock: "10",
    costPerUnit: "0",
    supplierName: "",
  });
  const [savingItem, setSavingItem] = useState(false);
  const [itemError, setItemError] = useState("");

  // Simple + Bought / - Used Modal
  const [adjustModal, setAdjustModal] = useState({
    open: false,
    item: null,
    type: "restock", // restock | usage | wastage
  });
  const [adjustForm, setAdjustForm] = useState({
    quantity: "",
    unitCost: "",
    note: "",
  });
  const [savingAdjust, setSavingAdjust] = useState(false);
  const [adjustError, setAdjustError] = useState("");

  // Staff Cash / Expense Modal
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    staffId: "",
    staffName: "",
    staffRole: "",
    category: "Personal Expense",
    amount: "",
    note: "",
  });
  const [savingExpense, setSavingExpense] = useState(false);
  const [expenseError, setExpenseError] = useState("");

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

      const [ov, tx, exp] = await Promise.all([
        apiClient.get(`/api/v1/admin/inventory?${qs.toString()}`),
        apiClient.get(`/api/v1/admin/inventory/transactions?${txnQs.toString()}`),
        apiClient.get(`/api/v1/admin/inventory/expenses?${txnQs.toString()}`),
      ]);
      setOverview(ov);
      setLedger(tx);
      if (exp) setExpensesData(exp);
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
      category: overview?.categories?.[0] || "Beverages",
      unit: "pkt",
      packSize: "1",
      packUnit: "",
      currentStock: "0",
      minStock: "10",
      costPerUnit: "0",
      supplierName: "",
    });
    setItemStep(1);
    setHasPackSize(true);
    setUnitManuallyPicked(false);
    setItemModal({ open: true, item: null });
  };

  const openEditModal = (item) => {
    setItemError("");
    setItemForm({
      name: item.name,
      category: item.category || "Other",
      unit: item.unit || "pkt",
      packSize: String(item.packSize ?? 1),
      packUnit: item.packUnit || "",
      currentStock: String(item.currentStock ?? 0),
      minStock: String(item.minStock ?? 5),
      costPerUnit: String(item.costPerUnit ?? 0),
      supplierName: item.supplierName || "",
    });
    setItemStep(1);
    setHasPackSize(Boolean(item.packUnit));
    setUnitManuallyPicked(true);
    setItemModal({ open: true, item });
  };

  const applySmartDefaults = (nextName, nextCategory) => {
    if (itemModal.item || unitManuallyPicked) return;
    const suggestion = inferStockDefaults(nextName, nextCategory);
    if (!suggestion) return;
    setHasPackSize(suggestion.hasPackSize);
    setItemForm((p) => ({
      ...p,
      unit: suggestion.unit,
      packSize: suggestion.packSize,
      packUnit: suggestion.packUnit,
    }));
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    if (!itemForm.name.trim()) {
      setItemError("Please enter the item name.");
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
      quantity: "",
      unitCost: String(item.costPerUnit || ""),
      note: "",
    });
    setAdjustModal({ open: true, item, type });
  };

  const handleAdjustStock = async (e) => {
    e.preventDefault();
    const qty = Number(adjustForm.quantity);
    if (Number.isNaN(qty) || qty <= 0) {
      setAdjustError("Please enter a quantity greater than 0.");
      return;
    }
    setSavingAdjust(true);
    setAdjustError("");
    try {
      await apiClient.post(`/api/v1/admin/inventory/${adjustModal.item.id}/adjust`, {
        type: adjustModal.type,
        quantity: qty,
        unitCost: adjustModal.unitCost,
        note: adjustForm.note,
      });
      setAdjustModal({ open: false, item: null, type: "restock" });
      loadData();
    } catch (err) {
      setAdjustError(err?.message || "Couldn't update stock.");
    } finally {
      setSavingAdjust(false);
    }
  };

  const handleDeleteItem = async (item) => {
    const ok = await confirm({
      title: `Remove "${item.name}"?`,
      message: "This will delete the stock item and its history.",
      confirmLabel: "Remove",
      destructive: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/api/v1/admin/inventory/${item.id}`);
      loadData();
    } catch (err) {
      setError(err?.message || "Couldn't delete item.");
    }
  };

  const openExpenseModal = () => {
    setExpenseError("");
    setExpenseForm({
      staffId: "",
      staffName: "",
      staffRole: "",
      category: "Personal Expense",
      amount: "",
      note: "",
    });
    setExpenseModalOpen(true);
  };

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    setExpenseError("");
    const amt = Number(expenseForm.amount);
    if (!expenseForm.staffName.trim()) {
      setExpenseError("Please enter or select the staff member's name.");
      return;
    }
    if (Number.isNaN(amt) || amt <= 0) {
      setExpenseError("Please enter an amount greater than ₹0.");
      return;
    }
    setSavingExpense(true);
    try {
      await apiClient.post("/api/v1/admin/inventory/expenses", {
        ...expenseForm,
        amount: amt,
        ...(isOwner && (branchId || overview?.branch?.id)
          ? { branchId: branchId || overview?.branch?.id }
          : {}),
      });
      setExpenseModalOpen(false);
      loadData();
    } catch (err) {
      setExpenseError(err?.message || "Couldn't save expense.");
    } finally {
      setSavingExpense(false);
    }
  };

  const handleSettleExpense = async (id) => {
    try {
      await apiClient.patch(`/api/v1/admin/inventory/expenses/${id}/settle`);
      loadData();
    } catch (err) {
      setError(err?.message || "Couldn't update status.");
    }
  };

  const handleDeleteExpense = async (id) => {
    const ok = await confirm({
      title: "Delete this record?",
      message: "Remove this staff expense entry permanently?",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    try {
      await apiClient.delete(`/api/v1/admin/inventory/expenses/${id}`);
      loadData();
    } catch (err) {
      setError(err?.message || "Couldn't delete record.");
    }
  };

  const summary = overview?.summary ?? {};
  const branches = overview?.branches ?? [];
  const items = overview?.items ?? [];
  const categories = overview?.categories ?? [];
  const units = overview?.units ?? ["pkt", "pcs", "kg", "g", "l", "ml", "box"];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Stock & Staff Cash"
        description="Easily see what is in stock, what is running low, and any cash given to staff."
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
            {canUpdate && (
              <>
                <Button variant="secondary" size="sm" onClick={openExpenseModal}>
                  + Give Staff Cash
                </Button>
                <Button size="sm" onClick={openCreateModal}>
                  + Add New Stock Item
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* Simple Summary Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardCard className="space-y-1 p-4">
          <p className="text-xs font-medium text-secondary">Items in Stock</p>
          <p className="text-2xl font-bold text-primary">{summary.totalItems ?? 0}</p>
          <p className="text-[11px] text-secondary">{overview?.branch?.name || "Branch"}</p>
        </DashboardCard>

        <button
          type="button"
          onClick={() => {
            setTab("items");
            setLowStockOnly((v) => !v);
          }}
          className="text-left"
        >
          <DashboardCard className="h-full space-y-1 p-4 transition-colors hover:border-warning/50">
            <p className="text-xs font-medium text-secondary">Running Low / Empty</p>
            <p className="text-2xl font-bold text-warning">
              {(summary.lowStockCount ?? 0) + (summary.outOfStockCount ?? 0)}
            </p>
            <p className="text-[11px] text-secondary">
              {lowStockOnly ? "Showing low items (click to show all)" : "Click to see items to buy"}
            </p>
          </DashboardCard>
        </button>

        <DashboardCard className="space-y-1 p-4">
          <p className="text-xs font-medium text-secondary">Total Stock Worth</p>
          <p className="text-2xl font-bold text-accent">
            {formatCurrency(summary.totalStockValue)}
          </p>
          <p className="text-[11px] text-secondary">Approximate value on hand</p>
        </DashboardCard>

        <button
          type="button"
          onClick={() => setTab("expenses")}
          className="text-left"
        >
          <DashboardCard className="h-full space-y-1 p-4 transition-colors hover:border-accent/50">
            <p className="text-xs font-medium text-secondary">Staff Cash Pending</p>
            <p className="text-2xl font-bold text-primary">
              {formatCurrency(expensesData.summary?.pendingTotal)}
            </p>
            <p className="text-[11px] text-secondary">Click to view staff advances</p>
          </DashboardCard>
        </button>
      </section>

      {/* Plain-English Tip */}
      <div className="rounded-xl border border-subtle bg-card-2/60 px-4 py-2.5 text-xs text-secondary">
        <strong className="text-primary">Tip:</strong> To automatically reduce stock when customers order (for example: Water 500ml, 1L, 2L), open <strong className="text-primary">Menu</strong>, edit any dish, and link it under <strong className="text-primary">Inventory Auto-Deduction</strong>.
      </div>

      {/* 3 Simple Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "items", label: `My Stock (${items.length})` },
          { id: "expenses", label: `Staff Cash / Expenses (${expensesData.expenses?.length ?? 0})` },
          { id: "history", label: `Activity History (${ledger.transactions?.length ?? 0})` },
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
        <DashboardCard className="flex items-center justify-center py-14">
          <div className="flex items-center gap-3 text-sm text-secondary">
            <Spinner size="md" />
            <span>Loading stock…</span>
          </div>
        </DashboardCard>
      ) : error && !overview ? (
        <DashboardCard className="p-6 text-center text-sm text-error">
          {error}
        </DashboardCard>
      ) : (
        <>
          {error && (
            <p className="rounded-xl border border-error/30 bg-error/10 px-4 py-2 text-xs text-error">
              {error}
            </p>
          )}

          {/* TAB 1: MY STOCK */}
          {tab === "items" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search item name…"
                  className={cx(
                    inputBase,
                    inputState(false),
                    "h-10 min-w-[200px] flex-1 px-3 text-xs",
                  )}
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
                    "rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors",
                    lowStockOnly
                      ? "border-warning bg-warning/15 text-warning"
                      : "border-subtle bg-card-2 text-secondary hover:text-primary",
                  )}
                >
                  {lowStockOnly ? "Showing Low Stock Only" : "Show Low Stock Only"}
                </button>
              </div>

              {items.length === 0 ? (
                <DashboardCard className="space-y-3 p-8 text-center">
                  <p className="text-sm font-semibold text-primary">No stock items yet</p>
                  <p className="text-xs text-secondary">
                    Click &ldquo;+ Add New Stock Item&rdquo; to start tracking your kitchen ingredients, water bottles, or supplies.
                  </p>
                  {canUpdate && (
                    <div>
                      <Button size="sm" onClick={openCreateModal}>
                        + Add First Stock Item
                      </Button>
                    </div>
                  )}
                </DashboardCard>
              ) : (
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {items.map((item) => (
                    <DashboardCard key={item.id} className="flex flex-col justify-between gap-3 p-4">
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-primary">{item.name}</h3>
                            <p className="text-[11px] text-secondary">{item.category}</p>
                          </div>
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
                              ? "Empty"
                              : item.isLowStock
                                ? "Low"
                                : "In Stock"}
                          </StatusBadge>
                        </div>

                        <div className="rounded-xl bg-card-2/70 px-3 py-2">
                          <p className="text-lg font-extrabold text-primary">
                            {item.currentStock} {item.unit}
                          </p>
                          <p className="text-[11px] text-secondary">
                            {item.packUnit && Number(item.packSize) > 0
                              ? `${item.packSize} ${item.packUnit} each (Total: ${item.totalContent} ${item.packUnit}) · `
                              : ""}
                            Alert below {item.minStock} {item.unit}
                            {item.costPerUnit > 0 ? ` · ${formatCurrency(item.costPerUnit)}/${item.unit}` : ""}
                          </p>
                        </div>
                      </div>

                      {canUpdate && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-2.5">
                          <div className="flex gap-1.5">
                            <Button
                              size="sm"
                              onClick={() => openAdjustModal(item, "restock")}
                            >
                              + Bought
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openAdjustModal(item, "usage")}
                            >
                              - Used
                            </Button>
                          </div>
                          <div className="flex gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openEditModal(item)}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDeleteItem(item)}
                            >
                              Delete
                            </Button>
                          </div>
                        </div>
                      )}
                    </DashboardCard>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: STAFF CASH / EXPENSES */}
          {tab === "expenses" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-3 text-xs">
                  <div className="rounded-xl border border-subtle bg-card px-3.5 py-2">
                    <span className="text-secondary">Pending to Recover: </span>
                    <strong className="text-warning">
                      {formatCurrency(expensesData.summary?.pendingTotal)}
                    </strong>
                  </div>
                  <div className="rounded-xl border border-subtle bg-card px-3.5 py-2">
                    <span className="text-secondary">Settled / Returned: </span>
                    <strong className="text-success">
                      {formatCurrency(expensesData.summary?.settledTotal)}
                    </strong>
                  </div>
                </div>
                {canUpdate && (
                  <Button size="sm" onClick={openExpenseModal}>
                    + Give Staff Cash
                  </Button>
                )}
              </div>

              <DashboardCard padding="none" className="overflow-hidden">
                {(expensesData.expenses ?? []).length === 0 ? (
                  <p className="py-10 text-center text-xs text-secondary">
                    No staff cash or personal expenses recorded yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-subtle bg-card-2/60 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Staff</th>
                          <th className="px-4 py-3">Reason / Category</th>
                          <th className="px-4 py-3 text-right">Amount</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Note</th>
                          {canUpdate && <th className="px-4 py-3 text-right">Action</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-subtle/70">
                        {expensesData.expenses.map((exp) => (
                          <tr key={exp.id}>
                            <td className="px-4 py-3 text-secondary">
                              {new Date(exp.createdAt).toLocaleDateString()}
                            </td>
                            <td className="px-4 py-3 font-medium text-primary">
                              {exp.staffName}
                              {exp.staffRole ? (
                                <span className="ml-1 text-[11px] capitalize text-secondary">
                                  ({exp.staffRole})
                                </span>
                              ) : null}
                            </td>
                            <td className="px-4 py-3 text-secondary">{exp.category}</td>
                            <td className="px-4 py-3 text-right font-bold text-primary">
                              {formatCurrency(exp.amount)}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge variant={exp.status === "settled" ? "success" : "warning"}>
                                {exp.status === "settled" ? "Settled" : "Pending"}
                              </StatusBadge>
                            </td>
                            <td className="px-4 py-3 text-secondary">{exp.note || "—"}</td>
                            {canUpdate && (
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex gap-1.5">
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => handleSettleExpense(exp.id)}
                                  >
                                    {exp.status === "settled" ? "Undo" : "Mark Settled"}
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleDeleteExpense(exp.id)}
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

          {/* TAB 3: PLAIN-ENGLISH ACTIVITY HISTORY */}
          {tab === "history" && (
            <DashboardCard padding="none" className="overflow-hidden">
              {(ledger.transactions ?? []).length === 0 ? (
                <p className="py-10 text-center text-xs text-secondary">
                  No stock activity recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-subtle bg-card-2/60 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                        <th className="px-4 py-3">When</th>
                        <th className="px-4 py-3">Item</th>
                        <th className="px-4 py-3">What Happened</th>
                        <th className="px-4 py-3 text-right">Change</th>
                        <th className="px-4 py-3 text-right">Stock Left</th>
                        <th className="px-4 py-3">Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-subtle/70">
                      {ledger.transactions.map((tx) => {
                        const info = ACTIVITY_LABELS[tx.type] || {
                          label: tx.type,
                          variant: "neutral",
                        };
                        return (
                          <tr key={tx.id}>
                            <td className="px-4 py-3 text-secondary">
                              {new Date(tx.createdAt).toLocaleString([], {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </td>
                            <td className="px-4 py-3 font-medium text-primary">{tx.itemName}</td>
                            <td className="px-4 py-3">
                              <StatusBadge variant={info.variant}>{info.label}</StatusBadge>
                            </td>
                            <td
                              className={cx(
                                "px-4 py-3 text-right font-bold",
                                tx.quantityDelta >= 0 ? "text-success" : "text-error",
                              )}
                            >
                              {tx.quantityDelta >= 0 ? `+${tx.quantityDelta}` : tx.quantityDelta}{" "}
                              {tx.unit}
                            </td>
                            <td className="px-4 py-3 text-right text-primary">
                              {tx.newStock} {tx.unit}
                            </td>
                            <td className="px-4 py-3 text-secondary">{tx.note || tx.performedByName}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </DashboardCard>
          )}
        </>
      )}

      {/* Simple 3-Step Add / Edit Stock Modal */}
      <Modal
        open={itemModal.open}
        onClose={() => !savingItem && setItemModal({ open: false, item: null })}
        size="md"
      >
        <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-primary">
              {itemModal.item ? "Edit Stock Item" : "Add New Stock Item"}
            </h2>
            <p className="text-[11px] text-secondary">Question {itemStep} of 3</p>
          </div>
          <button
            type="button"
            onClick={() => setItemModal({ open: false, item: null })}
            className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSaveItem} className="space-y-4 p-5 text-xs">
          {itemError && (
            <p className="rounded-lg border border-error/30 bg-error/10 px-3 py-2 text-error">
              {itemError}
            </p>
          )}

          {itemStep === 1 && (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-primary">
                1. What item do you want to track?
              </p>
              <p className="text-[11px] text-secondary">
                Example: &ldquo;Water 500ml&rdquo;, &ldquo;Water 1L&rdquo;, &ldquo;Paneer&rdquo;, or &ldquo;Milk&rdquo;.
              </p>
              <div>
                <label className="mb-1 block font-medium text-primary">Item Name *</label>
                <input
                  type="text"
                  autoFocus
                  value={itemForm.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setItemForm((p) => ({ ...p, name: val }));
                    applySmartDefaults(val, itemForm.category);
                  }}
                  placeholder="e.g. Water 500ml, Paneer, Milk"
                  className={cx(inputBase, inputState(false), "h-10 px-3")}
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-primary">
                  Category (pick or type your own)
                </label>
                <input
                  type="text"
                  list="inventory-categories-list"
                  value={itemForm.category}
                  onChange={(e) => {
                    const val = e.target.value;
                    setItemForm((p) => ({ ...p, category: val }));
                    applySmartDefaults(itemForm.name, val);
                  }}
                  placeholder="e.g. Beverages, Dairy"
                  className={cx(inputBase, inputState(false), "h-10 px-3")}
                />
                <datalist id="inventory-categories-list">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>
          )}

          {itemStep === 2 && (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-primary">
                2. How do you count &ldquo;{itemForm.name || "this item"}&rdquo;?
              </p>
              <div className="flex flex-wrap gap-2">
                {FRIENDLY_UNITS.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setUnitManuallyPicked(true);
                      setItemForm((p) => ({ ...p, unit: u.id }));
                    }}
                    className={cx(
                      "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                      itemForm.unit === u.id
                        ? "border-accent bg-accent text-white"
                        : "border-subtle bg-card-2 text-secondary hover:text-primary",
                    )}
                  >
                    {u.label}
                  </button>
                ))}
              </div>

              <div className="rounded-xl border border-subtle bg-card-2/50 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-primary">
                      Does each {itemForm.unit} have a specific size inside?
                    </p>
                    <p className="text-[11px] text-secondary">
                      Turn ON for bottles/packets like 1 pkt = 500 ml, 1 L, or 2 L.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !hasPackSize;
                      setHasPackSize(next);
                      if (!next) {
                        setItemForm((p) => ({ ...p, packSize: "1", packUnit: "" }));
                      } else if (!itemForm.packUnit) {
                        setItemForm((p) => ({ ...p, packSize: "500", packUnit: "ml" }));
                      }
                    }}
                    className={cx(
                      "rounded-full px-3 py-1 text-xs font-bold",
                      hasPackSize
                        ? "bg-accent text-white"
                        : "border border-subtle bg-card text-secondary",
                    )}
                  >
                    {hasPackSize ? "Yes" : "No"}
                  </button>
                </div>

                {hasPackSize && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { label: "250 ml", size: "250", unit: "ml" },
                        { label: "500 ml", size: "500", unit: "ml" },
                        { label: "1 Liter", size: "1", unit: "l" },
                        { label: "2 Liter", size: "2", unit: "l" },
                      ].map((preset) => {
                        const active =
                          String(itemForm.packSize) === preset.size &&
                          itemForm.packUnit === preset.unit;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() =>
                              setItemForm((p) => ({
                                ...p,
                                packSize: preset.size,
                                packUnit: preset.unit,
                              }))
                            }
                            className={cx(
                              "rounded-lg border px-2.5 py-1 text-[11px] font-semibold",
                              active
                                ? "border-accent bg-accent/15 text-accent"
                                : "border-subtle bg-card text-secondary hover:text-primary",
                            )}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="number"
                        min="0.001"
                        step="any"
                        value={itemForm.packSize}
                        onChange={(e) => setItemForm((p) => ({ ...p, packSize: e.target.value }))}
                        placeholder="e.g. 500"
                        className={cx(inputBase, inputState(false), "h-9 px-3")}
                      />
                      <select
                        value={itemForm.packUnit}
                        onChange={(e) => setItemForm((p) => ({ ...p, packUnit: e.target.value }))}
                        className={cx(inputBase, inputState(false), "h-9 px-3")}
                      >
                        {units.map((u) => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {itemStep === 3 && (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-primary">
                3. How much do you have right now?
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {!itemModal.item && (
                  <div>
                    <label className="mb-1 block font-medium text-primary">
                      Stock Right Now ({itemForm.unit})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={itemForm.currentStock}
                      onChange={(e) => setItemForm((p) => ({ ...p, currentStock: e.target.value }))}
                      className={cx(inputBase, inputState(false), "h-10 px-3")}
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block font-medium text-primary">
                    Warn me when below ({itemForm.unit})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={itemForm.minStock}
                    onChange={(e) => setItemForm((p) => ({ ...p, minStock: e.target.value }))}
                    className={cx(inputBase, inputState(false), "h-10 px-3")}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-primary">
                    Cost per 1 {itemForm.unit} (₹, optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={itemForm.costPerUnit}
                    onChange={(e) => setItemForm((p) => ({ ...p, costPerUnit: e.target.value }))}
                    className={cx(inputBase, inputState(false), "h-10 px-3")}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-primary">
                    Supplier Name (optional)
                  </label>
                  <input
                    type="text"
                    value={itemForm.supplierName}
                    onChange={(e) => setItemForm((p) => ({ ...p, supplierName: e.target.value }))}
                    className={cx(inputBase, inputState(false), "h-10 px-3")}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-subtle pt-3">
            {itemStep > 1 ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setItemError("");
                  setItemStep((s) => Math.max(1, s - 1));
                }}
              >
                ← Back
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setItemModal({ open: false, item: null })}
              >
                Cancel
              </Button>
            )}

            {itemStep < 3 ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setItemError("");
                  if (itemStep === 1 && !itemForm.name.trim()) {
                    setItemError("Please enter the item name first.");
                    return;
                  }
                  setItemStep((s) => Math.min(3, s + 1));
                }}
              >
                Next →
              </Button>
            ) : (
              <Button type="submit" size="sm" loading={savingItem}>
                {itemModal.item ? "Save Changes" : "Save Stock Item"}
              </Button>
            )}
          </div>
        </form>
      </Modal>

      {/* Simple + Bought / - Used Modal */}
      <Modal
        open={adjustModal.open}
        onClose={() =>
          !savingAdjust &&
          setAdjustModal({ open: false, item: null, type: "restock" })
        }
        size="sm"
      >
        <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
          <h2 className="text-base font-bold text-primary">
            {adjustModal.type === "restock" ? "Add Bought Stock" : "Remove Used / Wasted Stock"} —{" "}
            {adjustModal.item?.name}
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

          {adjustModal.type !== "restock" && (
            <div className="flex gap-2">
              {[
                { id: "usage", label: "Used in Kitchen" },
                { id: "wastage", label: "Spoiled / Wasted" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAdjustModal((p) => ({ ...p, type: opt.id }))}
                  className={cx(
                    "flex-1 rounded-xl border py-2 font-semibold",
                    adjustModal.type === opt.id
                      ? "border-accent bg-accent text-white"
                      : "border-subtle bg-card-2 text-secondary",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <div>
            <label className="mb-1 block font-medium text-primary">
              How many {adjustModal.item?.unit}? *
            </label>
            <input
              type="number"
              min="0.001"
              step="any"
              autoFocus
              value={adjustForm.quantity}
              onChange={(e) => setAdjustForm((p) => ({ ...p, quantity: e.target.value }))}
              placeholder="e.g. 10"
              className={cx(inputBase, inputState(false), "h-10 px-3")}
            />
          </div>

          {adjustModal.type === "restock" && (
            <div>
              <label className="mb-1 block font-medium text-primary">
                Price per {adjustModal.item?.unit} (₹, optional)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={adjustForm.unitCost}
                onChange={(e) => setAdjustForm((p) => ({ ...p, unitCost: e.target.value }))}
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
          )}

          <div>
            <label className="mb-1 block font-medium text-primary">Note (optional)</label>
            <input
              type="text"
              value={adjustForm.note}
              onChange={(e) => setAdjustForm((p) => ({ ...p, note: e.target.value }))}
              placeholder="e.g. Morning delivery"
              className={cx(inputBase, inputState(false), "h-10 px-3")}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-subtle pt-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setAdjustModal({ open: false, item: null, type: "restock" })}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={savingAdjust}>
              Save
            </Button>
          </div>
        </form>
      </Modal>

      {/* Give Staff Cash / Expense Modal */}
      <Modal
        open={expenseModalOpen}
        onClose={() => !savingExpense && setExpenseModalOpen(false)}
        size="sm"
      >
        <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
          <h2 className="text-base font-bold text-primary">Give Staff Cash / Record Expense</h2>
          <button
            type="button"
            onClick={() => setExpenseModalOpen(false)}
            className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>
        <form onSubmit={handleSaveExpense} className="space-y-3 p-5 text-xs">
          {expenseError && <p className="text-error">{expenseError}</p>}
          {(expensesData.staff ?? []).length > 0 && (
            <div>
              <label className="mb-1 block font-medium text-primary">Pick Staff (optional)</label>
              <select
                value={expenseForm.staffId}
                onChange={(e) => {
                  const picked = expensesData.staff.find((s) => s.id === e.target.value);
                  setExpenseForm((p) => ({
                    ...p,
                    staffId: e.target.value,
                    staffName: picked ? picked.name : p.staffName,
                    staffRole: picked ? picked.role : p.staffRole,
                  }));
                }}
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              >
                <option value="">— Type name below or pick staff —</option>
                {expensesData.staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-primary">Staff Name *</label>
              <input
                type="text"
                value={expenseForm.staffName}
                onChange={(e) => setExpenseForm((p) => ({ ...p, staffName: e.target.value }))}
                placeholder="e.g. Rahul Kumar"
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-primary">Role</label>
              <input
                type="text"
                value={expenseForm.staffRole}
                onChange={(e) => setExpenseForm((p) => ({ ...p, staffRole: e.target.value }))}
                placeholder="e.g. Waiter"
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-primary">Reason / Category</label>
              <input
                type="text"
                list="expense-categories-list"
                value={expenseForm.category}
                onChange={(e) => setExpenseForm((p) => ({ ...p, category: e.target.value }))}
                placeholder="e.g. Personal Expense"
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
              <datalist id="expense-categories-list">
                {(expensesData.categories ?? []).map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block font-medium text-primary">Amount (₹) *</label>
              <input
                type="number"
                min="1"
                step="any"
                value={expenseForm.amount}
                onChange={(e) => setExpenseForm((p) => ({ ...p, amount: e.target.value }))}
                placeholder="100"
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-primary">Note (optional)</label>
            <input
              type="text"
              value={expenseForm.note}
              onChange={(e) => setExpenseForm((p) => ({ ...p, note: e.target.value }))}
              placeholder="e.g. Urgent personal need"
              className={cx(inputBase, inputState(false), "h-10 px-3")}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-subtle pt-3">
            <Button variant="secondary" size="sm" onClick={() => setExpenseModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={savingExpense}>
              Save
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
