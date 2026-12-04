import Card from "../../../components/ui/Card";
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
        className="h-2.5 w-full"
        style={{ backgroundColor: "var(--cust-primary)" }}
      />
      <div className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider opacity-70">
            {restaurant?.name || "Restaurant"}
          </p>
          <StatusBadge tone="primary">
            {branch?.isMainBranch ? "Main Branch" : "Branch"}
          </StatusBadge>
        </div>

        <h1 className="mt-2 text-3xl font-bold tracking-tight">
          {branch?.name}
        </h1>

        {branch?.address && (
          <p className="mt-1 text-sm opacity-75">{branch.address}</p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <StatusBadge tone="secondary" className="uppercase tracking-wide">
            {orderType === "takeaway" ? "Takeaway" : "Dine-In"}
          </StatusBadge>

          {tableNumber && (
            <StatusBadge tone="neutral">Table: {tableNumber}</StatusBadge>
          )}

          {table?.area && (
            <StatusBadge tone="neutral">{table.area}</StatusBadge>
          )}
        </div>
      </div>
    </Card>
  );
}
