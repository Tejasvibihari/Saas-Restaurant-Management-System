import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import Modal from "../../../components/ui/Modal";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import apiClient from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import useAuth from "../../auth/hooks/useAuth";
import { canAccessPath } from "../../auth/permissions";
import useVisiblePolling from "../../../hooks/useVisiblePolling";

function formatCurrency(val) {
  const n = Number(val) || 0;
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

const ORDER_STATUS_TONE = {
  placed: "accent",
  preparing: "warning",
  ready: "success",
  served: "success",
};

export default function TableStatusPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const canTakeOrder = canAccessPath(user, "/take-order");
  const [branchId, setBranchId] = useState("");
  const [context, setContext] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all"); // all | available | occupied
  const [selectedTable, setSelectedTable] = useState(null);

  const loadTables = useCallback(
    async (targetBranchId = branchId) => {
      setError("");
      try {
        // Tables and running orders only: the menu is not needed here.
        const qs = targetBranchId
          ? `?view=tables&branchId=${encodeURIComponent(targetBranchId)}`
          : "?view=tables";
        const res = await apiClient.get(`/api/v1/admin/orders/pos-context${qs}`);
        setContext(res);
        if (!targetBranchId && res?.selectedBranch?.id) {
          setBranchId(res.selectedBranch.id);
        }
      } catch (err) {
        setError(err?.message || "Couldn't load table status.");
      } finally {
        setLoading(false);
      }
    },
    [branchId],
  );

  useEffect(() => {
    loadTables();
    const onUpdated = () => loadTables();
    window.addEventListener("rms:orders-updated", onUpdated);
    return () => {
      window.removeEventListener("rms:orders-updated", onUpdated);
    };
  }, [loadTables]);
  useVisiblePolling(loadTables, 5000);

  const branches = context?.branches ?? [];
  const availableTables = useMemo(() => context?.availableTables ?? [], [context]);
  const occupiedTables = useMemo(() => context?.occupiedTables ?? [], [context]);

  const visibleAvailable = filter === "occupied" ? [] : availableTables;
  const visibleOccupied = filter === "available" ? [] : occupiedTables;

  return (
    <>
      <PageHeader
        title="Table Status"
        description="See vacant and occupied tables live. Click an occupied table to view what guests are eating, order status, and bill amount."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {branches.length > 1 && (
              <select
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  loadTables(e.target.value);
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
            <Button variant="secondary" size="sm" onClick={() => loadTables()}>
              Refresh
            </Button>
            {canTakeOrder && (
              <Button size="sm" onClick={() => navigate("/take-order")}>
                + Take Order
              </Button>
            )}
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {[
          {
            id: "all",
            label: `All (${availableTables.length + occupiedTables.length})`,
          },
          { id: "available", label: `Vacant (${availableTables.length})` },
          { id: "occupied", label: `Occupied (${occupiedTables.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={cx(
              "rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors",
              filter === tab.id
                ? "border-accent/60 bg-accent/15 text-accent"
                : "border-subtle bg-card text-secondary hover:text-primary",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading && !context ? (
        <DashboardCard className="flex items-center justify-center py-16">
          <Spinner size="md" />
        </DashboardCard>
      ) : error && !context ? (
        <DashboardCard>
          <p className="text-sm font-semibold text-error">{error}</p>
        </DashboardCard>
      ) : (
        <div className="flex flex-col gap-6">
          {visibleOccupied.length > 0 && (
            <DashboardCard className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-primary">
                    Occupied Tables ({occupiedTables.length})
                  </h2>
                  <p className="text-xs text-secondary">
                    Click any occupied table to view ordered dishes, status, and amount.
                  </p>
                </div>
                <StatusBadge variant="warning" dot>
                  Engaged
                </StatusBadge>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visibleOccupied.map((table) => (
                  <button
                    key={table.id}
                    type="button"
                    onClick={() => setSelectedTable(table)}
                    className="flex flex-col items-start gap-2 rounded-2xl border border-warning/40 bg-warning/5 p-4 text-left transition-all hover:border-warning hover:bg-warning/10"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-base font-bold text-primary">
                        Table {table.tableNumber}
                      </span>
                      <StatusBadge
                        variant={ORDER_STATUS_TONE[table.activeOrder?.status] ?? "warning"}
                      >
                        {table.activeOrder?.status}
                      </StatusBadge>
                    </div>
                    <p className="text-xs font-semibold text-primary">
                      {table.activeOrder?.orderNumber} ·{" "}
                      {formatCurrency(table.activeOrder?.totalAmount)}
                    </p>
                    <p className="text-[11px] text-secondary">
                      {table.activeOrder?.itemCount} items ·{" "}
                      {table.activeOrder?.customerName || "Walk-in Guest"}
                    </p>
                    <span className="mt-1 text-[11px] font-semibold text-accent">
                      View order items →
                    </span>
                  </button>
                ))}
              </div>
            </DashboardCard>
          )}

          {visibleAvailable.length > 0 && (
            <DashboardCard className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-primary">
                    Vacant Tables ({availableTables.length})
                  </h2>
                  <p className="text-xs text-secondary">
                    Ready for seating. Click a vacant table to take an order.
                  </p>
                </div>
                <StatusBadge variant="success" dot>
                  Vacant
                </StatusBadge>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                {visibleAvailable.map((table) => (
                  <button
                    key={table.id}
                    type="button"
                    disabled={!canTakeOrder}
                    onClick={() => canTakeOrder && navigate("/take-order")}
                    className={cx(
                      "flex flex-col items-start gap-1.5 rounded-2xl border border-subtle bg-card-2 p-4 text-left transition-all",
                      canTakeOrder ? "hover:border-accent hover:bg-elevated" : "cursor-default",
                    )}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="text-base font-bold text-primary">
                        Table {table.tableNumber}
                      </span>
                      <span className="size-2.5 rounded-full bg-success" />
                    </div>
                    <p className="text-xs text-secondary">
                      {table.area} · {table.capacity} seats
                    </p>
                    {canTakeOrder && (
                      <span className="mt-1 text-[11px] font-semibold text-accent">
                        + Take order →
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </DashboardCard>
          )}
        </div>
      )}

      {/* Occupied Table Order Details Modal */}
      {selectedTable?.activeOrder && (
        <Modal
          open={Boolean(selectedTable)}
          onClose={() => setSelectedTable(null)}
          size="md"
        >
          <div className="flex items-center justify-between border-b border-subtle px-5 py-3.5">
            <div>
              <h3 className="text-sm font-bold text-primary">
                Table {selectedTable.tableNumber} ·{" "}
                {selectedTable.activeOrder.orderNumber}
              </h3>
              <p className="text-[11px] text-secondary">
                {selectedTable.activeOrder.customerName || "Walk-in Guest"}
                {selectedTable.activeOrder.customerPhone
                  ? ` · ${selectedTable.activeOrder.customerPhone}`
                  : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge
                variant={
                  ORDER_STATUS_TONE[selectedTable.activeOrder.status] ?? "warning"
                }
              >
                {selectedTable.activeOrder.status}
              </StatusBadge>
              <button
                type="button"
                onClick={() => setSelectedTable(null)}
                aria-label="Close"
                className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2"
              >
                <Icon name="close" className="size-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-4 p-5">
            <div className="flex max-h-72 flex-col gap-2 overflow-y-auto rounded-2xl border border-subtle bg-card-2 p-3 text-xs">
              {(selectedTable.activeOrder.items ?? []).map((it, idx) => (
                <div key={idx} className="flex justify-between gap-3">
                  <div>
                    <p className="font-semibold text-primary">
                      {it.quantity}x {it.name}
                      {it.variantName ? ` (${it.variantName})` : ""}
                    </p>
                    {it.customizations?.length > 0 && (
                      <p className="text-[11px] text-secondary">
                        {it.customizations
                          .map(
                            (g) => `${g.groupName}: ${(g.optionNames || []).join(", ")}`,
                          )
                          .join(" · ")}
                      </p>
                    )}
                    {it.notes && (
                      <p className="text-[11px] italic text-secondary">
                        Note: {it.notes}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-bold text-primary">
                    {formatCurrency(it.lineTotal)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-subtle pt-3 text-sm font-bold text-primary">
              <span>Order Amount</span>
              <span>{formatCurrency(selectedTable.activeOrder.totalAmount)}</span>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSelectedTable(null);
                  navigate("/orders");
                }}
              >
                Open in Orders
              </Button>
              {canTakeOrder && (
                <Button
                  size="sm"
                  onClick={() => {
                    setSelectedTable(null);
                    navigate("/take-order");
                  }}
                >
                  + Add More Items
                </Button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
