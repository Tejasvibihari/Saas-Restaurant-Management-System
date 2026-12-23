import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Spinner from "../../../components/ui/Spinner";
import { resolveMediaUrl } from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import { getDisplayPrice, formatCurrency } from "../posMenuUtils";

/*
 * Take Order menu: dishes grouped by category with a floating "Menu" button
 * that jumps to a category (item counts shown), and Veg / Egg / Non-veg filters.
 *
 * Built to stay fast on big menus: rows render in batches as you scroll,
 * photos load lazily, and each row is memoised so typing in the cart (guest
 * name, phone, note) or adding one dish does not redraw the whole menu.
 */

const BATCH = 30;
const POPULAR_LIMIT = 6;

const FOOD_FILTERS = [
  { id: "veg", label: "Veg", color: "#16a34a" },
  { id: "egg", label: "Egg", color: "#d97706" },
  { id: "non_veg", label: "Non-veg", color: "#dc2626" },
];
const FOOD_COLORS = { veg: "#16a34a", egg: "#d97706", non_veg: "#dc2626" };

function FoodMark({ type }) {
  const color = FOOD_COLORS[type] ?? FOOD_COLORS.veg;
  return (
    <span
      aria-label={type === "non_veg" ? "Non-veg" : type === "egg" ? "Egg" : "Veg"}
      className="flex size-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] bg-white"
      style={{ borderColor: color }}
    >
      {type === "non_veg" ? (
        <span
          className="size-0 border-x-[4px] border-b-[7px] border-x-transparent"
          style={{ borderBottomColor: color }}
        />
      ) : (
        <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
      )}
    </span>
  );
}

const DishRow = memo(function DishRow({ item, qty, onAdd, onRemove }) {
  const price = getDisplayPrice(item);
  const imgSrc = resolveMediaUrl(item.imageUrl);
  const customisable =
    (item.variants?.length ?? 0) > 0 || (item.customizationGroups?.length ?? 0) > 0;

  return (
    <div className="flex items-start gap-3 border-b border-subtle py-3.5 last:border-b-0">
      <div className="relative size-[72px] shrink-0 overflow-hidden rounded-xl bg-card-2">
        {imgSrc ? (
          <img
            src={imgSrc}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-secondary">
            <Icon name="utensils" className="size-6 opacity-50" />
          </div>
        )}
        <span className="absolute left-1 top-1">
          <FoodMark type={item.foodType} />
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm font-semibold leading-snug text-primary">
          {item.name}
        </p>
        <p className="mt-1 text-sm font-bold text-primary">{formatCurrency(price)}</p>
        {item.orderCount > 0 && (
          <p className="mt-0.5 text-[11px] text-secondary">Ordered {item.orderCount}× recently</p>
        )}
      </div>

      <div className="flex w-[92px] shrink-0 flex-col items-center gap-1">
        {qty === 0 ? (
          <button
            type="button"
            onClick={() => onAdd(item)}
            aria-label={`Add ${item.name}`}
            className="relative h-9 w-full rounded-lg border border-success/60 bg-success/10 text-sm font-bold uppercase tracking-wide text-success transition-colors hover:bg-success/20 active:scale-[0.97]"
          >
            Add
            <span className="absolute right-1.5 top-0.5 text-[11px] leading-none">+</span>
          </button>
        ) : (
          <div className="flex h-9 w-full items-center justify-between overflow-hidden rounded-lg bg-accent text-white">
            <button
              type="button"
              aria-label={`Remove one ${item.name}`}
              onClick={() => onRemove(item.id)}
              className="flex h-full w-8 items-center justify-center text-lg font-bold hover:bg-black/10"
            >
              −
            </button>
            <span aria-live="polite" className="text-sm font-bold">
              {qty}
            </span>
            <button
              type="button"
              aria-label={`Add one more ${item.name}`}
              onClick={() => onAdd(item)}
              className="flex h-full w-8 items-center justify-center text-lg font-bold hover:bg-black/10"
            >
              +
            </button>
          </div>
        )}
        {customisable && <span className="text-[10px] text-secondary">customisable</span>}
      </div>
    </div>
  );
});

