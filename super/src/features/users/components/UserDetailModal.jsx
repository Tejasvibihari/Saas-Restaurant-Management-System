import Avatar from "../../../components/ui/Avatar";
import Button from "../../../components/ui/Button";
import Modal from "../../../components/ui/Modal";
import StatusBadge from "../../../components/ui/StatusBadge";

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function DetailRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-subtle py-2.5 last:border-b-0">
      <span className="text-xs font-medium text-secondary">{label}</span>
      <span className="text-right text-xs font-semibold text-primary">
        {value || "—"}
      </span>
    </div>
  );
}

export default function UserDetailModal({ user, onClose }) {
  const displayName = user?.name || user?.email || user?.phone || "Admin User";
  const features = user?.subscription?.features ?? [];

  return (
    <Modal
      open={Boolean(user)}
      onClose={onClose}
      title="Admin User Details"
      description="Account profile, authentication methods, and subscription status."
      size="md"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {user && (
        <div className="flex flex-col gap-5 p-2">
          <div className="flex items-center gap-3.5 rounded-2xl border border-subtle bg-card-2 p-4">
            <Avatar src={user.avatarUrl} name={displayName} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold text-primary">
                {displayName}
              </p>
              <p className="truncate text-xs text-secondary">
                {user.email || user.phone}
              </p>
            </div>
            <StatusBadge
              variant={
                user.status === "active"
                  ? "success"
                  : user.status === "pending"
                    ? "warning"
                    : "error"
              }
              dot
            >
              {user.status}
            </StatusBadge>
          </div>

          <div className="rounded-2xl border border-subtle bg-card-2 px-4 py-1">
            <DetailRow label="Email" value={user.email} />
            <DetailRow label="Phone" value={user.phone} />
            <DetailRow
              label="Auth providers"
              value={(user.authProviders ?? []).join(", ")}
            />
            <DetailRow
              label="Email verified"
              value={user.emailVerified ? "Yes" : "No"}
            />
            <DetailRow
              label="Phone verified"
              value={user.phoneVerified ? "Yes" : "No"}
            />
            <DetailRow
              label="Onboarding"
              value={
                user.onboarding?.isComplete
                  ? "Completed"
                  : `Step: ${user.onboarding?.currentStep ?? "account"}`
              }
            />
            <DetailRow
              label="Last login"
              value={formatDateTime(user.lastLoginAt)}
            />
            <DetailRow label="Joined" value={formatDateTime(user.createdAt)} />
          </div>

          <div className="rounded-2xl border border-subtle bg-card-2 p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-secondary">
                Subscription Plan
              </span>
              <StatusBadge variant="accent">
                {user.subscription?.status || "none"}
              </StatusBadge>
            </div>
            <p className="text-sm font-semibold text-primary">
              {user.subscription?.planName || "No plan assigned"}
            </p>
            {features.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {features.map((f) => (
                  <StatusBadge
                    key={f.key}
                    variant={f.enabled ? "success" : "neutral"}
                  >
                    {f.name || f.key}
                    {f.valueType === "limit" && f.enabled
                      ? ` (${f.limit === null ? "∞" : f.limit})`
                      : ""}
                  </StatusBadge>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
