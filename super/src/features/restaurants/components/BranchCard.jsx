import { useState } from "react";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import Pressable from "../../../components/ui/Pressable";
import StatusBadge from "../../../components/ui/StatusBadge";
import cx from "../../../lib/cx";
import { formatCurrency, formatNumber, formatRelative } from "../../admin/dashboardFormat";
import {
  ACCOUNT_STATUS_VARIANT,
  PAYMENT_MODE_LABELS,
  STAFF_ROLE_LABELS,
  TABLE_STATUS,
  titleCase,
} from "../labels";

function Stat({ label, value, sub, tone }) {
  return (
    <div className="rounded-xl border border-subtle bg-card-2 px-3 py-2.5">
      <p className="text-[11px] font-medium uppercase tracking-wide text-secondary">{label}</p>
      <p className={cx("mt-1 text-lg font-semibold leading-tight tabular-nums", tone ?? "text-primary")}>
        {value}
      </p>
      {sub && <p className="mt-0.5 truncate text-[11px] text-secondary">{sub}</p>}
    </div>
  );
}

function rolesText(roles = {}) {
  const parts = Object.entries(roles)
    .sort((a, b) => b[1] - a[1])
    .map(([role, count]) => `${count} ${STAFF_ROLE_LABELS[role] ?? titleCase(role)}`);
  return parts.length ? parts.join(" · ") : "No staff yet";
}

/** One branch of a restaurant: every number at a glance, staff and tables on expand. */
export default function BranchCard({ branch, rangeLabel }) {
  const [open, setOpen] = useState(false);
  const { staff, tables, menu, orders, inventory, coupons } = branch;
  const tableStatuses = Object.entries(tables.byStatus ?? {});

  return (
    <DashboardCard burst={false} padding="md" className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-primary">{branch.name}</h3>
            {branch.isMainBranch && <StatusBadge variant="accent">Main</StatusBadge>}
            <StatusBadge variant={branch.status === "active" ? "success" : "neutral"} dot>
              {branch.status === "active" ? "Active" : "Inactive"}
            </StatusBadge>
            {!branch.orderingEnabled && <StatusBadge variant="warning">Ordering off</StatusBadge>}
          </div>
          <p className="mt-1 text-[13px] text-secondary">
            {[branch.address, branch.city, branch.contactNumber].filter(Boolean).join(" · ") ||
              "No address added"}
          </p>
        </div>
        <div className="text-right text-[12px] text-secondary">
          <p>
            Manager:{" "}
            <span className="font-medium text-primary">
              {branch.manager?.name || (branch.managerType === "owner" ? "Owner" : "Not assigned")}
            </span>
          </p>
          {branch.manager?.lastLoginAt && <p>Last login {formatRelative(branch.manager.lastLoginAt)}</p>}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat
          label={`Revenue, ${rangeLabel}`}
          value={formatCurrency(orders.periodRevenue)}
          sub={`All time ${formatCurrency(orders.allTimeRevenue)}`}
          tone="text-success"
        />
        <Stat
          label={`Orders, ${rangeLabel}`}
          value={formatNumber(orders.period)}
          sub={`${formatNumber(orders.allTime)} all time`}
        />
        <Stat
          label="Avg order value"
          value={formatCurrency(orders.avgOrderValue)}
          sub={orders.lastOrderAt ? `Last order ${formatRelative(orders.lastOrderAt)}` : "No orders yet"}
        />
        <Stat
          label="Live orders"
          value={formatNumber(orders.open)}
          sub={`${orders.unpaid} unpaid · ${orders.cancelled} cancelled`}
          tone={orders.open ? "text-warning" : undefined}
        />
        <Stat label="Staff" value={formatNumber(staff.total)} sub={`${staff.active} active`} />
        <Stat
          label="Tables"
          value={formatNumber(tables.total)}
          sub={`${formatNumber(tables.capacity)} seats${tables.takeaway ? ` · ${tables.takeaway} takeaway QR` : ""}`}
        />
        <Stat
          label="Menu items"
          value={formatNumber(menu.items)}
          sub={`${menu.available} available · ${menu.categories} categories`}
        />
        <Stat
          label="Inventory"
          value={formatNumber(inventory.items)}
          sub={
            inventory.lowStock
              ? `${inventory.lowStock} low on stock`
              : `Stock value ${formatCurrency(inventory.stockValue, { compact: true })}`
          }
          tone={inventory.lowStock ? "text-error" : undefined}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-secondary">
        <span>
          {rolesText(staff.roles)} · Payments: {PAYMENT_MODE_LABELS[branch.paymentMode] ?? "—"} ·{" "}
          {coupons.active} active coupon{coupons.active === 1 ? "" : "s"}
        </span>
        <Pressable
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex items-center gap-1 rounded-full px-2.5 py-1 font-medium text-primary hover:bg-card-2"
        >
          {open ? "Hide" : "Show"} staff & tables
          <Icon name="chevronDown" className={cx("size-4 transition-transform", open && "rotate-180")} />
        </Pressable>
      </div>

      {open && (
        <div className="grid gap-4 border-t border-subtle pt-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div>
            <h4 className="mb-2 text-[12px] font-medium uppercase tracking-wide text-secondary">
              Staff ({staff.total})
            </h4>
            {staff.members.length === 0 ? (
              <p className="text-[13px] text-secondary">No staff added to this branch.</p>
            ) : (
              <ul className="divide-y divide-subtle">
                {staff.members.map((person) => (
                  <li key={person.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-primary">{person.name || "Unnamed"}</p>
                      <p className="truncate text-[12px] text-secondary">
                        {[
                          STAFF_ROLE_LABELS[person.role] ?? titleCase(person.role),
                          person.employmentType && titleCase(person.employmentType),
                          person.contact,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <StatusBadge variant={ACCOUNT_STATUS_VARIANT[person.status] ?? "neutral"} dot>
                        {titleCase(person.status)}
                      </StatusBadge>
                      <span className="hidden w-20 text-right text-[11px] text-secondary sm:inline">
                        {person.lastLoginAt ? formatRelative(person.lastLoginAt) : "Never logged in"}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h4 className="mb-2 text-[12px] font-medium uppercase tracking-wide text-secondary">
              Tables ({tables.total})
            </h4>
            {tables.total === 0 ? (
              <p className="text-[13px] text-secondary">No tables set up.</p>
            ) : (
              <>
                <div className="flex h-2.5 overflow-hidden rounded-full bg-card-2">
                  {tableStatuses.map(([key, count]) => (
                    <span
                      key={key}
                      className={TABLE_STATUS[key]?.bar ?? "bg-secondary/40"}
                      style={{ width: `${(count / tables.total) * 100}%` }}
                    />
                  ))}
                </div>
                <ul className="mt-3 space-y-1.5 text-[13px]">
                  {tableStatuses.map(([key, count]) => (
                    <li key={key} className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-secondary">
                        <span className={cx("size-2 rounded-full", TABLE_STATUS[key]?.bar)} />
                        {TABLE_STATUS[key]?.label ?? titleCase(key)}
                      </span>
                      <span className="font-medium text-primary tabular-nums">{count}</span>
                    </li>
                  ))}
                  <li className="flex items-center justify-between border-t border-subtle pt-1.5">
                    <span className="text-secondary">Dine-in / takeaway</span>
                    <span className="font-medium text-primary tabular-nums">
                      {tables.dineIn} / {tables.takeaway}
                    </span>
                  </li>
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </DashboardCard>
  );
}
