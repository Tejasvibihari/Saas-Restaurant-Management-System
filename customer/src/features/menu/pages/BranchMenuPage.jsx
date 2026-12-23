import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import Card from "../../../components/ui/Card";
import Icon from "../../../components/ui/Icon";
import Spinner, { LoadingScreen } from "../../../components/ui/Spinner";
import useToast from "../../../hooks/useToast";
import { trackEvent, trackScan } from "../../../lib/analytics";
import {
  addCartItem,
  clearCartForToken,
  saveCustomerProfile,
  updateCartItemQty,
} from "../../../store/cartSlice";
import ActiveOrderPanel from "../components/ActiveOrderPanel";
import BottomNav from "../components/BottomNav";
import BranchHeaderCard from "../components/BranchHeaderCard";
import CartModal from "../components/CartModal";
import DishCard from "../components/DishCard";
import DishDetailModal from "../components/DishDetailModal";
import FloatingCartBar from "../components/FloatingCartBar";
import FoodMark from "../components/FoodMark";
import MenuJumpButton from "../components/MenuJumpButton";
import QrMissingState from "../components/QrMissingState";
import SplashScreen from "../components/SplashScreen";
import useBranchMenu from "../hooks/useBranchMenu";
import { applyOfferPrice, getDishPricing } from "../menuPricing";

const PAGE_BATCH_SIZE = 12;
// One shared empty cart: a new [] on every store update re-rendered the page.
const EMPTY_CART = [];

// Tap to show only that kind of dish, tap again to show everything.
const FOOD_FILTERS = [
  { id: "veg", label: "Veg" },
  { id: "egg", label: "Egg" },
  { id: "non_veg", label: "Non-veg" },
];

