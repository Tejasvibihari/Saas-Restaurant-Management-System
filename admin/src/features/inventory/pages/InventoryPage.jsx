import { useCallback, useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import PageHeader from "../../../components/ui/PageHeader";
import SegmentedTabs from "../../../components/ui/SegmentedTabs";
import Spinner from "../../../components/ui/Spinner";
import useConfirm from "../../../hooks/useConfirm";
import useTheme from "../../../hooks/useTheme";
import cx from "../../../lib/cx";
import useAuth from "../../auth/hooks/useAuth";
import inventoryApi from "../api/inventoryApi";
import AutoLinkModal from "../components/AutoLinkModal";
import DishCostPanel from "../components/DishCostPanel";
import HistoryPanel from "../components/HistoryPanel";
import { EmptyState, Notice, TextInput } from "../components/InventoryShared";
import ItemFormModal from "../components/ItemFormModal";
import LinkDishesModal from "../components/LinkDishesModal";
import QuickAddModal from "../components/QuickAddModal";
import ShoppingListPanel from "../components/ShoppingListPanel";
import StaffCashPanel from "../components/StaffCashPanel";
import StockCountPanel from "../components/StockCountPanel";
import StockItemCard from "../components/StockItemCard";
import StockMoveModal from "../components/StockMoveModal";
import useInventory from "../hooks/useInventory";
import { categoryEmoji, formatCurrency } from "../inventoryConfig";

const TYPE_FILTERS = [
  { id: "all", title: "All types" },
  { id: "ingredient", title: "Ingredients" },
  { id: "packaged", title: "Packed items" },
  { id: "supply", title: "Supplies" },
];

function attentionRank(item) {
  if (item.isOutOfStock) return 0;
  if (item.isLowStock) return 1;
  if (item.isExpired) return 2;
  if (item.daysLeft !== null && item.daysLeft <= 3) return 3;
  return 4;
}

export default function InventoryPage() {
  const { user } = useAuth();
  const { isDark } = useTheme();
  const confirm = useConfirm();

  const isOwner = user?.userType === "admin" || (!user?.userType && user?.role === "admin");
  const canUpdate =
    isOwner ||
    user?.userType === "branch_manager" ||
    (Array.isArray(user?.permissions) && user.permissions.includes("inventory.update"));

  const inv = useInventory({ isOwner });
  const { overview, status, notice, flash, describeMenuSync, reload, branchParam } = inv;

  const [tab, setTab] = useState("stock");
  const [refreshKey, setRefreshKey] = useState(0);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [needsOnly, setNeedsOnly] = useState(false);
  const [pendingCash, setPendingCash] = useState(0);
  const [historyItem, setHistoryItem] = useState(null);

  const [itemModal, setItemModal] = useState({ open: false, item: null });
  const [moveModal, setMoveModal] = useState({ open: false, item: null, type: "restock" });
  const [linkItem, setLinkItem] = useState(null);
  const [autoLinkOpen, setAutoLinkOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const allItems = useMemo(() => overview?.items ?? [], [overview]);
  const summary = overview?.summary ?? {};
  const branches = overview?.branches ?? [];

  /** Every successful change: show message, refresh data, refresh side panels. */
  const afterChange = useCallback(
    (message, menuSync) => {
      const extra = describeMenuSync(menuSync);
      flash(extra ? `${message} ${extra}.` : message, "success");
      setRefreshKey((k) => k + 1);
      reload();
    },
    [describeMenuSync, flash, reload],
  );

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems
      .filter((i) => category === "all" || i.category === category)
      .filter((i) => typeFilter === "all" || i.itemType === typeFilter)
      .filter((i) => !needsOnly || attentionRank(i) < 4)
      .filter(
        (i) =>
          !q ||
          i.name.toLowerCase().includes(q) ||
          i.category.toLowerCase().includes(q) ||
          (i.supplierName || "").toLowerCase().includes(q),
      )
      .sort((a, b) => attentionRank(a) - attentionRank(b) || a.name.localeCompare(b.name));
  }, [allItems, category, needsOnly, search, typeFilter]);

  const usedCategories = useMemo(() => {
    const counts = new Map();
    for (const i of allItems) counts.set(i.category, (counts.get(i.category) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [allItems]);

  const needToBuy = (summary.lowStockCount ?? 0) + (summary.outOfStockCount ?? 0);

  const handleDelete = async (item) => {
    const ok = await confirm({
      title: `Remove “${item.name}”?`,
      message:
        item.linkedDishCount > 0
          ? `It will also be unlinked from ${item.linkedDishCount} dish(es). Past history is kept for reports.`
          : "It will disappear from your stock list. Past history is kept for reports.",
      confirmLabel: "Remove",
      destructive: true,
    });
    if (!ok) return;
    try {
      await inventoryApi.deleteItem(item.id);
      afterChange(`“${item.name}” removed.`);
    } catch (err) {
      flash(err?.message || "Couldn't remove item.", "error");
    }
  };

  const tabs = [
    { id: "stock", label: "My stock", icon: "inventory", count: allItems.length },
    { id: "buy", label: "To buy", icon: "cart", count: needToBuy + (summary.runningOutSoonCount ?? 0), tone: "warning" },
    { id: "count", label: "Daily count", icon: "clipboard" },
    { id: "cost", label: "Dish cost", icon: "utensils" },
    { id: "history", label: "History", icon: "clock" },
    { id: "cash", label: "Staff cash", icon: "user", count: pendingCash > 0 ? formatCurrency(pendingCash) : undefined, tone: "warning" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Stock"
        description="See what you have, what is running out and what to buy. Orders reduce stock automatically."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isOwner && branches.length > 1 && (
              <select
                value={inv.branchId}
                onChange={(e) => {
                  inv.setBranchId(e.target.value);
                  setHistoryItem(null);
                }}
                aria-label="Branch"
                style={{ colorScheme: isDark ? "dark" : "light" }}
                className={cx(inputBase, inputState(false), "h-11 w-auto min-w-[150px] px-3")}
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
                <Button variant="secondary" onClick={() => setQuickAddOpen(true)} leftIcon={<Icon name="sparkles" className="size-4" />}>
                  Quick add
                </Button>
                <Button onClick={() => setItemModal({ open: true, item: null })} leftIcon={<Icon name="plus" className="size-4" />}>
                  Add item
                </Button>
              </>
            )}
          </div>
        }
      />

      {notice && (
        <Notice tone={notice.tone} onClose={inv.clearNotice}>
          {notice.text}
        </Notice>
      )}

      {status === "loading" && !overview ? (
        <DashboardCard className="flex items-center justify-center gap-3 py-16 text-sm text-secondary">
          <Spinner /> Loading stock…
        </DashboardCard>
      ) : status === "error" && !overview ? (
        <DashboardCard padding="none">
          <EmptyState
            icon="alert"
            title="Couldn't load stock"
            action={<Button variant="secondary" onClick={reload}>Try again</Button>}
          >
            {inv.error}
          </EmptyState>
        </DashboardCard>
      ) : (
        <>
          {/* Summary */}
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <DashboardCard padding="sm" burst={false}>
              <p className="text-xs text-secondary">Items tracked</p>
              <p className="mt-1 text-2xl font-semibold text-primary tabular-nums">{summary.totalItems ?? 0}</p>
              <p className="mt-0.5 truncate text-[11px] text-secondary">{overview?.branch?.name}</p>
            </DashboardCard>
            <button type="button" onClick={() => setTab("buy")} className="text-left">
              <DashboardCard padding="sm" interactive className="h-full">
                <p className="text-xs text-secondary">Need to buy</p>
                <p className={cx("mt-1 text-2xl font-semibold tabular-nums", needToBuy > 0 ? "text-warning" : "text-success")}>
                  {needToBuy}
                </p>
                <p className="mt-0.5 text-[11px] text-secondary">
                  {summary.outOfStockCount ? `${summary.outOfStockCount} finished · ` : ""}Tap for list
                </p>
              </DashboardCard>
            </button>
            <DashboardCard padding="sm" burst={false}>
              <p className="text-xs text-secondary">Stock value</p>
              <p className="mt-1 text-2xl font-semibold text-primary tabular-nums">{formatCurrency(summary.totalStockValue)}</p>
              <p className="mt-0.5 text-[11px] text-secondary">At your buying price</p>
            </DashboardCard>
            <button
              type="button"
              onClick={() => (canUpdate ? setAutoLinkOpen(true) : undefined)}
              className="text-left"
            >
              <DashboardCard padding="sm" interactive={canUpdate} className="h-full">
                <p className="text-xs text-secondary">Auto-reducing with orders</p>
                <p className="mt-1 text-2xl font-semibold text-accent tabular-nums">
                  {summary.linkedCount ?? 0}
                  <span className="text-sm font-medium text-secondary"> / {summary.totalItems ?? 0}</span>
                </p>
                <p className="mt-0.5 text-[11px] text-secondary">{canUpdate ? "Tap to smart-link more" : "Items linked to menu"}</p>
              </DashboardCard>
            </button>
          </section>

          {/* Helpful nudges */}
          {canUpdate && (summary.unlinkedPackagedCount ?? 0) > 0 && (
            <Notice tone="info">
              <span className="text-primary">
                {summary.unlinkedPackagedCount} packed item{summary.unlinkedPackagedCount > 1 ? "s are" : " is"} not linked to the
                menu yet, so sales won't reduce {summary.unlinkedPackagedCount > 1 ? "them" : "it"}.
              </span>{" "}
              <button type="button" onClick={() => setAutoLinkOpen(true)} className="font-semibold text-accent underline-offset-2 hover:underline">
                Smart link now
              </button>
            </Notice>
          )}
          {(summary.expiringCount ?? 0) > 0 && (
            <Notice tone="warning">
              {summary.expiringCount} item{summary.expiringCount > 1 ? "s" : ""} expired or expiring within 3 days. Use them first.
            </Notice>
          )}

          <SegmentedTabs tabs={tabs} value={tab} onChange={setTab} />

          {tab === "stock" &&
            (allItems.length === 0 ? (
              <DashboardCard padding="lg">
                <div className="mx-auto max-w-2xl text-center">
                  <p className="text-lg font-semibold text-primary">Let's set up your stock</p>
                  <p className="mt-1 text-[13px] text-secondary">Three simple steps. After that, the app does the counting for you.</p>
                </div>
                <ol className="mx-auto mt-6 grid max-w-3xl gap-3 sm:grid-cols-3">
                  {[
                    { n: 1, title: "Add your items", text: "Tap Quick add for common items, or Add item for anything else." },
                    { n: 2, title: "Link to menu", text: "Tell us which dish uses which item. Packed drinks link in one tap." },
                    { n: 3, title: "Relax", text: "Every order reduces stock. You get alerts and a shopping list." },
                  ].map((s) => (
                    <li key={s.n} className="rounded-xl border border-subtle bg-card-2/50 p-4 text-left">
                      <span className="flex size-8 items-center justify-center rounded-full bg-accent text-sm font-semibold text-white">{s.n}</span>
                      <p className="mt-3 text-[14px] font-semibold text-primary">{s.title}</p>
                      <p className="mt-1 text-xs text-secondary">{s.text}</p>
                    </li>
                  ))}
                </ol>
                {canUpdate && (
                  <div className="mt-6 flex flex-wrap justify-center gap-2">
                    <Button variant="secondary" onClick={() => setQuickAddOpen(true)} leftIcon={<Icon name="sparkles" className="size-4" />}>
                      Quick add common items
                    </Button>
                    <Button onClick={() => setItemModal({ open: true, item: null })} leftIcon={<Icon name="plus" className="size-4" />}>
                      Add my first item
                    </Button>
                  </div>
                )}
              </DashboardCard>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[200px] flex-1">
                    <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary" />
                    <TextInput
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search items or supplier…"
                      className="pl-10"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setNeedsOnly((v) => !v)}
                    className={cx(
                      "inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition-colors",
                      needsOnly ? "border-warning bg-warning/15 text-warning" : "border-subtle bg-card-2 text-secondary hover:text-primary",
                    )}
                  >
                    <Icon name="alert" className="size-4" />
                    Needs attention
                  </button>
                </div>

                <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
                  {TYPE_FILTERS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTypeFilter(t.id)}
                      className={cx(
                        "h-9 shrink-0 rounded-full border px-3.5 text-[13px] font-semibold",
                        typeFilter === t.id ? "border-accent bg-accent text-white" : "border-subtle bg-card-2 text-secondary",
                      )}
                    >
                      {t.title}
                    </button>
                  ))}
                  <span className="mx-1 w-px shrink-0 bg-subtle" aria-hidden="true" />
                  {[["all", allItems.length], ...usedCategories].map(([c, count]) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCategory(c)}
                      className={cx(
                        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium",
                        category === c ? "border-accent bg-accent/15 text-primary" : "border-subtle bg-card-2 text-secondary",
                      )}
                    >
                      {c !== "all" && <span aria-hidden="true">{categoryEmoji(c)}</span>}
                      {c === "all" ? "All categories" : c}
                      <span className="text-[11px] opacity-70">{count}</span>
                    </button>
                  ))}
                </div>

                {items.length === 0 ? (
                  <DashboardCard padding="none">
                    <EmptyState icon="search" title="No items match">
                      Try another search or clear the filters.
                    </EmptyState>
                  </DashboardCard>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {items.map((item) => (
                      <StockItemCard
                        key={item.id}
                        item={item}
                        canUpdate={canUpdate}
                        onMove={(type) => setMoveModal({ open: true, item, type })}
                        onEdit={() => setItemModal({ open: true, item })}
                        onLink={() => setLinkItem(item)}
                        onDelete={() => handleDelete(item)}
                        onHistory={() => {
                          setHistoryItem(item);
                          setTab("history");
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            ))}

          {tab === "buy" && (
            <ShoppingListPanel branchParam={branchParam} canUpdate={canUpdate} refreshKey={refreshKey} onChanged={afterChange} />
          )}
          {tab === "count" && <StockCountPanel items={allItems} canUpdate={canUpdate} onChanged={afterChange} />}
          {tab === "cost" && <DishCostPanel branchParam={branchParam} refreshKey={refreshKey} />}
          {tab === "history" && (
            <HistoryPanel
              branchParam={branchParam}
              refreshKey={refreshKey}
              focusItem={historyItem}
              onClearFocus={() => setHistoryItem(null)}
            />
          )}
          {/* Staff cash stays mounted so the tab badge shows the pending amount. */}
          <div hidden={tab !== "cash"}>
            <StaffCashPanel
              branchParam={branchParam}
              canUpdate={canUpdate}
              onPendingChange={setPendingCash}
            />
          </div>
        </>
      )}

      <ItemFormModal
        open={itemModal.open}
        item={itemModal.item}
        categories={overview?.categories}
        branchParam={branchParam}
        onClose={() => setItemModal({ open: false, item: null })}
        onSaved={(message, meta) => {
          setItemModal({ open: false, item: null });
          afterChange(
            meta?.isNew && meta.itemType !== "supply"
              ? `${message} Tip: use “⋯ → Link to menu dishes” so orders reduce it automatically.`
              : message,
          );
        }}
      />
      <StockMoveModal
        open={moveModal.open}
        item={moveModal.item}
        type={moveModal.type}
        onClose={() => setMoveModal({ open: false, item: null, type: "restock" })}
        onSaved={(message, menuSync) => {
          setMoveModal({ open: false, item: null, type: "restock" });
          afterChange(message, menuSync);
        }}
      />
      <LinkDishesModal
        open={Boolean(linkItem)}
        item={linkItem}
        onClose={() => setLinkItem(null)}
        onSaved={(message, menuSync) => {
          setLinkItem(null);
          afterChange(message, menuSync);
        }}
      />
      <AutoLinkModal
        open={autoLinkOpen}
        branchParam={branchParam}
        onClose={() => setAutoLinkOpen(false)}
        onSaved={(message, menuSync) => {
          setAutoLinkOpen(false);
          afterChange(message, menuSync);
        }}
      />
      <QuickAddModal
        open={quickAddOpen}
        existingNames={allItems.map((i) => i.name)}
        branchParam={branchParam}
        onClose={() => setQuickAddOpen(false)}
        onSaved={(message) => {
          setQuickAddOpen(false);
          afterChange(message);
        }}
      />
    </div>
  );
}
