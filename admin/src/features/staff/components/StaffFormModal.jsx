import { useId, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import cx from "../../../lib/cx";

const ROLE_LABELS = {
  kitchen: "Cook / Kitchen",
  waiter: "Waiter / Server",
  cashier: "Cashier",
  delivery: "Delivery Rider",
  host: "Host / Reception",
  other: "Other",
};

export default function StaffFormModal({
  open,
  initial,
  branchName,
  metadata,
  onClose,
  onSave,
}) {
  const titleId = useId();
  const isEdit = Boolean(initial);

  const initialRole = initial?.role ?? "waiter";
  const [name, setName] = useState(initial?.name ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [pin, setPin] = useState("");
  const [role, setRole] = useState(initialRole);
  const [employmentType, setEmploymentType] = useState(
    initial?.employmentType ?? "full_time",
  );
  const [status, setStatus] = useState(initial?.status ?? "active");
  const [permissions, setPermissions] = useState(
    () =>
      initial?.permissions ??
      metadata.roleDefaults?.[initialRole] ??
      [],
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleRoleChange = (nextRole) => {
    setRole(nextRole);
    setPermissions(metadata.roleDefaults?.[nextRole] ?? []);
  };

  const togglePermission = (key) => {
    setPermissions((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!name.trim()) {
      setError("Staff member name is required.");
      return;
    }
    if (!isEdit && !phone.trim()) {
      setError("Mobile number is required for staff login.");
      return;
    }
    if (pin && !/^\d{6}$/.test(pin.trim())) {
      setError("Login PIN must be exactly 6 digits.");
      return;
    }

    setSaving(true);
    try {
      const payload = isEdit
        ? {
            name: name.trim(),
            role,
            employmentType,
            status,
            permissions,
            ...(pin.trim() ? { pin: pin.trim() } : {}),
          }
        : {
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            pin: pin.trim() || undefined,
            role,
            employmentType,
            permissions,
          };
      await onSave(payload, initial?.id ?? null);
      onClose();
    } catch (err) {
      setError(err?.message || "Couldn't save staff member.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} dismissible={!saving} labelledBy={titleId} size="lg">
      <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
        <div>
          <h2 id={titleId} className="text-base font-semibold text-primary">
            {isEdit ? `Edit ${initial.name}` : `Add Staff to ${branchName}`}
          </h2>
          <p className="mt-0.5 text-xs text-secondary">
            Assign a role and fine-tune exact permissions for this branch.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2 hover:text-primary"
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">
        {error && (
          <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-xs text-error">
            {error}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-primary">
              Full name
            </label>
            <input
              type="text"
              value={name}
              placeholder="e.g. Amit Verma"
              onChange={(e) => setName(e.target.value)}
              className={cx(inputBase, inputState(false), "h-11 px-3.5")}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-primary">
              Role
            </label>
            <select
              value={role}
              onChange={(e) => handleRoleChange(e.target.value)}
              className={cx(inputBase, inputState(false), "h-11 px-3.5")}
            >
              {(metadata.roles ?? []).map((r) => (
                <option key={r} value={r} className="bg-card text-primary">
                  {ROLE_LABELS[r] ?? r}
                </option>
              ))}
            </select>
          </div>

          {!isEdit && (
            <>
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-primary">
                  Mobile number *
                </label>
                <input
                  type="text"
                  value={phone}
                  placeholder="+91 98765 00000"
                  onChange={(e) => setPhone(e.target.value)}
                  className={cx(inputBase, inputState(false), "h-11 px-3.5")}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-primary">
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={email}
                  placeholder="staff@restaurant.com"
                  onChange={(e) => setEmail(e.target.value)}
                  className={cx(inputBase, inputState(false), "h-11 px-3.5")}
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-primary">
              {isEdit ? "Reset 6-digit PIN (optional)" : "6-digit Login PIN"}
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={pin}
              placeholder={isEdit ? "Leave blank to keep current PIN" : "Leave blank to generate a random PIN"}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className={cx(inputBase, inputState(false), "h-11 px-3.5 font-mono")}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-primary">
              Employment type
            </label>
            <select
              value={employmentType}
              onChange={(e) => setEmploymentType(e.target.value)}
              className={cx(inputBase, inputState(false), "h-11 px-3.5")}
            >
              <option value="full_time" className="bg-card text-primary">
                Full-time
              </option>
              <option value="part_time" className="bg-card text-primary">
                Part-time
              </option>
              <option value="contract" className="bg-card text-primary">
                Contract
              </option>
            </select>
          </div>

          {isEdit && (
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-primary">
                Account status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className={cx(inputBase, inputState(false), "h-11 px-3.5")}
              >
                <option value="active" className="bg-card text-primary">
                  Active
                </option>
                <option value="inactive" className="bg-card text-primary">
                  Inactive
                </option>
                <option value="suspended" className="bg-card text-primary">
                  Suspended
                </option>
              </select>
            </div>
          )}
        </div>

        {/* Granular Permission Controls */}
        <div className="rounded-2xl border border-subtle bg-card-2/60 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-primary">
                Permissions ({permissions.length} enabled)
              </p>
              <p className="text-[11px] text-secondary">
                Pre-filled from role defaults; toggle any capability on or off.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setPermissions(metadata.roleDefaults?.[role] ?? [])
              }
              className="text-xs font-semibold text-accent hover:underline"
            >
              Reset to {ROLE_LABELS[role] ?? role} defaults
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {(metadata.permissions ?? []).map((perm) => {
              const checked = permissions.includes(perm.key);
              return (
                <label
                  key={perm.key}
                  className={cx(
                    "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs transition-colors",
                    checked
                      ? "border-accent/40 bg-accent/10 text-primary"
                      : "border-subtle bg-card text-secondary hover:text-primary",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePermission(perm.key)}
                    className="size-4 accent-accent"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">
                      {perm.label}
                    </span>
                    <span className="text-[10px] text-secondary">{perm.group}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-subtle pt-4">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={saving}>
            {isEdit ? "Save changes" : "Add staff member"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
