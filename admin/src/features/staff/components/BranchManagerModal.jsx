import { useId, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import cx from "../../../lib/cx";

export default function BranchManagerModal({
  open,
  branch,
  ownerManagesOther,
  onClose,
  onSave,
}) {
  const titleId = useId();
  const [managerType, setManagerType] = useState(
    branch?.managerType === "owner" ? "owner" : "assigned",
  );
  const [name, setName] = useState(branch?.manager?.name ?? "");
  const [email, setEmail] = useState(branch?.manager?.email ?? "");
  const [phone, setPhone] = useState(branch?.manager?.phone ?? "");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (managerType === "assigned") {
      if (!name.trim()) {
        setError("Manager name is required.");
        return;
      }
      if (!phone.trim()) {
        setError("Manager mobile number is required.");
        return;
      }
      if (pin.trim() && !/^\d{6}$/.test(pin.trim())) {
        setError("Manager PIN must be exactly 6 digits.");
        return;
      }
    }
    setSaving(true);
    try {
      await onSave(branch._id, {
        managerType,
        ...(managerType === "assigned"
          ? {
              manager: {
                name: name.trim(),
                email: email.trim(),
                phone: phone.trim(),
                ...(pin.trim() ? { pin: pin.trim() } : {}),
              },
            }
          : {}),
      });
      onClose();
    } catch (err) {
      setError(err?.message || "Couldn't update branch manager.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} dismissible={!saving} labelledBy={titleId} size="sm">
      <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
        <h2 id={titleId} className="text-base font-semibold text-primary">
          Manager for {branch?.name}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2 hover:text-primary"
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-5">
        {error && (
          <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-3 py-2 text-xs text-error">
            {error}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={ownerManagesOther}
            onClick={() => setManagerType("owner")}
            className={cx(
              "rounded-xl border px-3 py-2.5 text-xs font-semibold",
              managerType === "owner"
                ? "border-accent/50 bg-accent/15 text-accent"
                : "border-subtle bg-card-2 text-secondary",
              ownerManagesOther && "cursor-not-allowed opacity-45",
            )}
          >
            Owner (You)
          </button>
          <button
            type="button"
            onClick={() => setManagerType("assigned")}
            className={cx(
              "rounded-xl border px-3 py-2.5 text-xs font-semibold",
              managerType === "assigned"
                ? "border-accent/50 bg-accent/15 text-accent"
                : "border-subtle bg-card-2 text-secondary",
            )}
          >
            Assigned Manager
          </button>
        </div>

        {managerType === "assigned" && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-primary">
                Manager name
              </label>
              <input
                type="text"
                value={name}
                placeholder="Full name"
                onChange={(e) => setName(e.target.value)}
                className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-primary">
                Mobile number * (Default PIN: 801109)
              </label>
              <input
                type="text"
                value={phone}
                placeholder="+91 98765 00000"
                onChange={(e) => setPhone(e.target.value)}
                className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-primary">
                Email (optional)
              </label>
              <input
                type="email"
                value={email}
                placeholder="manager@restaurant.com"
                onChange={(e) => setEmail(e.target.value)}
                className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-primary">
                6-digit Login PIN Override (default: 801109)
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                placeholder="Leave blank for 801109"
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className={cx(inputBase, inputState(false), "h-10 px-3 font-mono text-xs tracking-[0.2em]")}
              />
            </div>
          </>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={saving}>
            Save manager
          </Button>
        </div>
      </form>
    </Modal>
  );
}
