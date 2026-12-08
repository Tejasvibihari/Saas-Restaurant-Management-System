import { useCallback, useRef, useState } from "react";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import StatusBadge from "../../../components/ui/StatusBadge";
import useDismissable from "../../../hooks/useDismissable";
import cx from "../../../lib/cx";
import { formatCurrency, formatQty, stockStatus, unitLabel } from "../inventoryConfig";
import { ItemAvatar, StockBar } from "./InventoryShared";

/**
 * One stock item. The two big buttons (Add / Use) cover 90% of daily work;
 * everything else is in the "More" menu so the card stays calm.
 */
export default function StockItemCard({ item, canUpdate, onMove, onEdit, onLink, onDelete, onHistory }) {
  const status = stockStatus(item);
  const unit = unitLabel(item.unit);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  useDismissable(menuRef, menuOpen, closeMenu);

  return (
    <DashboardCard padding="none" burst={false} className="flex flex-col overflow-visible">
      <div className="flex items-start gap-3 p-4 pb-3">
        <ItemAvatar category={item.category} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="truncate text-[15px] font-semibold text-primary" title={item.name}>
              {item.name}
            </h3>
            <StatusBadge variant={status.variant} dot>
              {status.label}
            </StatusBadge>
          </div>
          <p className="mt-0.5 truncate text-xs text-secondary">
            {item.category}
            {item.packUnit && Number(item.packSize) > 0 ? ` · ${item.packSize} ${unitLabel(item.packUnit)} each` : ""}
          </p>
        </div>
      </div>

      <div className="space-y-2 px-4 pb-3">
        <div className="flex items-end justify-between gap-2">
          <p className="text-2xl font-semibold leading-none text-primary tabular-nums">
            {formatQty(item.currentStock)}
            <span className="ml-1 text-sm font-medium text-secondary">{unit}</span>
          </p>
          <p className="text-right text-[11px] leading-tight text-secondary">
            Alert at {formatQty(item.minStock)} {unit}
            {item.daysLeft !== null && item.daysLeft !== undefined && !item.isOutOfStock && (
              <span className={cx("block font-medium", item.daysLeft <= 3 ? "text-warning" : "text-secondary")}>
                ~{item.daysLeft < 1 ? "less than 1" : Math.round(item.daysLeft)} day{item.daysLeft >= 1.5 ? "s" : ""} left
              </span>
            )}
          </p>
        </div>
        <StockBar item={item} />

        <div className="flex flex-wrap gap-1.5 pt-1">
          {item.linkedDishCount > 0 ? (
            <button
              type="button"
              onClick={canUpdate ? onLink : undefined}
              className="inline-flex"
              title={item.linkedDishes.map((d) => d.name).join(", ")}
            >
              <StatusBadge variant="accent" icon="link">
                Auto-reduces with {item.linkedDishCount} dish{item.linkedDishCount > 1 ? "es" : ""}
              </StatusBadge>
            </button>
          ) : (
            item.itemType !== "supply" &&
            canUpdate && (
              <button type="button" onClick={onLink} className="inline-flex">
                <StatusBadge variant="neutral" icon="link">
                  Not linked to menu
                </StatusBadge>
              </button>
            )
          )}
          {item.isExpired && <StatusBadge variant="error">Expired</StatusBadge>}
          {item.isExpiringSoon && <StatusBadge variant="warning">Expires soon</StatusBadge>}
          {item.linkedDishes?.some((d) => d.autoHidden) && (
            <StatusBadge variant="warning">Dish hidden from menu</StatusBadge>
          )}
        </div>
      </div>

      <div className="mt-auto flex items-center gap-2 border-t border-subtle p-3">
        {canUpdate ? (
          <>
            <button
              type="button"
              onClick={() => onMove("restock")}
              className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-success/12 text-[14px] font-semibold text-success transition-colors hover:bg-success/20 active:scale-[0.98]"
            >
              <Icon name="plus" className="size-4" /> Add
            </button>
            <button
              type="button"
              onClick={() => onMove("usage")}
              className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-subtle bg-card-2 text-[14px] font-semibold text-primary transition-colors hover:bg-elevated active:scale-[0.98]"
            >
              <Icon name="minus" className="size-4" /> Use
            </button>
            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-label={`More actions for ${item.name}`}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
                className="flex size-11 items-center justify-center rounded-xl border border-subtle bg-card-2 text-secondary transition-colors hover:text-primary"
              >
                <span className="text-lg leading-none">⋯</span>
              </button>
              {menuOpen && (
                <div className="absolute bottom-12 right-0 z-30 w-52 animate-pop overflow-hidden rounded-xl border border-subtle bg-elevated py-1 shadow-card">
                  {[
                    { id: "adjustment", label: "Correct the count", icon: "check", run: () => onMove("adjustment") },
                    { id: "wastage", label: "Mark as wasted", icon: "trash", run: () => onMove("wastage") },
                    { id: "link", label: "Link to menu dishes", icon: "link", run: onLink },
                    { id: "history", label: "See history", icon: "clock", run: onHistory },
                    { id: "edit", label: "Edit details", icon: "edit", run: onEdit },
                    { id: "delete", label: "Remove item", icon: "trash", run: onDelete, danger: true },
                  ].map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        a.run();
                      }}
                      className={cx(
                        "flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[13px] transition-colors hover:bg-card-2",
                        a.danger ? "text-error" : "text-primary",
                      )}
                    >
                      <Icon name={a.icon} className="size-4 opacity-80" />
                      {a.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <p className="text-xs text-secondary">
            {item.costPerUnit > 0 ? `${formatCurrency(item.costPerUnit)} per ${unit}` : "View only"}
          </p>
        )}
      </div>
    </DashboardCard>
  );
}
