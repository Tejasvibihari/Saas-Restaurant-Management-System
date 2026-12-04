import { useEffect, useMemo, useRef, useState } from "react";
import Button from "../../../components/ui/Button";
import Card from "../../../components/ui/Card";
import Icon from "../../../components/ui/Icon";
import { LoadingScreen } from "../../../components/ui/Spinner";
import BottomNav from "../components/BottomNav";
import BranchHeaderCard from "../components/BranchHeaderCard";
import DishCard from "../components/DishCard";
import DishDetailModal from "../components/DishDetailModal";
import QrMissingState from "../components/QrMissingState";
import useBranchMenu from "../hooks/useBranchMenu";
import { getDishPricing } from "../menuPricing";

const PAGE_BATCH_SIZE = 6;

const FOOD_FILTERS = [
  { id: "all", label: "All" },
  { id: "veg", label: "Veg" },
  { id: "non_veg", label: "Non-Veg" },
  { id: "egg", label: "Egg" },
];

export default function BranchMenuPage() {
  const {
    qrParams,
    status,
    error,
    restaurant,
    branch,
    table,
    categories,
    items,
  } = useBranchMenu();

  const [activeTab, setActiveTab] = useState("menu"); // menu | deals
  const [selectedCategoryId, setSelectedCategoryId] = useState("all");
  const [foodFilter, setFoodFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_BATCH_SIZE);
  const [detailItem, setDetailItem] = useState(null);

  const loadMoreRef = useRef(null);

  const dealsCount = useMemo(
    () =>
      items.filter(
        (it) => it.isCombo || getDishPricing(it).activeOffer,
      ).length,
    [items],
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (activeTab === "deals") {
        if (!item.isCombo && !getDishPricing(item).activeOffer) return false;
      } else if (
        selectedCategoryId !== "all" &&
        item.categoryId !== selectedCategoryId
      ) {
        return false;
      }

      if (foodFilter !== "all" && item.foodType !== foodFilter) {
        return false;
      }

      if (q) {
        const hay = `${item.name} ${item.category ?? ""} ${item.description ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, activeTab, selectedCategoryId, foodFilter, search]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount],
  );
  const hasMore = visibleCount < filteredItems.length;

  // Reset incremental scroll batch when filters/tab change
  useEffect(() => {
    setVisibleCount(PAGE_BATCH_SIZE);
  }, [activeTab, selectedCategoryId, foodFilter, search]);

  // Progressive infinite scroll via IntersectionObserver
  useEffect(() => {
    if (!hasMore || !loadMoreRef.current) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) =>
            Math.min(filteredItems.length, prev + PAGE_BATCH_SIZE),
          );
        }
      },
      { rootMargin: "120px" },
    );
    observer.observe(loadMoreRef.current);
    return () => observer.disconnect();
  }, [hasMore, filteredItems.length]);

  if (status === "missing") {
    return <QrMissingState />;
  }

  if (status === "invalid") {
    return <QrMissingState reason={error} />;
  }

  if (status === "loading") {
    return <LoadingScreen message="Unlocking branch menu…" />;
  }

  if (!branch) return null;

  return (
    <div className="flex flex-col gap-4 pb-24">
      <BranchHeaderCard
        restaurant={restaurant}
        branch={branch}
        table={table}
        qrParams={qrParams}
      />

      {/* Sticky Top Category & Search Filter Bar */}
      <div
        className="sticky top-2 z-30 flex flex-col gap-3 rounded-3xl border border-black/10 p-4 shadow-sm backdrop-blur-md"
        style={{ backgroundColor: "var(--cust-surface)" }}
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Icon
              name="search"
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 opacity-50"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes, combos, or categories…"
              className="h-10 w-full rounded-full border border-black/15 bg-transparent pl-10 pr-4 text-xs outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FOOD_FILTERS.map((f) => {
              const active = foodFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFoodFilter(f.id)}
                  style={
                    active
                      ? { backgroundColor: "var(--cust-primary)", color: "#ffffff" }
                      : undefined
                  }
                  className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                    active ? "border-transparent" : "border-black/15 opacity-75"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Category Filter Pills (shown in Menu tab) */}
        {activeTab === "menu" && categories.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategoryId("all")}
              style={
                selectedCategoryId === "all"
                  ? { backgroundColor: "var(--cust-secondary)", color: "#ffffff" }
                  : undefined
              }
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedCategoryId === "all"
                  ? "border-transparent"
                  : "border-black/15 opacity-80"
              }`}
            >
              All ({items.length})
            </button>
            {categories.map((cat) => {
              const active = selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  style={
                    active
                      ? {
                          backgroundColor: "var(--cust-secondary)",
                          color: "#ffffff",
                        }
                      : undefined
                  }
                  className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active ? "border-transparent" : "border-black/15 opacity-80"
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Menu / Deals List */}
      {filteredItems.length === 0 ? (
        <Card className="text-center">
          <p className="text-sm font-bold">
            {activeTab === "deals"
              ? "No active deals or combos right now"
              : "No dishes match your filter"}
          </p>
          <p className="mt-1 text-xs opacity-70">
            Try clearing your search or switching categories.
          </p>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {visibleItems.map((item) => (
            <DishCard
              key={item.id}
              item={item}
              onReadMore={(dish) => setDetailItem(dish)}
            />
          ))}

          {hasMore && (
            <div ref={loadMoreRef} className="flex justify-center py-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setVisibleCount((prev) =>
                    Math.min(filteredItems.length, prev + PAGE_BATCH_SIZE),
                  )
                }
              >
                Load more dishes ({filteredItems.length - visibleItems.length} left)
              </Button>
            </div>
          )}
        </div>
      )}

      <BottomNav
        activeTab={activeTab}
        onChangeTab={(tab) => setActiveTab(tab)}
        dealsCount={dealsCount}
      />

      <DishDetailModal
        item={detailItem}
        onClose={() => setDetailItem(null)}
      />
    </div>
  );
}
