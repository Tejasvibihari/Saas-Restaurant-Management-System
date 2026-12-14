import { useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import useConfirm from "../../../hooks/useConfirm";
import cx from "../../../lib/cx";
import useAuth from "../../auth/hooks/useAuth";
import BranchEditModal from "../components/BranchEditModal";
import BranchFormModal from "../components/BranchFormModal";
import BranchManagerModal from "../components/BranchManagerModal";
import IssuedPinModal from "../components/IssuedPinModal";
import StaffCard from "../components/StaffCard";
import StaffFormModal from "../components/StaffFormModal";
import useStaff from "../hooks/useStaff";

export default function StaffPage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const canEditActiveBranch =
    user?.userType === "admin" ||
    (!user?.userType && user?.role === "admin") ||
    user?.userType === "branch_manager";
  const isOwner = user?.userType === "admin" || (!user?.userType && user?.role === "admin");
  const {
    branches,
    activeBranch,
    selectedBranchId,
    staff,
    metadata,
    status,
    staffLoading,
    error,
    busyId,
    reload,
    selectBranch,
    createBranch,
    updateBranchDetails,
    updateBranchManager,
    deleteBranch,
    createStaff,
    updateStaff,
    deleteStaff,
    bulkDeleteStaff,
    resetStaffPin,
    resetManagerPin,
    issuedPin,
    clearIssuedPin,
  } = useStaff();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState([]);

  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [editBranchOpen, setEditBranchOpen] = useState(false);
  const [managerModalOpen, setManagerModalOpen] = useState(false);
  const [staffModal, setStaffModal] = useState({ open: false, initial: null });

  const ownerAlreadyManagesOne = branches.some((b) => b.managerType === "owner");
  const ownerManagesOther = branches.some(
    (b) =>
      b.managerType === "owner" &&
      String(b._id) !== String(activeBranch?._id),
  );

  const permissionMap = useMemo(
    () =>
      new Map(
        (metadata.permissions ?? []).map((p) => [p.key, p.label]),
      ),
    [metadata.permissions],
  );

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((s) => {
      if (roleFilter !== "all" && s.role !== roleFilter) return false;
      if (q) {
        const hay = `${s.name} ${s.email ?? ""} ${s.phone ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [staff, roleFilter, search]);

  const roleCounts = useMemo(() => {
    const counts = {};
    for (const s of staff) {
      counts[s.role] = (counts[s.role] ?? 0) + 1;
    }
    return counts;
  }, [staff]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const allSelected =
    filteredStaff.length > 0 &&
    filteredStaff.every((s) => selectedIds.includes(s.id));

  const handleDeleteBranch = () => {
    if (!activeBranch) return;
    confirm({
      tone: "danger",
      title: `Delete "${activeBranch.name}"?`,
      message: "This branch, its manager assignment, and its staff will be removed.",
      confirmLabel: "Delete branch",
      loadingLabel: "Deleting…",
      onConfirm: () => deleteBranch(activeBranch._id),
    });
  };

  const handleDeleteStaff = (member) => {
    confirm({
      tone: "danger",
      title: `Remove "${member.name}"?`,
      message: "This staff member will lose access to this branch.",
      confirmLabel: "Remove staff",
      loadingLabel: "Removing…",
      onConfirm: () => deleteStaff(member.id),
    });
  };

  const handleResetStaffPin = (member) => {
    confirm({
      title: `Reset PIN for "${member.name}"?`,
      message: "Their current PIN stops working. A new PIN is shown to you once to pass on.",
      confirmLabel: "Reset PIN",
      loadingLabel: "Resetting…",
      onConfirm: () => resetStaffPin(member),
    });
  };

  const handleResetManagerPin = () => {
    if (!activeBranch) return;
    confirm({
      title: `Reset PIN for ${activeBranch.manager?.name || "the branch manager"}?`,
      message: "Their current PIN stops working. A new PIN is shown to you once to pass on.",
      confirmLabel: "Reset PIN",
      loadingLabel: "Resetting…",
      onConfirm: () => resetManagerPin(activeBranch),
    });
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    confirm({
      tone: "danger",
      title: `Remove ${count} selected staff ${count === 1 ? "member" : "members"}?`,
      message: "Selected staff members will be permanently removed from this branch.",
      confirmLabel: `Remove ${count}`,
      loadingLabel: "Removing…",
      onConfirm: async () => {
        await bulkDeleteStaff(selectedIds);
        setSelectedIds([]);
      },
    });
  };

  return (
    <>
      <PageHeader
        title="Branches & Staff"
        description="Manage branches, assign 1-to-1 branch managers, and control staff roles & permissions."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setBranchModalOpen(true)}
            >
              + New Branch
            </Button>
            <Button
              size="sm"
              disabled={!activeBranch}
              onClick={() => setStaffModal({ open: true, initial: null })}
            >
              + Add Staff
            </Button>
          </div>
        }
      />

      {status === "loading" && (
        <DashboardCard className="flex items-center justify-center py-16">
          <div className="flex items-center gap-3 text-sm text-secondary">
            <Spinner size="md" />
            <span>Loading branches &amp; staff…</span>
          </div>
        </DashboardCard>
      )}

      {status === "error" && (
        <DashboardCard className="flex flex-col items-start gap-3">
          <p className="text-sm font-semibold text-error">
            Couldn&apos;t load branches &amp; staff
          </p>
          <p className="text-xs text-secondary">{error}</p>
          <Button variant="secondary" size="sm" onClick={reload}>
            Try again
          </Button>
        </DashboardCard>
      )}

      {status === "ready" && (
        <div className="flex flex-col gap-5">
          {/* Top Bento Row: Branches & Manager + Active Branch Staff Summary */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:gap-5">
            <DashboardCard className="flex flex-col justify-between gap-4 xl:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                    Branches ({branches.length})
                  </p>
                  <h2 className="mt-0.5 text-lg font-semibold text-primary">
                    {activeBranch?.name || "Select a branch"}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeBranch && canEditActiveBranch && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setEditBranchOpen(true)}
                    >
                      Edit branch
                    </Button>
                  )}
                  {activeBranch && !activeBranch.isMainBranch && branches.length > 1 && (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={handleDeleteBranch}
                    >
                      Delete branch
                    </Button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {branches.map((b) => {
                  const active = String(b._id) === String(selectedBranchId);
                  return (
                    <button
                      key={b._id}
                      type="button"
                      onClick={() => {
                        setSelectedIds([]);
                        selectBranch(b._id);
                      }}
                      className={cx(
                        "inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all",
                        active
                          ? "border-accent/50 bg-accent/15 text-accent"
                          : "border-subtle bg-card-2 text-primary hover:bg-elevated",
                      )}
                    >
                      <span>{b.name}</span>
                      <span className="rounded-full bg-app/50 px-2 py-0.5 text-[10px]">
                        {b.staffCount ?? 0} staff
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeBranch && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-subtle bg-card-2 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                      Branch Manager
                    </p>
                    {activeBranch.managerType === "owner" ? (
                      <p className="mt-0.5 text-xs font-semibold text-primary">
                        Owner (Managed by your account)
                      </p>
                    ) : (
                      <p className="mt-0.5 truncate text-xs font-semibold text-primary">
                        {activeBranch.manager?.name || "Assigned Manager"} ·{" "}
                        <span className="font-normal text-secondary">
                          {activeBranch.manager?.email ||
                            activeBranch.manager?.phone}
                        </span>
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {isOwner && activeBranch.managerType === "assigned" && activeBranch.manager && (
                      <Button variant="secondary" size="sm" onClick={handleResetManagerPin}>
                        Reset PIN
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setManagerModalOpen(true)}
                    >
                      Change Manager
                    </Button>
                  </div>
                </div>
              )}
            </DashboardCard>

            <DashboardCard className="flex flex-col justify-between gap-4 xl:col-span-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
                  Branch Team Breakdown
                </p>
                <h2 className="mt-0.5 text-lg font-semibold text-primary">
                  {staff.length} {staff.length === 1 ? "staff member" : "staff members"} in{" "}
                  {activeBranch?.name}
                </h2>
              </div>

              <div className="flex flex-wrap gap-2">
                {(metadata.roles ?? []).map((r) => (
                  <StatusBadge key={r} variant={roleCounts[r] ? "accent" : "neutral"}>
                    {r}: {roleCounts[r] ?? 0}
                  </StatusBadge>
                ))}
              </div>

              <p className="text-xs text-secondary">
                Both you and the assigned branch manager can create staff and adjust
                their role permissions for this branch.
              </p>
            </DashboardCard>
          </div>

          {/* Search, Role Filter & Bulk Actions */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-md">
              <Icon
                name="search"
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-secondary"
              />
              <input
                type="search"
                value={search}
                placeholder="Search staff by name, email, or phone…"
                onChange={(e) => setSearch(e.target.value)}
                className={cx(inputBase, inputState(false), "h-11 pl-10 pr-4")}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className={cx(inputBase, inputState(false), "h-9 w-auto px-3 text-xs")}
              >
                <option value="all" className="bg-card text-primary">
                  All roles
                </option>
                {(metadata.roles ?? []).map((r) => (
                  <option key={r} value={r} className="bg-card text-primary">
                    {r.charAt(0).toUpperCase() + r.slice(1)}
                  </option>
                ))}
              </select>

              {filteredStaff.length > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setSelectedIds(
                      allSelected ? [] : filteredStaff.map((s) => s.id),
                    )
                  }
                >
                  {allSelected
                    ? "Unselect all"
                    : `Select all (${filteredStaff.length})`}
                </Button>
              )}

              {selectedIds.length > 0 && (
                <Button variant="danger" size="sm" onClick={handleBulkDelete}>
                  Remove Selected ({selectedIds.length})
                </Button>
              )}
            </div>
          </div>

          {/* Staff Grid */}
          {staffLoading ? (
            <DashboardCard className="flex items-center justify-center py-12">
              <Spinner size="md" />
            </DashboardCard>
          ) : filteredStaff.length === 0 ? (
            <DashboardCard className="flex flex-col items-center gap-3 py-14 text-center">
              <p className="text-base font-semibold text-primary">
                No staff in {activeBranch?.name} yet
              </p>
              <p className="max-w-md text-xs text-secondary">
                Add cooks, waiters, cashiers, or delivery staff and customize their exact permissions.
              </p>
              <Button
                size="sm"
                onClick={() => setStaffModal({ open: true, initial: null })}
              >
                + Add first staff member
              </Button>
            </DashboardCard>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:gap-5">
              {filteredStaff.map((member) => (
                <StaffCard
                  key={member.id}
                  member={member}
                  permissionMap={permissionMap}
                  busy={busyId === member.id}
                  selected={selectedIds.includes(member.id)}
                  onToggleSelect={toggleSelect}
                  onEdit={(m) => setStaffModal({ open: true, initial: m })}
                  onDelete={handleDeleteStaff}
                  onResetPin={handleResetStaffPin}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {branchModalOpen && (
        <BranchFormModal
          open={branchModalOpen}
          globalRestaurantName={user?.restaurant?.name || ""}
          ownerAlreadyManagesOne={ownerAlreadyManagesOne}
          onClose={() => setBranchModalOpen(false)}
          onCreate={createBranch}
        />
      )}

      {editBranchOpen && activeBranch && (
        <BranchEditModal
          open={editBranchOpen}
          branch={activeBranch}
          globalRestaurantName={user?.restaurant?.name || ""}
          onClose={() => setEditBranchOpen(false)}
          onSave={updateBranchDetails}
        />
      )}

      {managerModalOpen && activeBranch && (
        <BranchManagerModal
          open={managerModalOpen}
          branch={activeBranch}
          ownerManagesOther={ownerManagesOther}
          onClose={() => setManagerModalOpen(false)}
          onSave={updateBranchManager}
        />
      )}

      {issuedPin && (
        <IssuedPinModal
          open
          name={issuedPin.name}
          phone={issuedPin.phone}
          pin={issuedPin.pin}
          onClose={clearIssuedPin}
        />
      )}

      {staffModal.open && activeBranch && (
        <StaffFormModal
          open={staffModal.open}
          initial={staffModal.initial}
          branchName={activeBranch.name}
          metadata={metadata}
          onClose={() => setStaffModal({ open: false, initial: null })}
          onSave={(payload, id) =>
            id ? updateStaff(id, payload) : createStaff(payload)
          }
        />
      )}
    </>
  );
}
