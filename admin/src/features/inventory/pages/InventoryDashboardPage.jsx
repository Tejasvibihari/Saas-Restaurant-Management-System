import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import PageHeader from "../../../components/ui/PageHeader";
import useTheme from "../../../hooks/useTheme";
import cx from "../../../lib/cx";
import useAuth from "../../auth/hooks/useAuth";
import inventoryApi from "../api/inventoryApi";
import InventoryDashboardSection from "../components/InventoryDashboardSection";

/**
 * Inventory Dashboard: charts for stock bought / used / wasted, stock health,
 * category split, and staff cash with salary deduction. Has its own sidebar entry.
 */
export default function InventoryDashboardPage() {
  const { user } = useAuth();
  const { isDark } = useTheme();
  const isOwner = user?.userType === "admin" || (!user?.userType && user?.role === "admin");
  const isManager = user?.userType === "branch_manager";
  const canUpdate =
    isOwner ||
    isManager ||
    (Array.isArray(user?.permissions) && user.permissions.includes("inventory.update"));

  // "" = main branch, "all" = every branch, otherwise a branch id
  const [scope, setScope] = useState("");
  const [branches, setBranches] = useState([]);
  const [currentBranch, setCurrentBranch] = useState(null);

  // Branch list for the switcher (the stock overview already returns it).
  useEffect(() => {
    let cancelled = false;
    inventoryApi
      .overview()
      .then((res) => {
        if (cancelled) return;
        setBranches(res?.branches ?? []);
        setCurrentBranch(res?.branch ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const scopeParams = useMemo(
    () => (!isOwner || !scope ? {} : scope === "all" ? { scope: "all" } : { branchId: scope }),
    [isOwner, scope],
  );

  const scopeLabel =
    scope === "all"
      ? "All branches"
      : (branches.find((b) => b.id === scope) ?? currentBranch)?.name || "";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inventory Dashboard"
        description="Charts for stock bought, used and wasted, plus staff cash to deduct from salary."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isOwner && branches.length > 1 && (
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                aria-label="Branch"
                style={{ colorScheme: isDark ? "dark" : "light" }}
                className={cx(inputBase, inputState(false), "h-11 w-auto min-w-[170px] px-3")}
              >
                <option value="">Main branch</option>
                <option value="all">All branches (combined)</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
            <Link
              to="/inventory"
              className="inline-flex h-11 items-center gap-2 rounded-full border border-subtle bg-card-2 px-5 text-sm font-semibold text-primary transition-colors hover:bg-elevated"
            >
              <Icon name="inventory" className="size-4" />
              Manage stock
            </Link>
          </div>
        }
      />

      <InventoryDashboardSection scopeParams={scopeParams} scopeLabel={scopeLabel} canUpdate={canUpdate} standalone />
    </div>
  );
}
