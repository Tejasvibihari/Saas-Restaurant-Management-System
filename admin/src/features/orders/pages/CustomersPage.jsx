import { useCallback, useEffect, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import apiClient from "../../../lib/apiClient";
import cx from "../../../lib/cx";
import useTables from "../../tables/hooks/useTables";

export default function CustomersPage() {
  const { branches, branch, selectBranch } = useTables();
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadCustomers = useCallback(async () => {
    setError("");
    try {
      const qs = new URLSearchParams();
      if (branch?._id) qs.set("branchId", branch._id);
      if (search.trim()) qs.set("search", search.trim());
      const data = await apiClient.get(
        `/api/v1/admin/orders/customers?${qs.toString()}`,
      );
      setCustomers(Array.isArray(data?.customers) ? data.customers : []);
    } catch (err) {
      setError(err?.message || "Couldn't load customers.");
    } finally {
      setLoading(false);
    }
  }, [branch?._id, search]);

  useEffect(() => {
    setLoading(true);
    loadCustomers();
  }, [loadCustomers]);

  return (
    <>
      <PageHeader
        title="Customers"
        description="View customer names, mobile numbers, and how many times they have ordered."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {branches.length > 1 && (
              <select
                value={branch?._id ?? ""}
                onChange={(e) => selectBranch(e.target.value)}
                aria-label="Select branch"
                className="h-9 rounded-full border border-subtle bg-card px-3 text-xs font-medium text-primary outline-none"
              >
                {branches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name} {b.isMainBranch ? "(Main)" : ""}
                  </option>
                ))}
              </select>
            )}
            <Button variant="secondary" size="sm" onClick={loadCustomers}>
              Refresh
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Icon
            name="search"
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer name or mobile number…"
            className={cx(inputBase, inputState(false), "h-11 pl-10 pr-4")}
          />
        </div>
        <p className="text-xs font-medium text-secondary">
          {customers.length} {customers.length === 1 ? "customer" : "customers"}
        </p>
      </div>

      {loading ? (
        <DashboardCard className="flex items-center justify-center py-16">
          <Spinner size="md" />
        </DashboardCard>
      ) : error ? (
        <DashboardCard>
          <p className="text-sm font-semibold text-error">{error}</p>
        </DashboardCard>
      ) : customers.length === 0 ? (
        <DashboardCard className="py-12 text-center">
          <p className="text-sm font-semibold text-primary">No customers yet</p>
          <p className="mt-1 text-xs text-secondary">
            Customer names and mobile numbers will appear here as orders are placed.
          </p>
        </DashboardCard>
      ) : (
        <DashboardCard className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-subtle bg-card-2/60 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                  <th className="px-4 py-3">Customer Name</th>
                  <th className="px-4 py-3">Mobile Number</th>
                  <th className="px-4 py-3">Orders Count</th>
                  <th className="px-4 py-3">Total Spent</th>
                  <th className="px-4 py-3">Last Order</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-subtle">
                {customers.map((c) => (
                  <tr key={c.customerPhone} className="hover:bg-card-2/40">
                    <td className="px-4 py-3 font-semibold text-primary">
                      {c.customerName || "Guest"}
                    </td>
                    <td className="px-4 py-3 font-mono text-primary">
                      {c.customerPhone}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-accent/15 px-2.5 py-0.5 font-bold text-accent">
                        {c.orderCount} {c.orderCount === 1 ? "order" : "orders"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-primary">
                      ₹{c.totalSpent ?? 0}
                    </td>
                    <td className="px-4 py-3 text-secondary">
                      {c.lastOrderAt
                        ? new Date(c.lastOrderAt).toLocaleString([], {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DashboardCard>
      )}
    </>
  );
}
