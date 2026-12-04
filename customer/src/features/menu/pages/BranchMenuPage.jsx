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
import SplashScreen from "../components/SplashScreen";
import useBranchMenu from "../hooks/useBranchMenu";
import { getDishPricing } from "../menuPricing";

const PAGE_BATCH_SIZE = 8;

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
  const [scrolledCategoryName, setScrolledCategoryName] = useState("");
  const [showFilterBar, setShowFilterBar] = useState(true);
  const [foodFilter, setFoodFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_BATCH_SIZE);
  const [detailItem, setDetailItem] = useState(null);
  const [splashDismissed, setSplashDismissed] = useState(false);

  const loadMoreRef = useRef(null);
  const lastScrollYRef = useRef(0);
  const sectionRefs = useRef(new Map());

  const dealsCount = useMemo(
    () =>
      items.filter(
        (it) => it.isCombo || getDishPricing(it).activeOffer,
      ).length,
    [items],
  );

  // Order items by category sort order so category sections flow sequentially
  const orderedItems = useMemo(() => {
    const orderMap = new Map(categories.map((c, idx) => [c.id, idx]));
    return [...items].sort((a, b) => {
      const aOrder = a.categoryId ? (orderMap.get(a.categoryId) ?? 999) : 999;
      const bOrder = b.categoryId ? (orderMap.get(b.categoryId) ?? 999) : 999;
      return aOrder - bOrder;
    });
  }, [items, categories]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orderedItems.filter((item) => {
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
  }, [orderedItems, activeTab, selectedCategoryId, foodFilter, search]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount],
  );
  const hasMore = visibleCount < filteredItems.length;

  // Group visible items by category for clear section labels while scrolling
  const groupedSections = useMemo(() => {
    const map = new Map();
    for (const item of visibleItems) {
      const key = item.categoryId || "__other__";
      const label = item.category || "Other Dishes";
      if (!map.has(key)) {
        map.set(key, { key, label, items: [] });
      }
      map.get(key).items.push(item);
    }
    return Array.from(map.values());
  }, [visibleItems]);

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

  // Track scroll direction (show filter bar on scroll up, hide on scroll down) + active category
  useEffect(() => {
    if (activeTab !== "menu" || groupedSections.length === 0) {
      setScrolledCategoryName("");
      setShowFilterBar(true);
      return undefined;
    }

    const updateActiveCategoryOnScroll = () => {
      const currentY = window.scrollY || 0;
      const delta = currentY - lastScrollYRef.current;

      if (currentY < 110) {
        setShowFilterBar(true);
      } else if (delta > 6) {
        setShowFilterBar(false);
      } else if (delta < -6) {
        setShowFilterBar(true);
      }
      lastScrollYRef.current = currentY;

      const stickyOffset = 150;
      let currentLabel = groupedSections[0]?.label || "";
      for (const section of groupedSections) {
        const el = sectionRefs.current.get(section.key);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= stickyOffset) {
          currentLabel = section.label;
        }
      }
      setScrolledCategoryName(currentLabel);
    };

    updateActiveCategoryOnScroll();
    window.addEventListener("scroll", updateActiveCategoryOnScroll, {
      passive: true,
    });
    return () =>
      window.removeEventListener("scroll", updateActiveCategoryOnScroll);
  }, [activeTab, groupedSections]);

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

  const showSplash =
    !splashDismissed && branch.splashScreen?.enabled !== false;

  return (
    <>
      {showSplash && (
        <SplashScreen
          splash={branch.splashScreen}
          restaurant={restaurant}
          branch={branch}
          onDismiss={() => setSplashDismissed(true)}
        />
      )}
      <div className="flex flex-col gap-4 pb-24">
      <BranchHeaderCard
        restaurant={restaurant}
        branch={branch}
        table={table}
        qrParams={qrParams}
      />

      {/* Compact Floating Category Pill (smoothly shown when scrolling down and filter bar hides) */}
      {activeTab === "menu" && scrolledCategoryName && (
        <div
          className={`pointer-events-none fixed inset-x-0 top-2 z-30 flex justify-center transition-all duration-300 ease-out ${
            !showFilterBar
              ? "translate-y-0 opacity-100"
              : "-translate-y-4 opacity-0"
          }`}
        >
          <div
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-black/10 px-4 py-1.5 text-xs shadow-md backdrop-blur-md"
            style={{ backgroundColor: "var(--cust-surface)" }}
          >
            <span className="opacity-70">Category:</span>
            <span
              className="rounded-full px-2.5 py-0.5 font-bold text-white"
              style={{ backgroundColor: "var(--cust-primary)" }}
            >
              {scrolledCategoryName}
            </span>
          </div>
        </div>
      )}

      {/* Smart Sticky Filter Bar (hides on scroll down, reappears on scroll up with transition) */}
      <div
        className={`sticky top-2 z-30 flex flex-col gap-2.5 rounded-3xl border border-black/10 p-3.5 shadow-sm backdrop-blur-md transition-all duration-300 ease-out ${
          showFilterBar
            ? "translate-y-0 opacity-100"
            : "pointer-events-none -translate-y-6 opacity-0"
        }`}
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

        {/* Live Scroll Category Indicator */}
        {activeTab === "menu" && scrolledCategoryName && (
          <div className="flex items-center justify-between border-t border-black/10 pt-2 text-[11px]">
            <span className="opacity-70">Currently viewing</span>
            <span
              className="rounded-full px-2.5 py-0.5 font-bold text-white"
              style={{ backgroundColor: "var(--cust-primary)" }}
            >
              {scrolledCategoryName}
            </span>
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
        <div className="flex flex-col gap-5">
          {groupedSections.map((section) => (
            <section
              key={section.key}
              ref={(el) => {
                if (el) sectionRefs.current.set(section.key, el);
                else sectionRefs.current.delete(section.key);
              }}
              className="flex flex-col gap-3"
            >
              {/* Category Crossing Label */}
              <div className="flex items-center gap-3 px-1">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: "var(--cust-primary)" }}
                />
                <h2 className="text-sm font-extrabold uppercase tracking-wider">
                  {section.label}
                </h2>
                <span className="rounded-full border border-black/15 px-2 py-0.5 text-[10px] font-semibold opacity-70">
                  {section.items.length}
                </span>
                <div className="h-px flex-1 bg-black/10" />
              </div>

              <div className="flex flex-col gap-3">
                {section.items.map((item) => (
                  <DishCard
                    key={item.id}
                    item={item}
                    onReadMore={(dish) => setDetailItem(dish)}
                  />
                ))}
              </div>
            </section>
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
    </>
  );
}
