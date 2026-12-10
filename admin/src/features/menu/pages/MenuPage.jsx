import { useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import useConfirm from "../../../hooks/useConfirm";
import cx from "../../../lib/cx";
import useAuth from "../../auth/hooks/useAuth";
import CategoryBentoTile from "../components/CategoryBentoTile";
import CategoryModal from "../components/CategoryModal";
import MenuImportModal from "../components/MenuImportModal";
import MenuItemCard from "../components/MenuItemCard";
import MenuItemFormModal from "../components/MenuItemFormModal";
import OffersCombosBentoTile from "../components/OffersCombosBentoTile";
import useMenu from "../hooks/useMenu";
import { getDisplayPricing } from "../menuPricing";

export default function MenuPage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const canManageMenu =
    user?.userType === "admin" ||
    user?.userType === "branch_manager" ||
    (!user?.userType && user?.role === "admin");
  const {
    branches,
    activeBranchId,
    selectBranch,
    categories,
    items,
    status,
    error,
    busyId,
    reload,
    seedDefaultCategories,
    saveCategory,
    deleteCategory,
    saveItem,
    toggleItemAvailability,
    deleteItem,
    bulkDeleteItems,
    searchDishImages,
    generateDishDescription,
    extractMenuFromFile,
    getAiModels,
    unlockAiModels,
    bulkImportMenu,
  } = useMenu();

  const [selectedCategoryId, setSelectedCategoryId] = useState("all");
  const [search, setSearch] = useState("");
  const [foodFilter, setFoodFilter] = useState("all");
  const [onlyDeals, setOnlyDeals] = useState(false);

  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  const [categoryModal, setCategoryModal] = useState({ open: false, initial: null });
  const [itemModal, setItemModal] = useState({
    open: false,
    initial: null,
    defaultCombo: false,
  });
  const [importOpen, setImportOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategoryId !== "all" && item.categoryId !== selectedCategoryId) {
        return false;
      }
      if (foodFilter !== "all" && item.foodType !== foodFilter) {
        return false;
      }
      if (onlyDeals && !item.isCombo && !getDisplayPricing(item).activeOffer) {
        return false;
      }
      if (q) {
        const hay = `${item.name} ${item.category ?? ""} ${item.description ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedCategoryId, foodFilter, onlyDeals, search]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedDefaultCategories();
    } finally {
      setSeeding(false);
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredItems.map((it) => it.id);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    setSelectedIds(allSelected ? [] : visibleIds);
  };

  const handleDeleteCategory = (cat) => {
    confirm({
      tone: "danger",
      title: `Delete "${cat.name}" category?`,
      message:
        "Dishes in this category won't be deleted, they will simply become uncategorized.",
      confirmLabel: "Delete category",
      loadingLabel: "Deleting…",
      onConfirm: () => deleteCategory(cat.id),
    });
  };

  const handleDeleteItem = (item) => {
    confirm({
      tone: "danger",
      title: `Delete "${item.name}"?`,
      message: "This dish and its uploaded photo will be permanently removed.",
      confirmLabel: "Delete dish",
      loadingLabel: "Deleting…",
      onConfirm: () => deleteItem(item.id),
    });
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    confirm({
      tone: "danger",
      title: `Delete ${count} selected ${count === 1 ? "dish" : "dishes"}?`,
      message: "All selected dishes and their uploaded photos will be permanently removed.",
      confirmLabel: `Delete ${count}`,
      loadingLabel: "Deleting…",
      onConfirm: async () => {
        await bulkDeleteItems(selectedIds);
        setSelectedIds([]);
        setSelectMode(false);
      },
    });
  };

  return (
    <>
      <PageHeader
        title="Menu"
        description="Build categories, customizable dishes, combo deals, and timed offers."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {branches.length > 1 && (
              <select
                value={activeBranchId}
                onChange={(e) => {
                  setSelectedCategoryId("all");
                  setSelectedIds([]);
                  selectBranch(e.target.value);
                }}
                aria-label="Select branch"
                className="h-9 rounded-full border border-subtle bg-card px-3 text-xs font-medium text-primary outline-none"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} {b.isMainBranch ? "(Main)" : ""}
                  </option>
                ))}
              </select>
            )}
            {canManageMenu && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setImportOpen(true)}
                >
                  Import Image / PDF
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setItemModal({ open: true, initial: null, defaultCombo: true })
                  }
                >
                  + Combo Deal
                </Button>
                <Button
                  size="sm"
                  onClick={() =>
                    setItemModal({ open: true, initial: null, defaultCombo: false })
                  }
                >
                  + Add Dish
                </Button>
              </>
            )}
          </div>
        }
      />

      {status === "loading" && (
        <DashboardCard className="flex items-center justify-center py-16">
          <div className="flex items-center gap-3 text-sm text-secondary">
            <Spinner size="md" />
            <span>Loading menu…</span>
          </div>
        </DashboardCard>
      )}

      {status === "error" && (
        <DashboardCard className="flex flex-col items-start gap-3">
          <p className="text-sm font-semibold text-error">Couldn&apos;t load menu</p>
          <p className="text-xs text-secondary">{error}</p>
          <Button variant="secondary" size="sm" onClick={reload}>
            Try again
          </Button>
        </DashboardCard>
      )}

      {status === "ready" && (
        <div className="flex flex-col gap-5">
          {/* Top Bento Row */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:gap-5">
            <CategoryBentoTile
              categories={categories}
              totalItems={items.length}
              selectedCategoryId={selectedCategoryId}
              onSelectCategory={(id) => {
                setSelectedCategoryId(id);
                setOnlyDeals(false);
              }}
              onAddCategory={() => setCategoryModal({ open: true, initial: null })}
              onEditCategory={(cat) => setCategoryModal({ open: true, initial: cat })}
              onDeleteCategory={handleDeleteCategory}
              onSeedDefaults={handleSeed}
              seeding={seeding}
              canManage={canManageMenu}
              className="xl:col-span-7"
            />

            <OffersCombosBentoTile
              items={items}
              canManage={canManageMenu}
              onCreateCombo={() =>
                setItemModal({ open: true, initial: null, defaultCombo: true })
              }
              onEditItem={(it) =>
                setItemModal({ open: true, initial: it, defaultCombo: false })
              }
              onFilterDeals={() => {
                setSelectedCategoryId("all");
                setOnlyDeals((v) => !v);
              }}
              className="xl:col-span-5"
            />
          </div>

          {/* Search & Dietary Filter Bar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-md">
              <Icon
                name="search"
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary"
              />
              <input
                type="search"
                value={search}
                placeholder="Search dishes, categories, or descriptions…"
                onChange={(e) => setSearch(e.target.value)}
                className={cx(inputBase, inputState(false), "h-11 pl-10 pr-4")}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {["all", "veg", "non_veg", "egg"].map((ft) => (
                <button
                  key={ft}
                  type="button"
                  onClick={() => setFoodFilter(ft)}
                  className={cx(
                    "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                    foodFilter === ft
                      ? "border-accent/50 bg-accent/15 text-accent"
                      : "border-subtle bg-card-2 text-secondary hover:text-primary",
                  )}
                >
                  {ft === "all"
                    ? "All types"
                    : ft === "non_veg"
                      ? "Non-Veg"
                      : ft.charAt(0).toUpperCase() + ft.slice(1)}
                </button>
              ))}
              {onlyDeals && (
                <button
                  type="button"
                  onClick={() => setOnlyDeals(false)}
                  className="rounded-full border border-success/40 bg-success/15 px-3 py-1.5 text-xs font-semibold text-success"
                >
                  Deals only ×
                </button>
              )}

              {canManageMenu && filteredItems.length > 0 && (
                <Button
                  variant={selectMode ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => {
                    setSelectMode((v) => !v);
                    setSelectedIds([]);
                  }}
                >
                  {selectMode ? "Done selecting" : "Select"}
                </Button>
              )}
            </div>
          </div>

          {selectMode && filteredItems.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/30 bg-accent/10 px-4 py-2.5">
              <div className="flex items-center gap-3">
                <Button variant="secondary" size="sm" onClick={toggleSelectAllVisible}>
                  {filteredItems.every((it) => selectedIds.includes(it.id))
                    ? "Unselect all"
                    : `Select all (${filteredItems.length})`}
                </Button>
                <span className="text-xs font-semibold text-primary">
                  {selectedIds.length} selected
                </span>
              </div>

              <Button
                variant="danger"
                size="sm"
                disabled={selectedIds.length === 0}
                onClick={handleBulkDelete}
              >
                Delete selected ({selectedIds.length})
              </Button>
            </div>
          )}

          {/* Menu Catalog Bento Grid */}
          {filteredItems.length === 0 ? (
            <DashboardCard className="flex flex-col items-center gap-3 py-14 text-center">
              <p className="text-base font-semibold text-primary">
                {items.length === 0
                  ? "Your menu is empty"
                  : "No dishes match these filters"}
              </p>
              <p className="max-w-md text-xs text-secondary">
                {items.length === 0
                  ? "Add your first dish with sizes, customizable toppings, and smart dish photo search."
                  : "Try clearing your search or switching category."}
              </p>
              {canManageMenu && items.length === 0 && (
                <Button
                  size="sm"
                  onClick={() =>
                    setItemModal({ open: true, initial: null, defaultCombo: false })
                  }
                >
                  + Add your first dish
                </Button>
              )}
            </DashboardCard>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:gap-5">
              {filteredItems.map((item) => (
                <MenuItemCard
                  key={item.id}
                  item={item}
                  busy={busyId === item.id}
                  selectable={canManageMenu && selectMode}
                  selected={selectedIds.includes(item.id)}
                  onToggleSelect={toggleSelect}
                  onEdit={
                    canManageMenu
                      ? (it) =>
                          setItemModal({ open: true, initial: it, defaultCombo: false })
                      : undefined
                  }
                  onDelete={canManageMenu ? handleDeleteItem : undefined}
                  onToggleAvailable={canManageMenu ? toggleItemAvailability : undefined}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {categoryModal.open && (
        <CategoryModal
          open={categoryModal.open}
          initial={categoryModal.initial}
          onClose={() => setCategoryModal({ open: false, initial: null })}
          onSave={saveCategory}
        />
      )}

      {itemModal.open && (
        <MenuItemFormModal
          open={itemModal.open}
          initial={itemModal.initial}
          defaultCombo={itemModal.defaultCombo}
          categories={categories}
          allItems={items}
          onClose={() =>
            setItemModal({ open: false, initial: null, defaultCombo: false })
          }
          onSave={saveItem}
          onSearchImages={searchDishImages}
          onGenerateDescription={generateDishDescription}
        />
      )}

      {importOpen && (
        <MenuImportModal
          open={importOpen}
          existingCategories={categories}
          onClose={() => setImportOpen(false)}
          onExtract={extractMenuFromFile}
          onLoadAiModels={getAiModels}
          onUnlockAiModels={unlockAiModels}
          onSearchImages={searchDishImages}
          onImport={bulkImportMenu}
        />
      )}
    </>
  );
}
