import Card from "../../../components/ui/Card";
import Icon from "../../../components/ui/Icon";
import RestaurantLogo from "../../../components/ui/RestaurantLogo";
import StatusBadge from "../../../components/ui/StatusBadge";

export default function BranchHeaderCard({
  restaurant,
  branch,
  table,
  qrParams,
}) {
  const orderType = table?.orderType || qrParams.orderType || "dine_in";
  const tableNumber = table?.tableNumber || qrParams.tableNumber;

  return (
    <Card className="overflow-hidden p-0">
      <div
        className="h-1.5 w-full"
        style={{ backgroundColor: "var(--cust-primary)" }}
      />
      <div className="flex items-center gap-3.5 p-3.5 sm:p-4">
        <RestaurantLogo
          src={restaurant?.logoUrl}
          wide={restaurant?.logoWide}
          alt={restaurant?.name || branch?.name || "Branch logo"}
          className="size-12 shrink-0 rounded-2xl border border-black/10 sm:size-13"
          wideClassName="h-12 max-w-28 shrink-0 rounded-xl sm:h-13"
          fallback={
            <div
              className="flex size-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm sm:size-13"
              style={{ backgroundColor: "var(--cust-primary)" }}
            >
              <Icon name="utensils" className="size-5" />
            </div>
          }
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <p className="truncate text-[11px] font-semibold uppercase tracking-wider opacity-70">
              {restaurant?.name || "Restaurant"}
            </p>
            {branch?.isMainBranch && (
              <StatusBadge tone="primary" className="px-2 py-0.5 text-[10px]">
                Main Branch
              </StatusBadge>
            )}
          </div>

          <h1 className="truncate text-lg font-extrabold tracking-tight sm:text-xl">
            {branch?.name}
          </h1>

          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <StatusBadge
              tone="secondary"
              className="px-2.5 py-0.5 text-[10px] uppercase tracking-wide"
            >
              {orderType === "takeaway" ? "Takeaway" : "Dine-In"}
            </StatusBadge>

            {tableNumber && (
              <StatusBadge tone="neutral" className="px-2.5 py-0.5 text-[10px]">
                Table {tableNumber}
              </StatusBadge>
            )}

            {table?.area && (
              <StatusBadge tone="neutral" className="px-2.5 py-0.5 text-[10px]">
                {table.area}
              </StatusBadge>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
