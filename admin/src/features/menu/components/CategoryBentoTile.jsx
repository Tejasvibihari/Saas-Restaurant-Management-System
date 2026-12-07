import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import cx from "../../../lib/cx";

export default function CategoryBentoTile({
  categories,
  totalItems,
  selectedCategoryId,
  onSelectCategory,
  onAddCategory,
  onEditCategory,
  onDeleteCategory,
  onSeedDefaults,
  seeding = false,
  canManage = true,
  className = "",
}) {
  return (
    <DashboardCard className={cx("flex flex-col justify-between gap-4", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
            Menu Categories
          </p>
          <h2 className="mt-0.5 text-lg font-semibold text-primary">
            Organize by course &amp; dish type
          </h2>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            {categories.length === 0 && (
              <Button
                variant="secondary"
                size="sm"
                loading={seeding}
                onClick={onSeedDefaults}
              >
                Add Starter Presets
              </Button>
            )}
            <Button size="sm" onClick={onAddCategory}>
              + Category
            </Button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onSelectCategory("all")}
          className={cx(
            "inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all",
            selectedCategoryId === "all"
              ? "border-accent/50 bg-accent/15 text-accent"
              : "border-subtle bg-card-2 text-secondary hover:bg-elevated hover:text-primary",
          )}
        >
          <span>All items</span>
          <span className="rounded-full bg-app/50 px-2 py-0.5 text-[11px]">
            {totalItems}
          </span>
        </button>

        {categories.map((cat) => {
          const active = selectedCategoryId === cat.id;
          return (
            <div
              key={cat.id}
              className={cx(
                "group inline-flex items-center gap-1 rounded-full border py-1.5 text-xs font-semibold transition-all",
                canManage ? "pl-3.5 pr-1.5" : "px-3.5",
                active
                  ? "border-accent/50 bg-accent/15 text-accent"
                  : "border-subtle bg-card-2 text-primary hover:bg-elevated",
              )}
            >
              <button
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className="inline-flex items-center gap-1.5"
              >
                <span>{cat.name}</span>
                <span className="rounded-full bg-app/50 px-1.5 py-0.5 text-[10px] text-secondary">
                  {cat.itemCount ?? 0}
                </span>
              </button>
              {canManage && (
                <>
                  <button
                    type="button"
                    aria-label={`Edit ${cat.name}`}
                    onClick={() => onEditCategory(cat)}
                    className="ml-1 rounded-full p-1 text-secondary hover:bg-app/40 hover:text-primary"
                  >
                    <Icon name="settings" className="size-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${cat.name}`}
                    onClick={() => onDeleteCategory(cat)}
                    className="rounded-full p-1 text-secondary hover:bg-error/15 hover:text-error"
                  >
                    <Icon name="close" className="size-3" />
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>
    </DashboardCard>
  );
}