export default function BranchMenuPage() {
  const { showToast } = useToast();
  const {
    qrParams,
    status,
    error,
    restaurant,
    branch,
    table,
    categories,
    items,
    activeOrder,
    requiresLocation,
    locationState,
    requestLocation,
    placeOrder,
    submitPayment,
    cancelOrder,
    startNewSession,
  } = useBranchMenu();

  const [activeTab, setActiveTab] = useState("menu"); // menu | deals | order
  const [scrolledCategory, setScrolledCategory] = useState({ key: "", label: "" });
  const scrolledCategoryName = scrolledCategory.label;
  const [jumpTarget, setJumpTarget] = useState("");
  const [showFilterBar, setShowFilterBar] = useState(true);
  const [foodFilter, setFoodFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_BATCH_SIZE);
  const dispatch = useDispatch();
  const [detailItem, setDetailItem] = useState(null);
  const [splashDismissed, setSplashDismissed] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  const cart = useSelector(
    (state) => state.cart.itemsByToken[qrParams.token] ?? EMPTY_CART,
  );
  const savedProfile = useSelector((state) => state.cart.profile);

  const loadMoreRef = useRef(null);
  const lastScrollYRef = useRef(0);
  const sectionRefs = useRef(new Map());

  // Counted only once the menu opened, so an expired QR code is not a scan.
  useEffect(() => {
    if (status === "ready") trackScan(qrParams.token);
  }, [status, qrParams.token]);

  const openDish = useCallback(
    (dish) => {
      setDetailItem(dish);
      trackEvent(qrParams.token, "dish_view", dish.id);
    },
    [qrParams.token],
  );

  const dealsCount = useMemo(
    () =>
      items.filter((it) => it.isCombo || getDishPricing(it).activeOffer).length,
    [items],
  );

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
      }

      if (foodFilter !== "all" && (item.foodType || "veg") !== foodFilter) {
        return false;
      }

      if (q) {
        const hay = `${item.name} ${item.category ?? ""} ${item.description ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orderedItems, activeTab, foodFilter, search]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount],
  );
  const hasMore = visibleCount < filteredItems.length;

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

  // Every category with its dish count and where it starts, for the "Menu" button.
  const jumpSections = useMemo(() => {
    const list = [];
    const byKey = new Map();
    filteredItems.forEach((item, index) => {
      const key = item.categoryId || "__other__";
      if (!byKey.has(key)) {
        const entry = { key, label: item.category || "Other Dishes", count: 0, start: index };
        byKey.set(key, entry);
        list.push(entry);
      }
      byKey.get(key).count += 1;
    });
    return list;
  }, [filteredItems]);

  useEffect(() => {
    setVisibleCount(PAGE_BATCH_SIZE);
  }, [activeTab, foodFilter, search]);

  const jumpToSection = useCallback(
    (key) => {
      const target = jumpSections.find((s) => s.key === key);
      if (!target) return;
      // Make sure the whole category is on the page before scrolling to it.
      setVisibleCount((n) => Math.max(n, target.start + target.count + PAGE_BATCH_SIZE));
      setJumpTarget(key);
    },
    [jumpSections],
  );

  useEffect(() => {
    if (!jumpTarget) return;
    const el = sectionRefs.current.get(jumpTarget);
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 12;
    window.scrollTo({ top, behavior: "smooth" });
    setJumpTarget("");
  }, [jumpTarget, groupedSections]);

  // Seamless automatic infinite scroll (IntersectionObserver + scroll bottom check)
  useEffect(() => {
    if (!hasMore) return undefined;

    const loadNextBatch = () => {
      setVisibleCount((prev) =>
        Math.min(filteredItems.length, prev + PAGE_BATCH_SIZE),
      );
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadNextBatch();
        }
      },
      { rootMargin: "450px" },
    );

    if (loadMoreRef.current) {
      observer.observe(loadMoreRef.current);
    }

    const onScroll = () => {
      if (
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 450
      ) {
        loadNextBatch();
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, [hasMore, filteredItems.length]);

  useEffect(() => {
    if (activeTab !== "menu" || groupedSections.length === 0) {
      setScrolledCategory({ key: "", label: "" });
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
      let current = groupedSections[0];
      for (const section of groupedSections) {
        const el = sectionRefs.current.get(section.key);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= stickyOffset) {
          current = section;
        }
      }
      setScrolledCategory((prev) =>
        prev.key === current?.key ? prev : { key: current?.key || "", label: current?.label || "" },
      );
    };

    updateActiveCategoryOnScroll();
    window.addEventListener("scroll", updateActiveCategoryOnScroll, {
      passive: true,
    });
    return () =>
      window.removeEventListener("scroll", updateActiveCategoryOnScroll);
  }, [activeTab, groupedSections]);

  const addToCart = useCallback(
    (entry) => {
      dispatch(addCartItem({ token: qrParams.token, item: entry }));
      trackEvent(qrParams.token, "add_to_cart", entry.menuItemId);
      showToast({
        tone: "success",
        title: `Added ${entry.name}`,
        message: "Tap the floating cart bar to place your order.",
        duration: 2200,
      });
    },
    [dispatch, qrParams.token, showToast],
  );

  const handleQuickAdd = useCallback((item) => {
    const defVariant =
      item.variants?.find((v) => v.isDefault) ?? item.variants?.[0] ?? null;
    const basePrice = defVariant ? Number(defVariant.price) || 0 : Number(item.price) || 0;
    const unitPrice = applyOfferPrice(basePrice, item.discount);

    addToCart({
      menuItemId: item.id,
      name: item.name,
      foodType: item.foodType,
      variantName: defVariant?.name || "",
      customizations: [],
      unitPrice,
      quantity: 1,
      notes: "",
    });
  }, [addToCart]);

  const updateCartQty = useCallback(
    (cartKey, nextQty) => {
      dispatch(
        updateCartItemQty({
          token: qrParams.token,
          cartKey,
          quantity: nextQty,
        }),
      );
    },
    [dispatch, qrParams.token],
  );

  // How many of each dish are in the cart (all sizes / add-ons together).
  const qtyByItem = useMemo(() => {
    const map = new Map();
    for (const it of cart) map.set(it.menuItemId, (map.get(it.menuItemId) ?? 0) + it.quantity);
    return map;
  }, [cart]);

  const cartRef = useRef(cart);
  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);
  const handleDecrementItem = useCallback(
    (item) => {
      const matches = cartRef.current.filter((it) => it.menuItemId === item.id);
      const target = matches[matches.length - 1];
      if (target) updateCartQty(target.cartKey, target.quantity - 1);
    },
    [updateCartQty],
  );

  const handlePlaceOrder = async (payload) => {
    if (payload.customerName || payload.customerPhone) {
      dispatch(
        saveCustomerProfile({
          name: payload.customerName,
          phone: payload.customerPhone,
        }),
      );
    }
    const res = await placeOrder(payload);
    // Adding dishes to an open order is not a new order.
    if (!res?.isUpdate) trackEvent(qrParams.token, "order_placed");
    dispatch(clearCartForToken(qrParams.token));
    setActiveTab("order");
    showToast({
      tone: "success",
      title: res?.isUpdate ? "Items added to order!" : "Order sent to kitchen!",
      message: `Order ${res?.order?.orderNumber || ""} is now ${res?.order?.status || "placed"}.`,
    });
  };

  if (status === "missing") return <QrMissingState />;
  if (status === "invalid") return <QrMissingState reason={error} />;
  if (status === "loading") return <LoadingScreen message="Unlocking branch menu…" />;
  if (!branch) return null;

  const orderingEnabled = branch.orderSettings?.orderingEnabled !== false;
  const cartCount = cart.reduce((sum, it) => sum + it.quantity, 0);
  const cartTotal = cart.reduce((sum, it) => sum + it.unitPrice * it.quantity, 0);

  const showSplash = !splashDismissed && branch.splashScreen?.enabled !== false;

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

      <div className="flex flex-col gap-4 pb-32">
        <BranchHeaderCard
          restaurant={restaurant}
          branch={branch}
          table={table}
          qrParams={qrParams}
        />

        {/* Active Order Quick Banner */}
        {activeOrder && activeTab !== "order" && (
          <button
            type="button"
            onClick={() => setActiveTab("order")}
            className="flex items-center justify-between rounded-2xl border border-black/10 px-4 py-2.5 text-left text-xs shadow-sm"
            style={{ backgroundColor: "var(--cust-surface)" }}
          >
            <span>
              Active Order <strong className="font-bold">{activeOrder.orderNumber}</strong>{" "}
              · <span className="capitalize">{activeOrder.status}</span>
            </span>
            <span className="font-bold" style={{ color: "var(--cust-primary)" }}>
              Track / Pay →
            </span>
          </button>
        )}

        {activeTab === "order" && activeOrder ? (
          <ActiveOrderPanel
            order={activeOrder}
            branch={branch}
            onAddMoreItems={() => setActiveTab("menu")}
            onSubmitPayment={submitPayment}
            onCancelOrder={async (orderId) => {
              await cancelOrder(orderId);
              setActiveTab("menu");
            }}
            onStartNewSession={() => {
              startNewSession();
              setActiveTab("menu");
            }}
          />
        ) : (
          <>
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

            <div
              className={`sticky top-2 z-30 flex flex-col gap-2.5 rounded-3xl border border-black/10 p-3.5 shadow-sm backdrop-blur-md transition-all duration-300 ease-out ${
                showFilterBar
                  ? "translate-y-0 opacity-100"
                  : "pointer-events-none -translate-y-6 opacity-0"
              }`}
              style={{ backgroundColor: "var(--cust-surface)" }}
            >
              <div className="flex flex-col gap-2">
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

              </div>

              <div className="flex gap-2 overflow-x-auto pb-0.5">
                {FOOD_FILTERS.map((f) => {
                  const active = foodFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFoodFilter(active ? "all" : f.id)}
                      className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active ? "" : "border-black/15"
                      }`}
                      style={
                        active
                          ? {
                              borderColor: "var(--cust-primary)",
                              backgroundColor: "color-mix(in srgb, var(--cust-primary) 10%, transparent)",
                            }
                          : undefined
                      }
                    >
                      <FoodMark type={f.id} />
                      {f.label}
                      {active && <Icon name="close" className="size-3 opacity-70" />}
                    </button>
                  );
                })}
              </div>
            </div>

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
                    className="rounded-3xl border border-black/10 px-4 pt-4 shadow-sm"
                    style={{ backgroundColor: "var(--cust-surface)" }}
                  >
                    <h2 className="flex items-baseline justify-between gap-3 text-lg font-bold">
                      {section.label}
                      <span className="text-xs font-medium opacity-55">
                        {jumpSections.find((j) => j.key === section.key)?.count ??
                          section.items.length}{" "}
                        items
                      </span>
                    </h2>

                    <div className="flex flex-col">
                      {section.items.map((item) => (
                        <DishCard
                          key={item.id}
                          item={item}
                          orderingEnabled={orderingEnabled}
                          cartQty={qtyByItem.get(item.id) ?? 0}
                          onReadMore={openDish}
                          onQuickAdd={handleQuickAdd}
                          onIncrement={handleQuickAdd}
                          onDecrement={handleDecrementItem}
                        />
                      ))}
                    </div>
                  </section>
                ))}

                {hasMore && (
                  <div
                    ref={loadMoreRef}
                    className="flex items-center justify-center gap-2 py-4 text-xs opacity-70"
                  >
                    <Spinner size="sm" />
                    <span>Loading more dishes…</span>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {activeTab === "menu" && (
          <MenuJumpButton
            sections={jumpSections}
            activeKey={scrolledCategory.key}
            onJump={jumpToSection}
            raised={cartCount > 0}
          />
        )}

        <FloatingCartBar
          count={cartCount}
          total={cartTotal}
          onOpenCart={() => setCartOpen(true)}
        />

        <BottomNav
          activeTab={activeTab}
          onChangeTab={(tab) => setActiveTab(tab)}
          dealsCount={dealsCount}
          hasActiveOrder={Boolean(activeOrder)}
        />

        <DishDetailModal
          item={detailItem}
          orderingEnabled={orderingEnabled}
          onAddToCart={addToCart}
          onClose={() => setDetailItem(null)}
        />

        <CartModal
          open={cartOpen}
          qrToken={qrParams.token}
          cart={cart}
          activeOrder={activeOrder}
          savedProfile={savedProfile}
          requiresLocation={requiresLocation}
          locationState={locationState}
          onRequestLocation={requestLocation}
          onUpdateQty={updateCartQty}
          onClear={() => dispatch(clearCartForToken(qrParams.token))}
          onPlaceOrder={handlePlaceOrder}
          onClose={() => setCartOpen(false)}
        />
      </div>
    </>
  );
}