function PosMenu({
  items,
  categories,
  loading,
  error,
  onRetry,
  qtyByItem,
  onAdd,
  onRemove,
  raiseMenuButton = false,
}) {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [foodFilter, setFoodFilter] = useState("");
  const [renderLimit, setRenderLimit] = useState(BATCH);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpTarget, setJumpTarget] = useState("");
  const sentinelRef = useRef(null);
  const sectionRefs = useRef(new Map());

  // Sections: "Most ordered" first, then each category in menu order.
  const sections = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const visible = items.filter((item) => {
      if (foodFilter && (item.foodType || "veg") !== foodFilter) return false;
      if (!q) return true;
      return `${item.name} ${item.category} ${item.description}`.toLowerCase().includes(q);
    });

    if (q) {
      return visible.length
        ? [{ key: "__search__", label: `Results for "${deferredSearch.trim()}"`, items: visible }]
        : [];
    }

    const out = [];
    const popular = visible
      .filter((it) => it.orderCount > 0)
      .sort((a, b) => b.orderCount - a.orderCount)
      .slice(0, POPULAR_LIMIT);
    if (popular.length >= 3) out.push({ key: "__popular__", label: "Most ordered", items: popular });

    const byCategory = new Map();
    for (const it of visible) {
      const key = it.categoryId || "__other__";
      if (!byCategory.has(key)) byCategory.set(key, []);
      byCategory.get(key).push(it);
    }
    for (const cat of categories) {
      const list = byCategory.get(cat.id);
      if (list?.length) {
        out.push({ key: cat.id, label: cat.name, items: list });
        byCategory.delete(cat.id);
      }
    }
    for (const [key, list] of byCategory) {
      out.push({ key, label: list[0]?.category || "Other dishes", items: list });
    }
    return out;
  }, [items, categories, deferredSearch, foodFilter]);

  // How many rows sit before each section, to know what must be rendered for a jump.
  const offsets = useMemo(() => {
    const map = new Map();
    let n = 0;
    for (const s of sections) {
      map.set(s.key, n);
      n += s.items.length;
    }
    return { map, total: n };
  }, [sections]);

  // A new search, filter or menu starts again from the first batch.
  const [listKey, setListKey] = useState({ deferredSearch, foodFilter, items });
  if (
    listKey.deferredSearch !== deferredSearch ||
    listKey.foodFilter !== foodFilter ||
    listKey.items !== items
  ) {
    setListKey({ deferredSearch, foodFilter, items });
    setRenderLimit(BATCH);
  }

  // Render the next batch as the end of the list comes near.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || renderLimit >= offsets.total) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) setRenderLimit((n) => n + BATCH);
      },
      { rootMargin: "600px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [renderLimit, offsets.total]);

  // Scroll once the chosen category is on the page.
  useEffect(() => {
    if (!jumpTarget) return;
    const el = sectionRefs.current.get(jumpTarget);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      setJumpTarget("");
    }
  }, [jumpTarget, renderLimit]);

  const jumpTo = (key) => {
    const start = offsets.map.get(key) ?? 0;
    const section = sections.find((s) => s.key === key);
    setRenderLimit((n) => Math.max(n, start + (section?.items.length ?? 0) + BATCH));
    setJumpTarget(key);
    setJumpOpen(false);
  };

  let remaining = renderLimit;
  const rendered = [];
  for (const section of sections) {
    if (remaining <= 0) break;
    const slice = section.items.slice(0, remaining);
    remaining -= slice.length;
    rendered.push({ ...section, items: slice });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Icon
          name="search"
          className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary"
        />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search dishes…"
          className={cx(inputBase, inputState(false), "h-11 pl-10 pr-4")}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {FOOD_FILTERS.map((f) => {
          const active = foodFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFoodFilter(active ? "" : f.id)}
              className={cx(
                "flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
                active
                  ? "border-accent bg-accent/15 text-primary"
                  : "border-subtle bg-card text-secondary hover:text-primary",
              )}
            >
              <FoodMark type={f.id} />
              {f.label}
              {active && <Icon name="close" className="size-3" />}
            </button>
          );
        })}
      </div>

      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-subtle bg-card py-12 text-sm text-secondary">
          <Spinner size="sm" /> Loading menu…
        </div>
      ) : error && items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-subtle bg-card py-10 text-sm">
          <p className="font-semibold text-error">{error}</p>
          <button type="button" onClick={onRetry} className="text-xs font-bold text-accent">
            Try again
          </button>
        </div>
      ) : sections.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-subtle bg-card px-4 py-10 text-center text-sm text-secondary">
          No dishes match. Clear the search or filter.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {rendered.map((section) => (
            <section
              key={section.key}
              ref={(el) => {
                if (el) sectionRefs.current.set(section.key, el);
                else sectionRefs.current.delete(section.key);
              }}
              className="scroll-mt-24 rounded-2xl border border-subtle bg-card px-4 pt-3"
            >
              <h3 className="flex items-baseline justify-between gap-2 border-b border-subtle pb-2 text-sm font-bold text-primary">
                {section.label}
                <span className="text-xs font-medium text-secondary">
                  {sections.find((s) => s.key === section.key)?.items.length}
                </span>
              </h3>
              {section.items.map((item) => (
                <DishRow
                  key={item.id}
                  item={item}
                  qty={qtyByItem.get(item.id) ?? 0}
                  onAdd={onAdd}
                  onRemove={onRemove}
                />
              ))}
            </section>
          ))}
          {renderLimit < offsets.total && (
            <div ref={sentinelRef} className="flex justify-center py-4">
              <Spinner size="sm" />
            </div>
          )}
        </div>
      )}

      {sections.length > 1 && (
        <>
          {jumpOpen && (
            <div
              className="fixed inset-0 z-40 bg-black/40"
              onClick={() => setJumpOpen(false)}
              aria-hidden="true"
            />
          )}
          <div
            className={cx(
              "fixed right-4 z-50 flex flex-col items-end gap-3",
              raiseMenuButton ? "bottom-24 lg:bottom-6" : "bottom-6",
            )}
          >
            {jumpOpen && (
              <div
                role="dialog"
                aria-label="Jump to a category"
                className="max-h-[60vh] w-72 overflow-y-auto rounded-2xl border border-subtle bg-elevated py-2 shadow-2xl"
              >
                {sections.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => jumpTo(s.key)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-2.5 text-left text-sm text-primary hover:bg-card-2"
                  >
                    <span className="min-w-0 truncate">{s.label}</span>
                    <span className="shrink-0 text-secondary">{s.items.length}</span>
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setJumpOpen((v) => !v)}
              aria-expanded={jumpOpen}
              className="flex items-center gap-2 rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-app shadow-lg shadow-black/30 active:scale-[0.97]"
            >
              <Icon name={jumpOpen ? "close" : "utensils"} className="size-4" />
              {jumpOpen ? "Close" : "Menu"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default memo(PosMenu);
