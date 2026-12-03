import { useId, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import cx from "../../../lib/cx";

export default function BranchFormModal({
  open,
  ownerAlreadyManagesOne,
  onClose,
  onCreate,
}) {
  const titleId = useId();
  const [name, setName] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [address, setAddress] = useState("");
  const [managerType, setManagerType] = useState(
    ownerAlreadyManagesOne ? "assigned" : "owner",
  );
  const [managerName, setManagerName] = useState("");
  const [managerEmail, setManagerEmail] = useState("");
  const [managerPhone, setManagerPhone] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!name.trim()) {
      setError("Branch name is required.");
      return;
    }
    if (!contactNumber.trim()) {
      setError("Branch contact number is required.");
      return;
    }
    if (managerType === "assigned") {
      if (!managerName.trim()) {
        setError("Branch manager name is required.");
        return;
      }
      if (!managerPhone.trim()) {
        setError("Manager mobile number is required.");
        return;
      }
    }

    setSaving(true);
    try {
      await onCreate({
        name: name.trim(),
        contactNumber: contactNumber.trim(),
        address: { fullAddress: address.trim() },
        managerType,
        ...(managerType === "assigned"
          ? {
              manager: {
                name: managerName.trim(),
                email: managerEmail.trim(),
                phone: managerPhone.trim(),
              },
            }
          : {}),
      });
      onClose();
    } catch (err) {
      setError(err?.message || "Couldn't create branch.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} dismissible={!saving} labelledBy={titleId} size="md">
      <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
        <div>
          <h2 id={titleId} className="text-base font-semibold text-primary">
            Create New Branch
          </h2>
          <p className="mt-0.5 text-xs text-secondary">
            Every branch must have one dedicated manager (1 branch per manager).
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

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 overflow-y-auto p-5">
        {error && (
          <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-3 py-2 text-xs text-error">
            {error}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-primary">
              Branch name
            </label>
            <input
              type="text"
              value={name}
              placeholder="e.g. Boring Road Branch"
              onChange={(e) => setName(e.target.value)}
              className={cx(inputBase, inputState(false), "h-11 px-3.5")}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-primary">
              Contact number
            </label>
            <input
              type="text"
              value={contactNumber}
              placeholder="+91 98765 43210"
              onChange={(e) => setContactNumber(e.target.value)}
              className={cx(inputBase, inputState(false), "h-11 px-3.5")}
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-primary">
            Address
          </label>
          <input
            type="text"
            value={address}
            placeholder="Street, area, city"
            onChange={(e) => setAddress(e.target.value)}
            className={cx(inputBase, inputState(false), "h-11 px-3.5")}
          />
        </div>

        <div className="rounded-2xl border border-subtle bg-card-2/60 p-4">
          <p className="text-xs font-semibold text-primary">
            Who will manage this branch?
          </p>
          {ownerAlreadyManagesOne && (
            <p className="mt-1 text-[11px] text-warning">
              You already manage another branch. When running 2 or more branches,
              each additional branch must have its own dedicated manager.
            </p>
          )}

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={ownerAlreadyManagesOne}
              onClick={() => setManagerType("owner")}
              className={cx(
                "rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors",
                managerType === "owner"
                  ? "border-accent/50 bg-accent/15 text-accent"
                  : "border-subtle bg-card text-secondary",
                ownerAlreadyManagesOne && "cursor-not-allowed opacity-45",
              )}
            >
              I will manage this branch
            </button>
            <button
              type="button"
              onClick={() => setManagerType("assigned")}
              className={cx(
                "rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors",
                managerType === "assigned"
                  ? "border-accent/50 bg-accent/15 text-accent"
                  : "border-subtle bg-card text-secondary",
              )}
            >
              Assign a branch manager
            </button>
          </div>

          {managerType === "assigned" && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-primary">
                  Manager full name
                </label>
                <input
                  type="text"
                  value={managerName}
                  placeholder="e.g. Rahul Kumar"
                  onChange={(e) => setManagerName(e.target.value)}
                  className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-primary">
                  Mobile number * (Default PIN: 801109)
                </label>
                <input
                  type="text"
                  value={managerPhone}
                  placeholder="+91 98765 00000"
                  onChange={(e) => setManagerPhone(e.target.value)}
                  className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-primary">
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={managerEmail}
                  placeholder="manager@restaurant.com"
                  onChange={(e) => setManagerEmail(e.target.value)}
                  className={cx(inputBase, inputState(false), "h-10 px-3 text-xs")}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={saving}>
            Create branch
          </Button>
        </div>
      </form>
    </Modal>
  );
}
