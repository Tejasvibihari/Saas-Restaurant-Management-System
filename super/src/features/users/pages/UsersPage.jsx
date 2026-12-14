import { useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import Icon from "../../../components/ui/Icon";
import NoticeCard from "../../../components/ui/NoticeCard";
import PageHeader from "../../../components/ui/PageHeader";
import Spinner from "../../../components/ui/Spinner";
import useConfirm from "../../../hooks/useConfirm";
import DeleteAccountModal from "../../restaurants/components/DeleteAccountModal";
import UserDetailModal from "../components/UserDetailModal";
import UserFilters from "../components/UserFilters";
import UserPagination from "../components/UserPagination";
import UsersTable from "../components/UsersTable";
import useUsers from "../hooks/useUsers";

export default function UsersPage() {
  const confirm = useConfirm();
  const {
    query,
    users,
    pagination,
    status,
    error,
    updatingId,
    reload,
    updateQuery,
    toggleSort,
    resetFilters,
    updateUserStatus,
    fetchUserDetails,
    updateUserProfile,
    updateUserBranch,
  } = useUsers();

  const [selectedUser, setSelectedUser] = useState(null);
  const [deletingUser, setDeletingUser] = useState(null);

  const handleViewUser = async (user) => {
    setSelectedUser(user);
    const full = await fetchUserDetails(user.id);
    if (full) setSelectedUser(full);
  };

  const handleToggleStatus = async (user) => {
    const isSuspended = user.status === "suspended";
    const nextStatus = isSuspended ? "active" : "suspended";
    const name = user.name || user.email || user.phone || "this user";

    const ok = await confirm({
      title: isSuspended ? `Activate ${name}?` : `Suspend ${name}?`,
      message: isSuspended
        ? "This admin will regain access to their owner dashboard."
        : "This admin will be blocked from signing in until reactivated.",
      confirmLabel: isSuspended ? "Activate" : "Suspend",
      tone: isSuspended ? "primary" : "danger",
    });

    if (ok) {
      await updateUserStatus(user.id, nextStatus);
    }
  };

  const countText =
    status === "ready"
      ? `${pagination.total} ${pagination.total === 1 ? "admin user" : "admin users"} registered on the platform`
      : "Manage registered restaurant owner (admin) accounts.";

  return (
    <>
      <PageHeader
        title="Users"
        description={countText}
        actions={
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Icon name="users" className="size-4" />}
            onClick={reload}
          >
            Refresh
          </Button>
        }
      />

      <UserFilters
        query={query}
        onChange={updateQuery}
        onReset={resetFilters}
        disabled={status === "loading"}
      />

      {status === "loading" && (
        <DashboardCard className="flex items-center justify-center py-16">
          <div className="flex items-center gap-3 text-sm text-secondary">
            <Spinner size="md" />
            <span>Loading admin users…</span>
          </div>
        </DashboardCard>
      )}

      {status === "error" && (
        <NoticeCard
          tone="error"
          title="Couldn't load users"
          message={error}
          actionLabel="Try again"
          onAction={reload}
        />
      )}

      {status === "ready" && users.length === 0 && (
        <NoticeCard
          icon="users"
          title="No admin users found"
          message="No admin accounts match your current search or filters."
          actionLabel="Clear filters"
          onAction={resetFilters}
        />
      )}

      {status === "ready" && users.length > 0 && (
        <>
          <UsersTable
            users={users}
            sortBy={query.sortBy}
            sortOrder={query.sortOrder}
            updatingId={updatingId}
            onSort={toggleSort}
            onView={handleViewUser}
            onToggleStatus={handleToggleStatus}
          />
          <UserPagination
            pagination={pagination}
            onPageChange={(page) => updateQuery({ page })}
          />
        </>
      )}

      <UserDetailModal
        user={selectedUser}
        onClose={() => setSelectedUser(null)}
        onSaveProfile={async (userId, payload) => {
          const updated = await updateUserProfile(userId, payload);
          if (updated) setSelectedUser(updated);
        }}
        onSaveBranch={async (userId, branchId, payload) => {
          const updated = await updateUserBranch(userId, branchId, payload);
          if (updated) setSelectedUser(updated);
        }}
        onDeleteAccount={(u) => setDeletingUser(u)}
      />

      {deletingUser && (
        <DeleteAccountModal
          admin={{
            id: deletingUser.id,
            name: deletingUser.name,
            email: deletingUser.email,
            phone: deletingUser.phone,
            restaurantName: deletingUser.restaurant?.name,
          }}
          onClose={() => setDeletingUser(null)}
          onDeleted={() => {
            setDeletingUser(null);
            setSelectedUser(null);
            reload();
          }}
        />
      )}
    </>
  );
}
